import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { invalidarOrg } from "@/lib/auth/cache-curto";
import { RepoError } from "@/lib/metrikgraf/cadastros/repo";
import { DEFAULT_TENANT_EMPRESA } from "@/lib/metrikgraf/orcamentos/defaults";
import {
  BoletoProvedorEnum,
  FiscalProvedorEnum,
  type TenantEmpresaConfig,
  type TenantIntegracoesConfig,
} from "@/lib/metrikgraf/validators/erpSuite";
import { OsEtapaKanbanEnum } from "@/lib/metrikgraf/validators/ordensServico";
import { createAdminClient } from "@/lib/supabase/admin";

const SECRET_MASK = "••••••••";

export interface IntegracoesSegurasView
  extends Omit<
    TenantIntegracoesConfig,
    "certificadoA1Base64" | "boletoMtlsCertB64" | "boletoMtlsKeyB64"
  > {
  hasFiscalApiToken: boolean;
  fiscalApiTokenMasked: string;
  hasCertificadoA1File: boolean;
  hasCertificadoA1Senha: boolean;
  hasBoletoApiToken: boolean;
  boletoApiTokenMasked: string;
  hasBoletoClientSecret: boolean;
  hasBoletoMtlsCert: boolean;
  hasBoletoMtlsKey: boolean;
  mapaEtapasOs: Record<string, string>;
}

export interface PipelineStageOption {
  id: string;
  name: string;
  slug: string;
  pipelineId: string;
  pipelineName: string;
  isWon: boolean;
  isLost: boolean;
}

function isMaskedOrEmpty(val: unknown): boolean {
  if (typeof val !== "string") return true;
  const trimmed = val.trim();
  if (!trimmed) return true;
  if (trimmed === SECRET_MASK || trimmed === "****" || /^\*+$/.test(trimmed) || /^•+$/.test(trimmed)) {
    return true;
  }
  return false;
}

function throwPgError(error: { code?: string; message?: string }, context: string): never {
  if (error.code === "23505") {
    throw new RepoError("conflict", "CNPJ já cadastrado em outra organização.", 409);
  }
  throw new RepoError("internal_error", `${context}: ${error.message ?? "erro desconhecido"}`, 500);
}

