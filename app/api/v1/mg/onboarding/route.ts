import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api/wrappers";
import { audit } from "@/lib/audit";
import { invalidarOrg } from "@/lib/auth/cache-curto";
import { requireRole } from "@/lib/auth/require-role";
import { moedaDaOrganizacao } from "@/lib/catalogo/moeda-da-org";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { handleMgRepoError } from "@/lib/metrikgraf/apiHelpers";
import { importarPresetsOrg } from "@/lib/metrikgraf/cadastros/repo";
import { importarLoteZeniteOrg, ZeniteImportBatchSchema } from "@/lib/metrikgraf/importador/repo";
import { MG_PRESETS_PRODUTOS } from "@/lib/metrikgraf/presets/catalogData";
import { importarModeloRkwOrg, obterConfigFinanceiraOrg, reprocessarRkwOrg } from "@/lib/metrikgraf/rkw/repo";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const EmpresaOnboardingSchema = z.object({
  nomeFantasia: z.string().trim().max(120).optional(),
  razaoSocial: z.string().trim().max(200).optional(),
  cnpj: z.string().trim().max(20).optional(),
  inscricaoEstadual: z.string().trim().max(40).optional(),
  inscricaoMunicipal: z.string().trim().max(40).optional(),
  cnae: z.string().trim().max(30).optional(),
  regimeTributario: z
    .enum(["simples_nacional", "mei", "lucro_presumido", "lucro_real"])
    .optional(),
  cep: z.string().trim().max(20).optional(),
  cidade: z.string().trim().max(120).optional(),
  uf: z.string().trim().max(2).optional(),
  emailComercial: z.string().trim().max(200).optional(),
  fiscalProvedor: z.enum(["sefaz_a1_direto", "focus_nfe", "plugnotas"]).optional(),
  boletoProvedor: z
    .enum(["boleto_homologacao_local", "asaas", "cora", "banco_inter", "efi"])
    .optional(),
});

const OnboardingPostSchema = z.object({
  mode: z.enum(["wizard", "skip", "zenite_import"]).default("wizard"),
  markCompleted: z.boolean().optional(),
  empresa: EmpresaOnboardingSchema.optional(),
  selectedMachineCodes: z.array(z.string().min(1)).max(200).default([]),
  selectedSubstrateCodes: z.array(z.string().min(1)).max(300).default([]),
  selectedFinishCodes: z.array(z.string().min(1)).max(200).optional(),
  importAllFinishes: z.boolean().default(false),
  selectedProductCodes: z.array(z.string().min(1)).max(50).default([]),
  seedRkwModel: z.boolean().default(false),
  zeniteImport: ZeniteImportBatchSchema.optional(),
});

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "mg_onboarding" });
  if (!authz.ok) return authz.response;

  const supabase = await createClient();
  const adminSupabase = createAdminClient();
  const orgId = authz.org.orgId;

  try {
    const [intRes, orgRes, configFinanceira, maqCount, subCount, acabCount, prodCount] =
      await Promise.all([
        adminSupabase
          .from("mg_integracoes")
          .select(
            "onboarding_concluido_em, regime_tributario, cnae, inscricao_municipal, cep, cidade, uf, email_comercial, fiscal_provedor, fiscal_ambiente, boleto_provedor, boleto_ambiente",
          )
          .eq("organization_id", orgId)
          .maybeSingle(),
        supabase
          .from("organizations")
          .select("display_name, legal_name, cnpj")
          .eq("id", orgId)
          .maybeSingle(),
        obterConfigFinanceiraOrg(supabase, orgId),
        supabase
          .from("mg_maquinas")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", orgId)
          .eq("ativo", true),
        supabase
          .from("mg_substratos")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", orgId)
          .eq("ativo", true),
        supabase
          .from("mg_acabamentos")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", orgId)
          .eq("ativo", true),
        supabase
          .from("catalog_products")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", orgId)
          .not("config_tecnica_grafica", "is", null),
      ]);

    const queryErr =
      intRes.error ??
      orgRes.error ??
      maqCount.error ??
      subCount.error ??
      acabCount.error ??
      prodCount.error;
    if (queryErr) {
      return fail(
        "internal_error",
        `Erro ao consultar onboarding da Gráfica: ${queryErr.message}`,
        500,
        { requestId },
      );
    }

    const integracoes = intRes.data ?? null;
    const orgRow = orgRes.data ?? null;

    return ok(
      {
        onboardingConcluido: Boolean(integracoes?.onboarding_concluido_em),
        onboardingConcluidoEm: integracoes?.onboarding_concluido_em ?? null,
        empresa: {
          nomeFantasia: orgRow?.display_name ?? authz.org.name,
          razaoSocial: orgRow?.legal_name ?? authz.org.name,
          cnpj: orgRow?.cnpj ?? "",
          uf: integracoes?.uf ?? "DF",
          regimeTributario: integracoes?.regime_tributario ?? "simples_nacional",
          cnae: integracoes?.cnae ?? "",
          inscricaoMunicipal: integracoes?.inscricao_municipal ?? "",
          cep: integracoes?.cep ?? "",
          cidade: integracoes?.cidade ?? "",
          emailComercial: integracoes?.email_comercial ?? "",
          fiscalProvedor: integracoes?.fiscal_provedor ?? "sefaz_a1_direto",
          boletoProvedor: integracoes?.boleto_provedor ?? "boleto_homologacao_local",
        },
        integracoes,
        configFinanceira,
        contagens: {
          maquinas: maqCount.count ?? 0,
          substratos: subCount.count ?? 0,
          acabamentos: acabCount.count ?? 0,
          produtosGraficos: prodCount.count ?? 0,
        },
      },
      { requestId },
    );
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao consultar onboarding da Gráfica.");
  }
}

