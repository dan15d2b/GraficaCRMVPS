import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { handleMgRepoError } from "@/lib/metrikgraf/apiHelpers";
import { isUuid } from "@/lib/metrikgraf/cadastros/repo";
import { loadOrcamentosContextoOrg } from "@/lib/metrikgraf/orcamentos/repo";
import {
  podeVerCustosMargem,
  resolvePapelVisibilidade,
  sanitizarOrcamentoPorPapel,
} from "@/lib/metrikgraf/orcamentos/visibilidade";
import {
  criarOsDeOrcamento,
  criarOsManualOrg,
  listarOrdensServicoOrg,
  loadSingleOrdemServicoOrg,
  registrarPagamentoOsOrg,
} from "@/lib/metrikgraf/ordens-servico/repo";
import { OsEtapaKanbanEnum } from "@/lib/metrikgraf/validators/ordensServico";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const fromOrcamentoBodySchema = z.object({
  orcamentoId: z.string().uuid("ID de orçamento inválido."),
  itemIndex: z.number().int().min(0).optional(),
  marcarSinalPago: z.boolean().optional(),
  modalidadeEntrega: z.string().trim().min(2).optional(),
  localEntrega: z.string().nullable().optional(),
});

export async function GET(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "mg_ordens_servico" });
  if (!authz.ok) return authz.response;

  const visRole = resolvePapelVisibilidade({
    role: authz.org.role,
    isPlatformAdmin: authz.user.is_platform_admin,
    support: Boolean(authz.user.support),
  });
  const podeVerCustos = podeVerCustosMargem(visRole);

  const sp = req.nextUrl.searchParams;
  const includeInactive = sp.get("includeInactive") === "true";
  const etapaRaw = sp.get("etapa");
  const etapaParsed = etapaRaw ? OsEtapaKanbanEnum.safeParse(etapaRaw) : null;
  const search = sp.get("search");
  const leadId = sp.get("lead_id");
  const orcamentoId = sp.get("orcamento_id");

  try {
    const supabase = await createClient();
    const [{ ordens, orcamentosParaConverter }, contexto] = await Promise.all([
      listarOrdensServicoOrg(supabase, authz.org.orgId, {
        includeInactive,
        etapaKanban: etapaParsed?.success ? etapaParsed.data : null,
        search,
        leadId,
        orcamentoId,
      }),
      loadOrcamentosContextoOrg(supabase, authz.org.orgId),
    ]);

    const taxasPagamento = {
      taxa_pix_pct: contexto.configFinanceira.taxa_pix_pct,
      taxa_dinheiro_pct: contexto.configFinanceira.taxa_dinheiro_pct,
      taxa_debito_pct: contexto.configFinanceira.taxa_debito_pct,
      taxas_credito_parcelas_json: contexto.configFinanceira.taxas_credito_parcelas_json,
    };

    const sanitizedPayload = sanitizarOrcamentoPorPapel(
      {
        ordens,
        orcamentosParaConverter,
        ...contexto,
        podeVerCustos,
      },
      visRole,
    );

    return ok(
      {
        ...sanitizedPayload,
        taxasPagamento,
      },
      { requestId },
    );
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao carregar ordens de serviço.");
  }
}

export async function POST(req: NextRequest): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "mg_ordens_servico" });
  if (!authz.ok) return authz.response;

  const visRole = resolvePapelVisibilidade({
    role: authz.org.role,
    isPlatformAdmin: authz.user.is_platform_admin,
    support: Boolean(authz.user.support),
  });

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail("validation_failed", "Corpo JSON inválido.", 422, { requestId });
  }
  const raw = body as Record<string, unknown>;

  try {
    const supabase = await createClient();

    if (typeof raw.orcamentoId === "string" && raw.orcamentoId.trim() && !("tituloServico" in raw)) {
      const parsedFromOrc = fromOrcamentoBodySchema.safeParse(raw);
      if (!parsedFromOrc.success) {
        return fail(
          "validation_failed",
          parsedFromOrc.error.issues[0]?.message ?? "ID de orçamento inválido.",
          422,
          { requestId },
        );
      }

      const d = parsedFromOrc.data;
      const osRes = await criarOsDeOrcamento(
        supabase,
        authz.org.orgId,
        authz.user.id,
        d.orcamentoId,
        {
          ator: { type: "user", id: authz.user.id },
          requestId,
          idioma: authz.user.idioma,
          itemIndex: d.itemIndex,
          modalidadeEntrega: d.modalidadeEntrega,
          localEntrega: d.localEntrega,
        },
      );

      let record = await loadSingleOrdemServicoOrg(supabase, authz.org.orgId, osRes.osId);
      if (!record) {
        return fail("not_found", "Ordem de Serviço não encontrada após conversão.", 404, {
          requestId,
        });
      }

      if (
        osRes.created &&
        d.marcarSinalPago &&
        record.valorEntradaPrevisto > 0 &&
        record.pagamentos.every((p) => p.status !== "pago")
      ) {
        const payRes = await registrarPagamentoOsOrg(
          supabase,
          authz.org.orgId,
          authz.user.id,
          record.id,
          {
            descricao: `Sinal — ${record.formaPagamentoPrevista}`,
            formaPagamento: record.formaPagamentoPrevista,
            parcelas: 1,
            valorBruto: record.valorEntradaPrevisto,
            taxaPct: 0,
            taxaRepassada: false,
            status: "pago",
          },
          { requestId },
        );
        record = payRes.os;
      }

      return ok(
        sanitizarOrcamentoPorPapel(
          {
            record,
            created: osRes.created,
          },
          visRole,
        ),
        { requestId, status: osRes.created ? 201 : 200 },
      );
    }

    if (typeof raw.orcamentoId === "string" && raw.orcamentoId.trim() && !isUuid(raw.orcamentoId)) {
      return fail("validation_failed", "ID de orçamento inválido.", 422, { requestId });
    }

    const created = await criarOsManualOrg(supabase, authz.org.orgId, authz.user.id, raw, {
      requestId,
    });
    return ok(
      sanitizarOrcamentoPorPapel({ record: created, created: true }, visRole),
      { requestId, status: 201 },
    );
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao criar Ordem de Serviço.");
  }
}