export function buildIntegracoesFromRow(
  row: Record<string, unknown> | null,
  includeSecrets = false,
): {
  view: IntegracoesSegurasView;
  runtime: TenantIntegracoesConfig;
  hasFiscalCreds: boolean;
  hasBoletoCreds: boolean;
} {
  const fiscalProvedor = FiscalProvedorEnum.safeParse(row?.fiscal_provedor);
  const boletoProvedor = BoletoProvedorEnum.safeParse(row?.boleto_provedor);

  const rawFiscalToken = row?.fiscal_api_token ? String(row.fiscal_api_token) : "";
  const rawCertB64 = row?.certificado_a1_base64 ? String(row.certificado_a1_base64) : null;
  const rawCertSenha = row?.certificado_a1_senha_enc ? String(row.certificado_a1_senha_enc) : "";
  const rawBoletoToken = row?.boleto_api_token ? String(row.boleto_api_token) : "";
  const rawClientSecret = row?.boleto_client_secret_enc
    ? String(row.boleto_client_secret_enc)
    : "";
  const rawMtlsCert = row?.boleto_mtls_cert_b64 ? String(row.boleto_mtls_cert_b64) : null;
  const rawMtlsKey = row?.boleto_mtls_key_b64 ? String(row.boleto_mtls_key_b64) : null;

  const hasFiscalApiToken = Boolean(rawFiscalToken.trim());
  const hasCertificadoA1File = Boolean(rawCertB64 && rawCertB64.trim());
  const hasCertificadoA1Senha = Boolean(rawCertSenha.trim());
  const hasBoletoApiToken = Boolean(rawBoletoToken.trim());
  const hasBoletoClientSecret = Boolean(rawClientSecret.trim());
  const hasBoletoMtlsCert = Boolean(rawMtlsCert && rawMtlsCert.trim());
  const hasBoletoMtlsKey = Boolean(rawMtlsKey && rawMtlsKey.trim());

  const mapaRaw = row?.mapa_etapas_os;
  const mapaEtapasOs: Record<string, string> = {};
  if (mapaRaw && typeof mapaRaw === "object" && !Array.isArray(mapaRaw)) {
    for (const [k, v] of Object.entries(mapaRaw as Record<string, unknown>)) {
      if (typeof v === "string" && v.trim()) mapaEtapasOs[k] = v.trim();
    }
  }

  const resolvedFiscalProv = fiscalProvedor.success ? fiscalProvedor.data : "sefaz_a1_direto";
  const resolvedBoletoProv = boletoProvedor.success
    ? boletoProvedor.data
    : "boleto_homologacao_local";

  const baseCommon = {
    fiscalProvedor: resolvedFiscalProv,
    fiscalAmbiente:
      String(row?.fiscal_ambiente ?? "homologacao") === "producao"
        ? ("producao" as const)
        : ("homologacao" as const),
    sefazUf: String(row?.sefaz_uf ?? row?.uf ?? "DF").toUpperCase(),
    sefazSerieNfe: Number(row?.sefaz_serie_nfe ?? 1),
    sefazProximoNumeroNfe: Number(row?.sefaz_proximo_numero_nfe ?? 1),
    nfseSerie: String(row?.nfse_serie ?? "RPS"),
    nfseProximoNumero: Number(row?.nfse_proximo_numero ?? 1),
    nfseCodigoServicoPadrao: String(row?.nfse_codigo_servico_padrao ?? "13.05"),
    nfseAliquotaIssPct: Number(row?.nfse_aliquota_iss_pct ?? 2),
    certificadoA1Nome: row?.certificado_a1_nome ? String(row.certificado_a1_nome) : null,
    certificadoA1Validade: row?.certificado_a1_validade
      ? String(row.certificado_a1_validade).slice(0, 10)
      : null,
    boletoProvedor: resolvedBoletoProv,
    boletoAmbiente:
      String(row?.boleto_ambiente ?? "homologacao") === "producao"
        ? ("producao" as const)
        : ("homologacao" as const),
    boletoClientId: row?.boleto_client_id ? String(row.boleto_client_id) : "",
    boletoChavePix: row?.boleto_chave_pix ? String(row.boleto_chave_pix) : "",
    boletoMultaPct: Number(row?.boleto_multa_pct ?? 2),
    boletoJurosMesPct: Number(row?.boleto_juros_mes_pct ?? 1),
  };

  // Resposta enviada ao navegador JAMAIS contém segredos em texto claro.
  const view: IntegracoesSegurasView = {
    ...baseCommon,
    fiscalApiToken: "",
    fiscalApiTokenMasked: hasFiscalApiToken ? SECRET_MASK : "",
    certificadoA1SenhaMasked: hasCertificadoA1Senha ? SECRET_MASK : "",
    boletoApiToken: "",
    boletoApiTokenMasked: hasBoletoApiToken ? SECRET_MASK : "",
    boletoClientSecretMasked: hasBoletoClientSecret ? SECRET_MASK : "",
    hasFiscalApiToken,
    hasCertificadoA1File,
    hasCertificadoA1Senha,
    hasBoletoApiToken,
    hasBoletoClientSecret,
    hasBoletoMtlsCert,
    hasBoletoMtlsKey,
    mapaEtapasOs,
  };

  const runtime: TenantIntegracoesConfig = {
    ...baseCommon,
    fiscalApiToken: includeSecrets ? rawFiscalToken : "",
    certificadoA1Base64: includeSecrets ? rawCertB64 : null,
    certificadoA1SenhaMasked: hasCertificadoA1Senha ? SECRET_MASK : "",
    boletoApiToken: includeSecrets ? rawBoletoToken : "",
    boletoClientSecretMasked: hasBoletoClientSecret ? SECRET_MASK : "",
    boletoMtlsCertB64: includeSecrets ? rawMtlsCert : null,
    boletoMtlsKeyB64: includeSecrets ? rawMtlsKey : null,
  };

  const hasFiscalCreds =
    resolvedFiscalProv === "sefaz_a1_direto"
      ? Boolean(baseCommon.certificadoA1Nome || hasCertificadoA1File)
      : hasFiscalApiToken;
  const hasBoletoCreds =
    resolvedBoletoProv === "boleto_homologacao_local"
      ? true
      : hasBoletoApiToken || (Boolean(baseCommon.boletoClientId.trim()) && hasBoletoClientSecret);

  return { view, runtime, hasFiscalCreds, hasBoletoCreds };
}