export async function POST(req: NextRequest): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "mg_onboarding" });
  if (!authz.ok) return authz.response;

  const rawBody = await req.json().catch(() => null);
  const parsed = OnboardingPostSchema.safeParse(rawBody);
  if (!parsed.success) {
    return fail(
      "validation_failed",
      parsed.error.issues[0]?.message ?? "Dados inválidos de onboarding.",
      422,
      { requestId, details: parsed.error.flatten() },
    );
  }

  const supabase = await createClient();
  const orgId = authz.org.orgId;
  const userId = authz.user.id;
  const d = parsed.data;

  try {
    if (d.mode === "skip") {
      return ok({ skipped: true, onboardingConcluido: false }, { requestId });
    }

    const shouldComplete = d.markCompleted ?? d.mode === "wizard";

    if (d.empresa || shouldComplete) {
      const emp = d.empresa;
      const integracaoPayload: Record<string, unknown> = {
        organization_id: orgId,
        updated_at: new Date().toISOString(),
      };
      if (emp?.regimeTributario) integracaoPayload.regime_tributario = emp.regimeTributario;
      if (emp?.cnae !== undefined) integracaoPayload.cnae = emp.cnae || null;
      if (emp?.inscricaoMunicipal !== undefined) {
        integracaoPayload.inscricao_municipal = emp.inscricaoMunicipal || null;
      }
      if (emp?.cep !== undefined) integracaoPayload.cep = emp.cep || null;
      if (emp?.cidade !== undefined) integracaoPayload.cidade = emp.cidade || null;
      if (emp?.uf) {
        integracaoPayload.uf = emp.uf.toUpperCase();
        integracaoPayload.sefaz_uf = emp.uf.toUpperCase();
      }
      if (emp?.emailComercial !== undefined) {
        integracaoPayload.email_comercial = emp.emailComercial || null;
      }
      if (emp?.fiscalProvedor) integracaoPayload.fiscal_provedor = emp.fiscalProvedor;
      if (emp?.boletoProvedor) integracaoPayload.boleto_provedor = emp.boletoProvedor;
      if (shouldComplete) {
        integracaoPayload.onboarding_concluido_em = new Date().toISOString();
      }

      const adminSupabase = createAdminClient();
      const { error: intErr } = await adminSupabase
        .from("mg_integracoes")
        .upsert(integracaoPayload, { onConflict: "organization_id" });
      if (intErr) {
        return fail("internal_error", `Erro ao salvar integrações: ${intErr.message}`, 500, {
          requestId,
        });
      }

      if (emp && (emp.nomeFantasia || emp.razaoSocial || emp.cnpj !== undefined)) {
        const orgPatch: Record<string, unknown> = {};
        if (emp.nomeFantasia) orgPatch.display_name = emp.nomeFantasia;
        if (emp.razaoSocial) orgPatch.legal_name = emp.razaoSocial;
        if (emp.cnpj !== undefined) orgPatch.cnpj = emp.cnpj || null;
        if (Object.keys(orgPatch).length > 0) {
          // RLS de organizations restringe UPDATE a platform_admin; manager já passou em requireRole + requireSupportWrite.
          const { error: orgErr } = await createAdminClient()
            .from("organizations")
            .update(orgPatch)
            .eq("id", orgId);
          invalidarOrg(orgId);
          if (orgErr) {
            if (orgErr.code === "23505") {
              return fail("conflict", "CNPJ já cadastrado em outra organização.", 409, {
                requestId,
              });
            }
            return fail("internal_error", `Erro ao atualizar dados da empresa: ${orgErr.message}`, 500, {
              requestId,
            });
          }
        }
      }
    }

    let machinesImported = 0;
    let substratesImported = 0;
    let finishesImported = 0;

    if (d.selectedMachineCodes.length > 0) {
      const r = await importarPresetsOrg(supabase, orgId, "maquina", d.selectedMachineCodes);
      machinesImported += r.insertedCount;
    }
    if (d.selectedSubstrateCodes.length > 0) {
      const r = await importarPresetsOrg(supabase, orgId, "substrato", d.selectedSubstrateCodes);
      substratesImported += r.insertedCount;
    }
    if (d.importAllFinishes || (d.selectedFinishCodes && d.selectedFinishCodes.length > 0)) {
      const r = await importarPresetsOrg(
        supabase,
        orgId,
        "acabamento",
        d.importAllFinishes ? undefined : d.selectedFinishCodes,
      );
      finishesImported += r.insertedCount;
    }

    let productsImported = 0;
    if (d.selectedProductCodes.length > 0) {
      const moeda = await moedaDaOrganizacao(supabase, orgId);
      const selectedPresets = MG_PRESETS_PRODUTOS.filter((p) =>
        d.selectedProductCodes.includes(p.codigo),
      );
      const { data: existingProducts, error: prodListErr } = await supabase
        .from("catalog_products")
        .select("codigo")
        .eq("organization_id", orgId);

      if (prodListErr) {
        return fail("internal_error", `Erro ao verificar produtos: ${prodListErr.message}`, 500, {
          requestId,
        });
      }

      const existingCodes = new Set(
        (existingProducts ?? []).map((r) => String(r.codigo).toUpperCase()),
      );
      const productsToInsert = selectedPresets.filter(
        (p) => !existingCodes.has(p.codigo.toUpperCase()),
      );

      if (productsToInsert.length > 0) {
        const { error: prodInsErr } = await supabase.from("catalog_products").insert(
          productsToInsert.map((p) => ({
            organization_id: orgId,
            codigo: p.codigo,
            nome: p.nome,
            categoria: p.categoria,
            preco_cents: 0,
            moeda,
            origem: "manual",
            controla_estoque: false,
            quantidade: 0,
            ativo: true,
            config_tecnica_grafica: {
              preset_codigo: p.codigo,
              sangria_padrao_mm: p.sangria_padrao_mm,
              exige_paginas: p.exige_paginas,
              exige_vias: p.exige_vias,
              trava_fibra: p.trava_fibra,
              margem_padrao_pct: p.margem_padrao_pct,
              impostos_padrao_pct: p.impostos_padrao_pct,
              planos_padrao_json: p.planos_padrao_json,
              acabamentos_comuns_json: p.acabamentos_comuns_json,
              ncm_padrao: p.ncm_padrao ?? null,
              cfop_padrao: p.cfop_padrao ?? null,
              codigo_servico_municipal: p.codigo_servico_municipal ?? null,
            },
          })),
        );
        if (prodInsErr) {
          return fail(
            "internal_error",
            `Erro ao gravar produtos técnicos: ${prodInsErr.message}`,
            500,
            { requestId },
          );
        }
        productsImported = productsToInsert.length;
      }
    }

    let rkwSeeded = false;
    if (d.seedRkwModel) {
      const seedRes = await importarModeloRkwOrg(supabase, orgId);
      rkwSeeded = seedRes.seeded;
      if (seedRes.seeded) {
        await reprocessarRkwOrg(supabase, orgId, {
          userId,
          observacao: "Setup inicial Gráfica — Modelo base RKW",
        });
      }
    }

    let zeniteSummary = { machines: 0, substrates: 0, finishes: 0, insumos: 0 };
    if (d.zeniteImport) {
      zeniteSummary = await importarLoteZeniteOrg(supabase, orgId, d.zeniteImport);
      machinesImported += zeniteSummary.machines;
      substratesImported += zeniteSummary.substrates;
      finishesImported += zeniteSummary.finishes;
    }

    const summary = {
      onboardingConcluido: shouldComplete,
      machinesImported,
      substratesImported,
      finishesImported,
      productsImported,
      insumosImported: zeniteSummary.insumos,
      rkwSeeded,
    };

    void audit({
      action: "mg.onboarding_completed",
      actorUserId: userId,
      organizationId: orgId,
      resourceType: "mg_integracoes",
      resourceId: orgId,
      requestId,
      metadata: summary,
    });

    return ok(summary, { requestId });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao finalizar setup inicial da Gráfica.");
  }
}
