import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { HandlerCtx } from "@/lib/api/handlers/types";
import type { Idioma } from "@/lib/i18n/idiomas";
import { emitLeadActivity } from "@/lib/leads/activity-emitter";
import { logger } from "@/lib/logger";
import { encontrarEtapaDoFunilPorTipo } from "@/lib/metrikgraf/integracao/travasFunil";
import { criarOsDeOrcamento } from "@/lib/metrikgraf/ordens-servico/criarDeOrcamento";
import { moveLeadHandler } from "@/app/api/v1/leads/_handler";

function asRows(data: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(data)) return data as Array<Record<string, unknown>>;
  if (data && typeof data === "object") return [data as Record<string, unknown>];
  return [];
}

/**
 * Confere (fail-closed) se uma proposta do CRM (`crm_proposals`) está vinculada
 * a algum orçamento técnico ativo (`mg_orcamentos`). Usado fora de `app/api/**`
 * para liberar o envio pelo papel `"agent"` em orçamentos da gráfica mantendo
 * `"manager"` para propostas genéricas do CRM.
 */
export async function propostaVinculadaAMetrikGraf(
  supabase: SupabaseClient,
  organizationId: string,
  proposalId: string,
): Promise<boolean> {
  try {
    const { data, error } = await supabase
      .from("mg_orcamentos")
      .select("id, ativo")
      .eq("organization_id", organizationId)
      .eq("proposal_id", proposalId)
      .eq("ativo", true)
      .limit(1)
      .maybeSingle();

    if (error || !data) return false;
    return (data as { ativo?: boolean }).ativo !== false;
  } catch (err) {
    logger.warn("propostaHooks: falha ao checar vínculo de proposta com mg_orcamentos", {
      organizationId,
      proposalId,
      erro: err instanceof Error ? err.message : String(err),
    });
    return false;
  }
}

/**
 * Hook pós-envio de `POST /api/v1/proposals/[id]/send`: quando a proposta enviada
 * pertence a um orçamento MetrikGraf, grava `enviado_whatsapp_em`, marca `status = 'enviado'`
 * (se ainda não convertido) e move o negócio para `"acompanhar_proposta"` com `metrikgraf_sync`.
 */
export async function sincronizarOrcamentoAposEnvioProposta(
  admin: SupabaseClient,
  params: {
    organizationId: string;
    userId: string;
    proposalId: string;
    leadId: string | null;
    requestId?: string;
    idioma?: Idioma;
  },
): Promise<void> {
  const { data, error } = await admin
    .from("mg_orcamentos")
    .select("id, status, codigo_exibicao, lead_id, contact_id, ativo")
    .eq("organization_id", params.organizationId)
    .eq("proposal_id", params.proposalId)
    .eq("ativo", true);

  if (error) {
    throw new Error(`sincronizarOrcamentoAposEnvioProposta: ${error.message}`);
  }

  const orcs = asRows(data).filter((o) => o.ativo !== false && typeof o.id === "string");
  if (orcs.length === 0) return;

  const nowIso = new Date().toISOString();
  const requestId = params.requestId ?? randomUUID();

  for (const orc of orcs) {
    const nextStatus = orc.status === "convertido_os" ? "convertido_os" : "enviado";
    const { error: updErr } = await admin
      .from("mg_orcamentos")
      .update({
        enviado_whatsapp_em: nowIso,
        status: nextStatus,
        updated_at: nowIso,
      })
      .eq("organization_id", params.organizationId)
      .eq("id", String(orc.id));

    if (updErr) {
      throw new Error(`sincronizarOrcamentoAposEnvioProposta.update: ${updErr.message}`);
    }
  }

  const targetLeadId =
    params.leadId ??
    (typeof orcs[0]?.lead_id === "string" && orcs[0].lead_id ? orcs[0].lead_id : null);
  if (!targetLeadId) return;

  const { data: leadRow, error: leadErr } = await admin
    .from("crm_leads")
    .select("id, pipeline_id, stage_id, status")
    .eq("organization_id", params.organizationId)
    .eq("id", targetLeadId)
    .maybeSingle();

  if (leadErr) {
    throw new Error(`sincronizarOrcamentoAposEnvioProposta.lead: ${leadErr.message}`);
  }

  const typedLead = leadRow as {
    id: string;
    pipeline_id?: string;
    stage_id?: string;
    status?: string;
  } | null;

  if (!typedLead || !typedLead.pipeline_id) return;
  if (typedLead.status && typedLead.status !== "open") return;

  const acompanharStageId = await encontrarEtapaDoFunilPorTipo(
    admin,
    params.organizationId,
    typedLead.pipeline_id,
    "acompanhar_proposta",
  );

  if (acompanharStageId && acompanharStageId !== typedLead.stage_id) {
    const moveCtx: HandlerCtx = {
      organization_id: params.organizationId,
      actor: { type: "user", id: params.userId },
      requestId,
      idioma: params.idioma ?? "pt-BR",
    };
    await moveLeadHandler(admin, moveCtx, typedLead.id, {
      to_stage_id: acompanharStageId,
      reason: `Orçamento ${String(orcs[0]?.codigo_exibicao ?? "")} enviado via WhatsApp`.trim(),
      origem_sincronizacao: "metrikgraf_sync",
    });
  }
}