export async function obterConfiguracoesGraficaOrg(
  supabase: SupabaseClient,
  orgId: string,
  fallbackOrgName?: string,
): Promise<{
  empresa: TenantEmpresaConfig;
  integracoes: IntegracoesSegurasView;
  pipelineStages: PipelineStageOption[];
}> {
  const adminSupabase = createAdminClient();

  const [orgRes, intRes, cfgFinRes, pipesRes, stagesRes] = await Promise.all([
    supabase
      .from("organizations")
      .select("id, display_name, legal_name, cnpj")
      .eq("id", orgId)
      .maybeSingle(),
    adminSupabase
      .from("mg_integracoes")
      .select("*")
      .eq("organization_id", orgId)
      .maybeSingle(),
    supabase
      .from("mg_config_financeira")
      .select("alerta_vencimento_dias")
      .eq("organization_id", orgId)
      .maybeSingle(),
    supabase
      .from("crm_pipelines")
      .select("id, name, position, is_archived")
      .eq("organization_id", orgId)
      .order("position", { ascending: true }),
    supabase
      .from("crm_stages")
      .select("id, pipeline_id, name, slug, position, is_won, is_lost, is_archived")
      .eq("organization_id", orgId)
      .order("position", { ascending: true }),
  ]);

  if (orgRes.error) throwPgError(orgRes.error, "ler organização");
  if (intRes.error) throwPgError(intRes.error, "ler integrações fiscais");
  if (cfgFinRes.error) throwPgError(cfgFinRes.error, "ler configuração financeira");
  if (pipesRes.error) throwPgError(pipesRes.error, "listar funis do CRM");
  if (stagesRes.error) throwPgError(stagesRes.error, "listar etapas do funil CRM");

  const orgRow = (orgRes.data as Record<string, unknown> | null) ?? null;
  const intRow = (intRes.data as Record<string, unknown> | null) ?? null;
  const cfgRow = (cfgFinRes.data as Record<string, unknown> | null) ?? null;

  const regimeRaw = String(intRow?.regime_tributario ?? "simples_nacional");
  const regimeTributario =
    regimeRaw === "lucro_presumido" || regimeRaw === "mei" || regimeRaw === "lucro_real"
      ? regimeRaw
      : ("simples_nacional" as const);

  const uf = String(intRow?.uf ?? intRow?.sefaz_uf ?? "DF").toUpperCase();
  const cidade = String(intRow?.cidade ?? "");
  const cep = String(intRow?.cep ?? "");
  const enderecoResumo = [cidade && uf ? `${cidade}/${uf}` : cidade, cep ? `CEP ${cep}` : ""]
    .filter(Boolean)
    .join(" • ");
  const enderecoPersistido = intRow?.endereco_completo
    ? String(intRow.endereco_completo).trim()
    : "";
  const iePersistida = intRow?.inscricao_estadual
    ? String(intRow.inscricao_estadual).trim()
    : "";

  const empresa: TenantEmpresaConfig = {
    nomeFantasia: String(
      orgRow?.display_name ?? fallbackOrgName ?? DEFAULT_TENANT_EMPRESA.nomeFantasia,
    ),
    razaoSocial: String(
      orgRow?.legal_name ?? orgRow?.display_name ?? fallbackOrgName ?? DEFAULT_TENANT_EMPRESA.razaoSocial,
    ),
    cnpj: orgRow?.cnpj ? String(orgRow.cnpj) : "",
    inscricaoEstadual: iePersistida || "ISENTO",
    inscricaoMunicipal: String(intRow?.inscricao_municipal ?? ""),
    cnae: String(intRow?.cnae ?? ""),
    regimeTributario,
    telefoneWhatsapp: String(intRow?.email_comercial ?? ""),
    emailComercial: String(intRow?.email_comercial ?? ""),
    enderecoCompleto:
      enderecoPersistido || enderecoResumo || DEFAULT_TENANT_EMPRESA.enderecoCompleto,
    cidade,
    uf,
    cep,
    logoUrl: null,
    alertaVencimentoDias: Number(cfgRow?.alerta_vencimento_dias ?? 3),
    exigirLogin: true,
  };

  const { view } = buildIntegracoesFromRow(intRow, false);

  const pipelineMap = new Map<string, string>();
  for (const p of (pipesRes.data ?? []) as Array<Record<string, unknown>>) {
    if (p.is_archived === true) continue;
    pipelineMap.set(String(p.id), String(p.name ?? "Funil"));
  }

  const pipelineStages: PipelineStageOption[] = ((stagesRes.data ?? []) as Array<Record<string, unknown>>)
    .filter((s) => s.is_archived !== true && pipelineMap.has(String(s.pipeline_id)))
    .map((s) => ({
      id: String(s.id),
      name: String(s.name ?? "Etapa"),
      slug: String(s.slug ?? ""),
      pipelineId: String(s.pipeline_id),
      pipelineName: pipelineMap.get(String(s.pipeline_id)) ?? "Funil",
      isWon: Boolean(s.is_won),
      isLost: Boolean(s.is_lost),
    }));

  return { empresa, integracoes: view, pipelineStages };
}

