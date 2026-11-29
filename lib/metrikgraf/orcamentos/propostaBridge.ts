import type { SupabaseClient } from "@supabase/supabase-js";
import { emitLeadActivity } from "@/lib/leads/activity-emitter";
import { resolveOwnerPatch } from "@/lib/leads/owner-patch";
import { resolverPadroesDaProposta } from "@/lib/propostas/padroes-da-organizacao";
import { somarDiasNoFuso } from "@/lib/propostas/data-no-fuso";
import { RepoError } from "@/lib/metrikgraf/cadastros/repo";
import { fusoUtilizavel } from "@/lib/tempo/fusos";
import { ensureContactFromSnapshot } from "@/lib/metrikgraf/orcamentos/repo";

export interface GerarPropostaResult {
  proposalId: string;
  contactId: string;
  leadId: string;
  createdContact: boolean;
  createdLead: boolean;
  updatedProposal: boolean;
  totalCents: number;
}

function parseJsonObj(val: unknown): Record<string, unknown> {
  if (val && typeof val === "object" && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  return {};
}

function formatItemTechnicalSummary(item: Record<string, unknown>): string {
  const titulo = String(item.titulo_servico ?? item.tituloServico ?? "Item Técnico").trim();
  const dados = parseJsonObj(item.dados_json ?? item);
  const planosRaw = Array.isArray(dados.planos) ? dados.planos : [];
  const acabRaw = Array.isArray(dados.acabamentos) ? dados.acabamentos : [];

  const specs: string[] = [];
  if (planosRaw.length > 0) {
    const p0 = parseJsonObj(planosRaw[0]);
    const w = Number(p0.larguraCm ?? p0.largura_cm ?? 0);
    const h = Number(p0.alturaCm ?? p0.altura_cm ?? 0);
    const cores = String(p0.cores ?? "").trim();
    const sub = String(p0.substratoNome ?? p0.substrato_nome ?? "").trim();
    const dim = w > 0 && h > 0 ? `${w}×${h} cm` : "";
    const parts = [dim, cores ? `(${cores})` : "", sub].filter(Boolean);
    if (parts.length > 0) specs.push(parts.join(" "));
  }

  const acabChecked = acabRaw
    .map((a) => parseJsonObj(a))
    .filter((a) => a.checked !== false && typeof a.nome === "string" && a.nome.trim().length > 0)
    .map((a) => String(a.nome).trim());
  if (acabChecked.length > 0) {
    specs.push(`Acab.: ${acabChecked.slice(0, 4).join(", ")}`);
  }

  return specs.length > 0 ? `${titulo} — ${specs.join(" • ")}` : titulo;
}

/**
 * Resolve ou cria um contato no CRM a partir do snapshot de `mg_orcamentos`,
 * sem duplicar contatos existentes por telefone ou e-mail e garantindo
 * conformidade com `contacts_phone_e164_format` e `contacts_email_format`.
 */
export async function resolveOrCreateContactForOrcamento(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  orcRow: Record<string, unknown>,
): Promise<{ contactId: string; created: boolean }> {
  return ensureContactFromSnapshot(supabase, organizationId, userId, orcRow);
}

/**
 * Regra 2b: gera ou atualiza o rascunho de Proposta Comercial (`crm_proposals` + `crm_proposal_items`)
 * a partir de um orçamento técnico MetrikGraf, criando contato + negócio aberto no 1º estágio
 * do funil padrão quando ausentes. Nunca move `crm_leads.stage_id` para etapas posteriores.
 */
export async function gerarOuAtualizarPropostaDoOrcamento(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  orcamentoId: string,
): Promise<GerarPropostaResult> {
  const { data: orcData, error: orcErr } = await supabase
    .from("mg_orcamentos")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("id", orcamentoId)
    .maybeSingle();

  if (orcErr) {
    throw new RepoError("internal_error", `Falha ao ler orçamento: ${orcErr.message}`, 500);
  }
  if (!orcData) {
    throw new RepoError("not_found", "Orçamento não encontrado para gerar proposta.", 404);
  }
  const orcRow = orcData as Record<string, unknown>;

  const { data: itensRows, error: itensErr } = await supabase
    .from("mg_orcamento_itens")
    .select("*")
    .eq("organization_id", organizationId)
    .eq("orcamento_id", orcamentoId)
    .order("ordem", { ascending: true });

  if (itensErr) {
    throw new RepoError("internal_error", `Falha ao ler itens do orçamento: ${itensErr.message}`, 500);
  }

  const payloadJson = parseJsonObj(orcRow.payload_json);
  const rawItems: Array<Record<string, unknown>> =
    Array.isArray(itensRows) && itensRows.length > 0
      ? (itensRows as Array<Record<string, unknown>>)
      : Array.isArray(payloadJson.itens)
        ? (payloadJson.itens as Array<Record<string, unknown>>)
        : [];

  const { contactId, created: createdContact } = await resolveOrCreateContactForOrcamento(
    supabase,
    organizationId,
    userId,
    orcRow,
  );

  const { data: orgData } = await supabase
    .from("organizations")
    .select("currency, timezone, settings")
    .eq("id", organizationId)
    .maybeSingle();

  const orgRow = (orgData as { currency?: string; timezone?: string; settings?: unknown } | null) ?? {};
  const moeda =
    typeof orgRow.currency === "string" && /^[A-Z]{3}$/.test(orgRow.currency)
      ? orgRow.currency
      : "BRL";
  const fuso = fusoUtilizavel(orgRow.timezone);
  const padroes = resolverPadroesDaProposta(orgRow.settings);

  const valorTotalOrc = Math.max(0, Number(orcRow.valor_total ?? 0));
  const totalCents = Math.max(0, Math.round(valorTotalOrc * 100));

  const cliSnap = parseJsonObj(orcRow.cliente_snapshot_json);
  const clienteNome =
    String(orcRow.cliente_nome ?? cliSnap.nomeRazao ?? "Cliente de Orçamento").trim() ||
    "Cliente de Orçamento";
  const codigoExibicao = String(orcRow.codigo_exibicao ?? "").trim();
  const primeiroTitulo =
    rawItems.length > 0
      ? String(rawItems[0]!.titulo_servico ?? rawItems[0]!.tituloServico ?? "Produção Gráfica").trim()
      : "Orçamento Técnico";

  let leadId = typeof orcRow.lead_id === "string" && orcRow.lead_id ? orcRow.lead_id : null;
  let existingLead: Record<string, unknown> | null = null;
  if (leadId) {
    const { data: lRow } = await supabase
      .from("crm_leads")
      .select("id, contact_id, stage_id, value_cents")
      .eq("organization_id", organizationId)
      .eq("id", leadId)
      .maybeSingle();
    if (lRow) {
      existingLead = lRow as Record<string, unknown>;
    } else {
      leadId = null;
    }
  }

  let createdLead = false;
  if (!leadId) {
    const { data: pipeline, error: pipErr } = await supabase
      .from("crm_pipelines")
      .select("id")
      .eq("organization_id", organizationId)
      .eq("is_archived", false)
      .order("is_default", { ascending: false })
      .order("position", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (pipErr) {
      throw new RepoError("internal_error", `Falha ao localizar funil padrão: ${pipErr.message}`, 500);
    }
    if (!pipeline) {
      throw new RepoError(
        "validation_failed",
        "Nenhum funil comercial ativo configurado para criar o negócio automaticamente.",
        422,
      );
    }

    const { data: stages, error: stgErr } = await supabase
      .from("crm_stages")
      .select("id, name, position, is_won, is_lost")
      .eq("organization_id", organizationId)
      .eq("pipeline_id", (pipeline as { id: string }).id)
      .eq("is_archived", false)
      .order("position", { ascending: true });

    if (stgErr) {
      throw new RepoError("internal_error", `Falha ao localizar etapas do funil: ${stgErr.message}`, 500);
    }
    const stageList = (stages ?? []) as Array<{
      id: string;
      is_won?: boolean;
      is_lost?: boolean;
    }>;
    const initialStage = stageList.find((s) => !s.is_won && !s.is_lost) ?? stageList[0];
    if (!initialStage) {
      throw new RepoError(
        "validation_failed",
        "O funil padrão não possui etapa ativa inicial.",
        422,
      );
    }

    const owner = resolveOwnerPatch({ owner_user_id: userId });
    const ownerFields = owner.ok && owner.patch ? owner.patch : { owner_user_id: userId, owner_agent_id: null, owner_kind: "user" as const };

    const { data: newLead, error: leadInsErr } = await supabase
      .from("crm_leads")
      .insert({
        organization_id: organizationId,
        pipeline_id: (pipeline as { id: string }).id,
        stage_id: initialStage.id,
        contact_id: contactId,
        title: codigoExibicao ? `${primeiroTitulo} (${codigoExibicao})` : `${primeiroTitulo} — ${clienteNome}`,
        status: "open",
        value_cents: totalCents,
        currency: moeda,
        ...ownerFields,
        assigned_at: new Date().toISOString(),
        source: "manual",
        created_by_user_id: userId,
      })
      .select("id")
      .single();

    if (leadInsErr || !newLead) {
      throw new RepoError(
        "internal_error",
        `Falha ao criar negócio vinculado à proposta: ${leadInsErr?.message ?? "erro desconhecido"}`,
        500,
      );
    }

    leadId = String((newLead as { id: string }).id);
    createdLead = true;
  } else if (existingLead) {
    // Regra 2b: ao gerar/atualizar rascunho de proposta, atualiza apenas valor (e contato se vazio).
    // NUNCA atualiza stage_id nem status do lead neste fluxo.
    const leadPatch: Record<string, unknown> = { value_cents: totalCents };
    if (!existingLead.contact_id) {
      leadPatch.contact_id = contactId;
    }
    await supabase
      .from("crm_leads")
      .update(leadPatch)
      .eq("organization_id", organizationId)
      .eq("id", leadId);
  }

  // Monta os itens para crm_proposal_items (sem custos RKW ou % margem).
  // product_id permanece null para preservar o preço calculado pelo motor técnico MetrikGraf.
  const proposalItems =
    rawItems.length > 0
      ? rawItems.map((it, idx) => {
          const qty = Math.max(0.001, Number(it.quantidade ?? 1));
          const valItemReais = Math.max(0, Number(it.valor_total ?? (idx === 0 ? valorTotalOrc : 0)));
          const precoUnitCents = Math.max(0, Math.round((valItemReais * 100) / qty));
          return {
            product_id: null as string | null,
            descricao: formatItemTechnicalSummary(it),
            quantidade: qty,
            preco_unitario_cents: precoUnitCents,
            desconto_cents: 0,
            position: idx + 1,
          };
        })
      : [
          {
            product_id: null as string | null,
            descricao: codigoExibicao ? `Orçamento Técnico ${codigoExibicao}` : "Orçamento Técnico",
            quantidade: 1,
            preco_unitario_cents: totalCents,
            desconto_cents: 0,
            position: 1,
          },
        ];

  const prazoDiasUteis = Math.max(
    1,
    rawItems.reduce(
      (maxDias, it) => Math.max(maxDias, Math.trunc(Number(it.prazo_dias_uteis ?? it.prazoDiasUteis ?? 4))),
      1,
    ),
  );

  const validadeDias = Math.max(1, Math.trunc(Number(orcRow.validade_dias ?? padroes.defaultValidDays)));
  const validUntil = somarDiasNoFuso(new Date(), validadeDias, fuso);
  const pagamentoTexto =
    typeof orcRow.condicao_pagamento_texto === "string" && orcRow.condicao_pagamento_texto.trim().length > 0
      ? orcRow.condicao_pagamento_texto.trim()
      : null;
  const obsComerciais =
    typeof orcRow.observacoes_comerciais === "string" && orcRow.observacoes_comerciais.trim().length > 0
      ? orcRow.observacoes_comerciais.trim()
      : padroes.defaultConditions;

  const tituloProposta = codigoExibicao
    ? `Orçamento ${codigoExibicao} — ${primeiroTitulo}`
    : `${primeiroTitulo} — ${clienteNome}`;

  // Verifica se já existe um rascunho em aberto para este lead ou vinculado ao orçamento
  let draftProposal: { id: string; revision: number } | null = null;
  if (typeof orcRow.proposal_id === "string" && orcRow.proposal_id) {
    const { data: linkedProp } = await supabase
      .from("crm_proposals")
      .select("id, status, revision")
      .eq("organization_id", organizationId)
      .eq("id", orcRow.proposal_id)
      .maybeSingle();
    if (linkedProp && (linkedProp as { status?: string }).status === "rascunho") {
      draftProposal = {
        id: String((linkedProp as { id: string }).id),
        revision: Number((linkedProp as { revision?: number }).revision ?? 1),
      };
    }
  }

  if (!draftProposal) {
    const { data: openDraft } = await supabase
      .from("crm_proposals")
      .select("id, revision")
      .eq("organization_id", organizationId)
      .eq("lead_id", leadId)
      .eq("status", "rascunho")
      .maybeSingle();
    if (openDraft) {
      draftProposal = {
        id: String((openDraft as { id: string }).id),
        revision: Number((openDraft as { revision?: number }).revision ?? 1),
      };
    }
  }

  let proposalId: string;
  let updatedProposal = false;

  if (draftProposal) {
    const { error: updErr } = await supabase
      .from("crm_proposals")
      .update({
        contact_id: contactId,
        conversation_id:
          typeof orcRow.conversation_id === "string" && orcRow.conversation_id
            ? orcRow.conversation_id
            : null,
        titulo: tituloProposta,
        condicoes: obsComerciais ?? null,
        pagamento: pagamentoTexto,
        prazo_dias_uteis: prazoDiasUteis,
        valid_until: validUntil,
        total_cents: totalCents,
        pricing_status: "manual",
        revision: draftProposal.revision + 1,
      })
      .eq("organization_id", organizationId)
      .eq("id", draftProposal.id)
      .eq("status", "rascunho");

    if (updErr) {
      throw new RepoError("internal_error", `Falha ao atualizar rascunho de proposta: ${updErr.message}`, 500);
    }

    await supabase
      .from("crm_proposal_items")
      .delete()
      .eq("organization_id", organizationId)
      .eq("proposal_id", draftProposal.id);

    proposalId = draftProposal.id;
    updatedProposal = true;
  } else {
    const { data: createdProp, error: propErr } = await supabase
      .from("crm_proposals")
      .insert({
        organization_id: organizationId,
        lead_id: leadId,
        contact_id: contactId,
        conversation_id:
          typeof orcRow.conversation_id === "string" && orcRow.conversation_id
            ? orcRow.conversation_id
            : null,
        status: "rascunho",
        titulo: tituloProposta,
        condicoes: obsComerciais ?? null,
        pagamento: pagamentoTexto,
        prazo_dias_uteis: prazoDiasUteis,
        valid_until: validUntil,
        total_cents: totalCents,
        pricing_status: "manual",
        moeda,
      })
      .select("id")
      .single();

    if (propErr || !createdProp) {
      throw new RepoError(
        "internal_error",
        `Falha ao criar rascunho de proposta: ${propErr?.message ?? "erro desconhecido"}`,
        500,
      );
    }
    proposalId = String((createdProp as { id: string }).id);
  }

  if (proposalItems.length > 0) {
    const { error: insItemsErr } = await supabase.from("crm_proposal_items").insert(
      proposalItems.map((it) => ({
        organization_id: organizationId,
        proposal_id: proposalId,
        product_id: it.product_id,
        descricao: it.descricao,
        quantidade: it.quantidade,
        preco_unitario_cents: it.preco_unitario_cents,
        desconto_cents: it.desconto_cents,
        position: it.position,
      })),
    );
    if (insItemsErr) {
      throw new RepoError(
        "internal_error",
        `Falha ao gravar itens da proposta: ${insItemsErr.message}`,
        500,
      );
    }
  }

  await supabase
    .from("mg_orcamentos")
    .update({
      contact_id: contactId,
      lead_id: leadId,
      proposal_id: proposalId,
      payload_json: {
        ...payloadJson,
        contactId,
        leadId,
        proposalId,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("organization_id", organizationId)
    .eq("id", orcamentoId);

  if (createdLead) {
    void emitLeadActivity(supabase, {
      organizationId,
      leadId,
      contactId,
      type: "lead_created",
      sourceModule: "metrikgraf_orcamentos",
      sourceId: orcamentoId,
      actor: { type: "user", id: userId },
      reason: `Negócio aberto a partir do orçamento ${codigoExibicao || clienteNome}`,
    });
  }

  void emitLeadActivity(supabase, {
    organizationId,
    leadId,
    contactId,
    type: "proposal_drafted",
    sourceModule: "metrikgraf_orcamentos",
    sourceId: proposalId,
    actor: { type: "user", id: userId },
    reason: updatedProposal
      ? `Rascunho de proposta atualizado pelo orçamento ${codigoExibicao || orcamentoId}`
      : `Rascunho de proposta gerado pelo orçamento ${codigoExibicao || orcamentoId}`,
  });

  return {
    proposalId,
    contactId,
    leadId,
    createdContact,
    createdLead,
    updatedProposal,
    totalCents,
  };
}