/**
 * Hook pós-decisão de `POST /api/v1/proposals/[id]/decide`:
 * - `"aceita"`: gera O.S. idempotente (`criarOsDeOrcamento`) e avança o lead para Produção;
 * - `"recusada"`: marca o(s) orçamento(s) vinculados (ainda não convertidos) como `'recusado'`.
 */
export async function tratarDecisaoPropostaGrafica(
  supabase: SupabaseClient,
  params: {
    organizationId: string;
    userId: string;
    proposalId: string;
    decisao: "aceita" | "recusada";
    requestId?: string;
    idioma?: Idioma;
  },
): Promise<{ osCriadas: string[]; orcamentosRecusados: number }> {
  const { data, error } = await supabase
    .from("mg_orcamentos")
    .select("id, status, lead_id, contact_id, codigo_exibicao, ativo")
    .eq("organization_id", params.organizationId)
    .eq("proposal_id", params.proposalId)
    .eq("ativo", true)
    .order("revisao", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error(`tratarDecisaoPropostaGrafica.select: ${error.message}`);
  }

  const orcs = asRows(data).filter((o) => o.ativo !== false && typeof o.id === "string");
  if (orcs.length === 0) {
    return { osCriadas: [], orcamentosRecusados: 0 };
  }

  if (params.decisao === "aceita") {
    const osCriadas: string[] = [];
    for (const orc of orcs) {
      const osRes = await criarOsDeOrcamento(
        supabase,
        params.organizationId,
        params.userId,
        String(orc.id),
        {
          requestId: params.requestId,
          idioma: params.idioma,
        },
      );
      osCriadas.push(osRes.osId);

      if (typeof orc.lead_id === "string" && orc.lead_id) {
        void emitLeadActivity(supabase, {
          organizationId: params.organizationId,
          leadId: orc.lead_id,
          contactId: typeof orc.contact_id === "string" ? orc.contact_id : null,
          type: "proposal_accepted",
          sourceModule: "metrikgraf_orcamentos",
          sourceId: osRes.osId,
          actor: { type: "user", id: params.userId },
          reason: `O.S. ${osRes.numeroOs} criada automaticamente após aceite da proposta`,
        });
      }
    }
    return { osCriadas, orcamentosRecusados: 0 };
  }

  const nowIso = new Date().toISOString();
  const idsParaRecusar = orcs
    .filter((o) => o.status !== "convertido_os" && o.status !== "recusado")
    .map((o) => String(o.id));

  if (idsParaRecusar.length > 0) {
    const updQuery = supabase
      .from("mg_orcamentos")
      .update({ status: "recusado", updated_at: nowIso })
      .eq("organization_id", params.organizationId);
    const { error: updErr } =
      idsParaRecusar.length === 1
        ? await updQuery.eq("id", idsParaRecusar[0]!)
        : await updQuery.in("id", idsParaRecusar);

    if (updErr) {
      throw new Error(`tratarDecisaoPropostaGrafica.recusar: ${updErr.message}`);
    }
  }

  return { osCriadas: [], orcamentosRecusados: idsParaRecusar.length };
}