const SaveConfigSchema = z.object({
  empresa: z
    .object({
      nomeFantasia: z.string().trim().max(160).optional(),
      razaoSocial: z.string().trim().max(200).optional(),
      cnpj: z.string().trim().max(24).optional(),
      inscricaoEstadual: z.string().trim().max(40).optional(),
      inscricaoMunicipal: z.string().trim().max(40).optional(),
      cnae: z.string().trim().max(30).optional(),
      regimeTributario: z
        .enum(["simples_nacional", "lucro_presumido", "mei", "lucro_real"])
        .optional(),
      emailComercial: z.string().trim().max(200).optional(),
      enderecoCompleto: z.string().trim().max(500).optional(),
      cidade: z.string().trim().max(120).optional(),
      uf: z.string().trim().max(2).optional(),
      cep: z.string().trim().max(20).optional(),
      alertaVencimentoDias: z.number().int().min(0).max(60).optional(),
    })
    .optional(),
  integracoes: z
    .object({
      fiscalProvedor: FiscalProvedorEnum.optional(),
      fiscalAmbiente: z.enum(["homologacao", "producao"]).optional(),
      fiscalApiToken: z.string().max(1000).optional(),
      sefazUf: z.string().trim().max(2).optional(),
      sefazSerieNfe: z.number().int().min(1).max(999).optional(),
      sefazProximoNumeroNfe: z.number().int().min(1).optional(),
      nfseSerie: z.string().trim().max(16).optional(),
      nfseProximoNumero: z.number().int().min(1).optional(),
      nfseCodigoServicoPadrao: z.string().trim().max(24).optional(),
      nfseAliquotaIssPct: z.number().finite().min(0).max(20).optional(),
      certificadoA1Nome: z.string().trim().max(240).nullable().optional(),
      certificadoA1Validade: z.string().trim().max(32).nullable().optional(),
      certificadoA1Base64: z.string().nullable().optional(),
      certificadoA1Senha: z.string().max(500).optional(),
      boletoProvedor: BoletoProvedorEnum.optional(),
      boletoAmbiente: z.enum(["homologacao", "producao"]).optional(),
      boletoApiToken: z.string().max(1000).optional(),
      boletoClientId: z.string().trim().max(300).optional(),
      boletoClientSecret: z.string().max(1000).optional(),
      boletoMtlsCertB64: z.string().nullable().optional(),
      boletoMtlsKeyB64: z.string().nullable().optional(),
      boletoChavePix: z.string().trim().max(180).optional(),
      boletoMultaPct: z.number().finite().min(0).max(20).optional(),
      boletoJurosMesPct: z.number().finite().min(0).max(20).optional(),
      mapaEtapasOs: z.record(z.string(), z.string()).optional(),
    })
    .optional(),
});

export async function salvarConfiguracoesGraficaOrg(
  supabase: SupabaseClient,
  orgId: string,
  userId: string,
  rawInput: unknown,
  opts?: { requestId?: string },
): Promise<{
  empresa: TenantEmpresaConfig;
  integracoes: IntegracoesSegurasView;
  pipelineStages: PipelineStageOption[];
}> {
  const parsed = SaveConfigSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new RepoError(
      "validation_failed",
      parsed.error.issues[0]?.message ?? "Dados de configurações inválidos.",
      422,
    );
  }
  const d = parsed.data;
  const adminSupabase = createAdminClient();
  const nowIso = new Date().toISOString();

  const { data: prevIntRow, error: prevErr } = await adminSupabase
    .from("mg_integracoes")
    .select("*")
    .eq("organization_id", orgId)
    .maybeSingle();

  if (prevErr) throwPgError(prevErr, "carregar integrações atuais");
  const prev = (prevIntRow as Record<string, unknown> | null) ?? {};

  const integPatch: Record<string, unknown> = {
    organization_id: orgId,
    updated_at: nowIso,
  };

  if (d.empresa) {
    const e = d.empresa;
    if (e.regimeTributario !== undefined) integPatch.regime_tributario = e.regimeTributario;
    if (e.cnae !== undefined) integPatch.cnae = e.cnae || null;
    if (e.inscricaoEstadual !== undefined) {
      integPatch.inscricao_estadual = e.inscricaoEstadual || null;
    }
    if (e.inscricaoMunicipal !== undefined) {
      integPatch.inscricao_municipal = e.inscricaoMunicipal || null;
    }
    if (e.enderecoCompleto !== undefined) {
      integPatch.endereco_completo = e.enderecoCompleto || null;
    }
    if (e.cep !== undefined) integPatch.cep = e.cep || null;
    if (e.cidade !== undefined) integPatch.cidade = e.cidade || null;
    if (e.uf !== undefined && e.uf) integPatch.uf = e.uf.toUpperCase();
    if (e.emailComercial !== undefined) integPatch.email_comercial = e.emailComercial || null;

    if (e.nomeFantasia !== undefined || e.razaoSocial !== undefined || e.cnpj !== undefined) {
      const orgPatch: Record<string, unknown> = {};
      if (e.nomeFantasia) orgPatch.display_name = e.nomeFantasia;
      if (e.razaoSocial) orgPatch.legal_name = e.razaoSocial;
      if (e.cnpj !== undefined) orgPatch.cnpj = e.cnpj || null;
      if (Object.keys(orgPatch).length > 0) {
        const { error: orgErr } = await adminSupabase
          .from("organizations")
          .update(orgPatch)
          .eq("id", orgId);
        if (orgErr) throwPgError(orgErr, "atualizar dados cadastrais da organização");
        invalidarOrg(orgId);
      }
    }

    if (e.alertaVencimentoDias !== undefined) {
      const { error: cfgErr } = await supabase
        .from("mg_config_financeira")
        .upsert(
          {
            organization_id: orgId,
            alerta_vencimento_dias: e.alertaVencimentoDias,
            updated_at: nowIso,
          },
          { onConflict: "organization_id" },
        );
      if (cfgErr) throwPgError(cfgErr, "atualizar dias de alerta financeiro");
    }
  }

  let secretUpdated = false;

  if (d.integracoes) {
    const i = d.integracoes;
    if (i.fiscalProvedor !== undefined) integPatch.fiscal_provedor = i.fiscalProvedor;
    if (i.fiscalAmbiente !== undefined) integPatch.fiscal_ambiente = i.fiscalAmbiente;
    if (i.sefazUf !== undefined && i.sefazUf) integPatch.sefaz_uf = i.sefazUf.toUpperCase();
    if (i.sefazSerieNfe !== undefined) integPatch.sefaz_serie_nfe = i.sefazSerieNfe;
    if (i.sefazProximoNumeroNfe !== undefined) {
      integPatch.sefaz_proximo_numero_nfe = i.sefazProximoNumeroNfe;
    }
    if (i.nfseSerie !== undefined) integPatch.nfse_serie = i.nfseSerie;
    if (i.nfseProximoNumero !== undefined) integPatch.nfse_proximo_numero = i.nfseProximoNumero;
    if (i.nfseCodigoServicoPadrao !== undefined) {
      integPatch.nfse_codigo_servico_padrao = i.nfseCodigoServicoPadrao;
    }
    if (i.nfseAliquotaIssPct !== undefined) integPatch.nfse_aliquota_iss_pct = i.nfseAliquotaIssPct;
    if (i.certificadoA1Nome !== undefined) integPatch.certificado_a1_nome = i.certificadoA1Nome;
    if (i.certificadoA1Validade !== undefined) {
      integPatch.certificado_a1_validade = i.certificadoA1Validade || null;
    }
    if (i.boletoProvedor !== undefined) integPatch.boleto_provedor = i.boletoProvedor;
    if (i.boletoAmbiente !== undefined) integPatch.boleto_ambiente = i.boletoAmbiente;
    if (i.boletoClientId !== undefined) integPatch.boleto_client_id = i.boletoClientId || null;
    if (i.boletoChavePix !== undefined) integPatch.boleto_chave_pix = i.boletoChavePix || null;
    if (i.boletoMultaPct !== undefined) integPatch.boleto_multa_pct = i.boletoMultaPct;
    if (i.boletoJurosMesPct !== undefined) integPatch.boleto_juros_mes_pct = i.boletoJurosMesPct;

    // Preserva tokens/senhas/certificados anteriores salvo se um novo valor real for enviado.
    if (!isMaskedOrEmpty(i.fiscalApiToken)) {
      integPatch.fiscal_api_token = i.fiscalApiToken!.trim();
      secretUpdated = true;
    } else if (prev.fiscal_api_token !== undefined) {
      integPatch.fiscal_api_token = prev.fiscal_api_token;
    }

    if (!isMaskedOrEmpty(i.certificadoA1Senha)) {
      integPatch.certificado_a1_senha_enc = i.certificadoA1Senha!.trim();
      secretUpdated = true;
    } else if (prev.certificado_a1_senha_enc !== undefined) {
      integPatch.certificado_a1_senha_enc = prev.certificado_a1_senha_enc;
    }

    if (!isMaskedOrEmpty(i.certificadoA1Base64)) {
      integPatch.certificado_a1_base64 = i.certificadoA1Base64;
      secretUpdated = true;
    } else if (prev.certificado_a1_base64 !== undefined) {
      integPatch.certificado_a1_base64 = prev.certificado_a1_base64;
    }

    if (!isMaskedOrEmpty(i.boletoApiToken)) {
      integPatch.boleto_api_token = i.boletoApiToken!.trim();
      secretUpdated = true;
    } else if (prev.boleto_api_token !== undefined) {
      integPatch.boleto_api_token = prev.boleto_api_token;
    }

    if (!isMaskedOrEmpty(i.boletoClientSecret)) {
      integPatch.boleto_client_secret_enc = i.boletoClientSecret!.trim();
      secretUpdated = true;
    } else if (prev.boleto_client_secret_enc !== undefined) {
      integPatch.boleto_client_secret_enc = prev.boleto_client_secret_enc;
    }

    if (!isMaskedOrEmpty(i.boletoMtlsCertB64)) {
      integPatch.boleto_mtls_cert_b64 = i.boletoMtlsCertB64;
      secretUpdated = true;
    } else if (prev.boleto_mtls_cert_b64 !== undefined) {
      integPatch.boleto_mtls_cert_b64 = prev.boleto_mtls_cert_b64;
    }

    if (!isMaskedOrEmpty(i.boletoMtlsKeyB64)) {
      integPatch.boleto_mtls_key_b64 = i.boletoMtlsKeyB64;
      secretUpdated = true;
    } else if (prev.boleto_mtls_key_b64 !== undefined) {
      integPatch.boleto_mtls_key_b64 = prev.boleto_mtls_key_b64;
    }

    if (i.mapaEtapasOs !== undefined) {
      const cleanedMap: Record<string, string> = {};
      const stageIdsToVerify: string[] = [];
      for (const [k, v] of Object.entries(i.mapaEtapasOs)) {
        if (!v || !v.trim()) continue;
        if (!OsEtapaKanbanEnum.safeParse(k).success) continue;
        cleanedMap[k] = v.trim();
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v.trim())) {
          stageIdsToVerify.push(v.trim());
        }
      }
      if (stageIdsToVerify.length > 0) {
        const { data: validStages, error: stErr } = await supabase
          .from("crm_stages")
          .select("id")
          .eq("organization_id", orgId)
          .in("id", stageIdsToVerify);
        if (stErr) throwPgError(stErr, "validar etapas mapeadas no funil");
        const allowedSet = new Set(
          ((validStages ?? []) as Array<Record<string, unknown>>).map((r) => String(r.id)),
        );
        for (const sid of stageIdsToVerify) {
          if (!allowedSet.has(sid)) {
            throw new RepoError(
              "not_found",
              "Etapa de funil selecionada não pertence a esta organização.",
              404,
            );
          }
        }
      }
      integPatch.mapa_etapas_os = cleanedMap;
    }
  }

  const { error: upsertErr } = await adminSupabase
    .from("mg_integracoes")
    .upsert(integPatch, { onConflict: "organization_id" });

  if (upsertErr) throwPgError(upsertErr, "salvar configurações fiscais e integrações");

  const nextState = await obterConfiguracoesGraficaOrg(supabase, orgId);

  await audit({
    action: "mg.configuracoes_fiscais_updated",
    actorUserId: userId,
    organizationId: orgId,
    resourceType: "mg_integracoes",
    resourceId: orgId,
    requestId: opts?.requestId ?? randomUUID(),
    metadata: {
      fiscal_provedor: nextState.integracoes.fiscalProvedor,
      fiscal_ambiente: nextState.integracoes.fiscalAmbiente,
      boleto_provedor: nextState.integracoes.boletoProvedor,
      boleto_ambiente: nextState.integracoes.boletoAmbiente,
      secret_updated: secretUpdated,
      mapa_etapas_count: Object.keys(nextState.integracoes.mapaEtapasOs).length,
    },
  });

  return nextState;
}
