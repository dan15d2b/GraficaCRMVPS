import { describe, expect, it, vi } from "vitest";

import {
  podeVerCustosMargem,
  sanitizarOrcamentoPorPapel,
} from "@/lib/metrikgraf/orcamentos/visibilidade";
import { OrcamentoCreateInputSchema } from "@/lib/metrikgraf/validators/orcamentos";
import { gerarOuAtualizarPropostaDoOrcamento } from "@/lib/metrikgraf/orcamentos/propostaBridge";
import { ensureContactFromSnapshot } from "@/lib/metrikgraf/orcamentos/repo";
import { hashCpf } from "@/lib/contacts/cpf";
import { calcularTotal } from "@/lib/propostas/total";
import type { ProposalItemInput } from "@/lib/propostas/tipos";
import { corpoDaEdicao, rascunhoDaEdicao } from "@/lib/catalogo/edicao-do-produto";
import { produtoPatchSchema, type Produto } from "@/lib/schemas/produtos";

function buildSensitiveQuotePayload() {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    codigoExibicao: "001001.01",
    precoVendaTotal: 1580.5,
    precoUnitario: 1.58,
    valorTotalCalculado: 1580.5,
    valorFinalComTaxas: 1580.5,
    semaforoMargem: "indigo_saudavel",
    custoTotal: 710.25,
    custoTotalCalculado: 710.25,
    custoMaterialTotal: 420.0,
    custoMaquinaRkwTotal: 190.25,
    custoAcabamentosTotal: 100.0,
    custoHoraRkw: 95.5,
    lucroLiquido: 495.4,
    lucroLiquidoCalculado: 495.4,
    lucroLiquidoReal: 495.4,
    margemPct: 31.34,
    margemConfiguradaPct: 35,
    margemRealSobreVendaPct: 31.34,
    margemOverridePct: 35,
    impostosAplicadosPct: 14.7,
    taxaPagamentoPct: 0,
    overridesDetectados: [
      {
        escopo: "Fechamento",
        campo: "margem_lucro_pct",
        valorAutomatico: "35",
        valorManual: "38",
      },
    ],
    rkwRows: [
      {
        componente: "Hora-Máquina RKW",
        detalhe: "60 min × R$ 95.50/h",
        custo: 95.5,
        pct: "13,4%",
      },
    ],
    itens: [
      {
        id: "itm-1",
        tituloServico: "Folder Institucional A4",
        quantidade: 1000,
        unidadeComercial: "Un",
        precoVendaTotal: 1580.5,
        precoUnitario: 1.58,
        valorVendaItemComTaxas: 1580.5,
        valorUnitarioFinal: 1.5805,
        custoTotal: 710.25,
        custoTotalItem: 710.25,
        custoSubstratoTotal: 320,
        custoMaquinaRkwTotal: 190.25,
        margemTipoPct: 38,
        impostosTipoPct: 14.7,
        rkwRows: [
          {
            componente: "Substrato / Mídia",
            detalhe: "Couché 170g",
            custo: 320,
            pct: "45,0%",
          },
        ],
        planos: [
          {
            id: "pln-1",
            planoNome: "Miolo",
            larguraCm: 21,
            alturaCm: 29.7,
            pecasPorFolha: 4,
            custoHoraRkwAuto: 95.5,
            custoHoraRkwAplicado: 95.5,
            custoHoraRkwOverride: null,
            custoUnitarioSubstratoAuto: 1.05,
            custoUnitarioSubstratoAplicado: 1.05,
            custoUnitarioSubstratoOverride: null,
            custoTotalPlano: 510.25,
            custoSubstrato: 320,
            custoMaquinaRkw: 190.25,
            insumoDetalhe: "120 clq × R$ 0,28 • Versant 180",
            comparadorMaquinas: [
              {
                maquinaCodigo: "MAQ-1",
                machineName: "Versant 180",
                nestingText: "4 pçs/fl",
                tempoMin: 24,
                planCost: 510.25,
                custoHoraRkw: 95.5,
                selected: true,
              },
            ],
            painelInput: {
              planoNome: "Miolo",
              stockWidthCm: 66,
              stockHeightCm: 96,
              custoUnitarioSubstrato: 1.05,
              custoPorPassada: 0.28,
            },
          },
        ],
      },
    ],
  };
}

describe("Regra 4a — Sigilo de custos, RKW e margem por papel", () => {
  it.each(["agent", "viewer"] as const)(
    "remove custos, RKW, margem %%, lucro e memória de cálculo para %s mantendo venda e semáforo",
    (role) => {
      expect(podeVerCustosMargem(role)).toBe(false);

      const raw = buildSensitiveQuotePayload();
      const sanitized = sanitizarOrcamentoPorPapel(raw, role);

      // Mantém venda final, unitário, dimensões e semáforo
      expect(sanitized.precoVendaTotal).toBe(1580.5);
      expect(sanitized.precoUnitario).toBe(1.58);
      expect(sanitized.valorTotalCalculado).toBe(1580.5);
      expect(sanitized.semaforoMargem).toBe("indigo_saudavel");

      // Remove custos/RKW/lucro/margem/memória no topo
      expect(sanitized).not.toHaveProperty("custoTotal");
      expect(sanitized).not.toHaveProperty("custoTotalCalculado");
      expect(sanitized).not.toHaveProperty("custoMaterialTotal");
      expect(sanitized).not.toHaveProperty("custoMaquinaRkwTotal");
      expect(sanitized).not.toHaveProperty("custoHoraRkw");
      expect(sanitized).not.toHaveProperty("lucroLiquido");
      expect(sanitized).not.toHaveProperty("lucroLiquidoReal");
      expect(sanitized).not.toHaveProperty("margemPct");
      expect(sanitized).not.toHaveProperty("margemConfiguradaPct");
      expect(sanitized).not.toHaveProperty("margemRealSobreVendaPct");
      expect(sanitized).not.toHaveProperty("overridesDetectados");
      expect(sanitized).not.toHaveProperty("rkwRows");

      // Remove em itens e planos preservando venda, medidas e imposição
      const item = sanitized.itens[0]!;
      expect(item.precoVendaTotal).toBe(1580.5);
      expect(item.precoUnitario).toBe(1.58);
      expect(item).not.toHaveProperty("custoTotal");
      expect(item).not.toHaveProperty("custoTotalItem");
      expect(item).not.toHaveProperty("custoSubstratoTotal");
      expect(item).not.toHaveProperty("margemTipoPct");
      expect(item).not.toHaveProperty("rkwRows");

      const plano = item.planos[0]!;
      expect(plano.larguraCm).toBe(21);
      expect(plano.alturaCm).toBe(29.7);
      expect(plano.pecasPorFolha).toBe(4);
      expect(plano).not.toHaveProperty("custoTotalPlano");
      expect(plano).not.toHaveProperty("custoHoraRkwAuto");
      expect(plano).not.toHaveProperty("custoHoraRkwAplicado");
      expect(plano).not.toHaveProperty("custoUnitarioSubstratoAuto");
      expect(plano).not.toHaveProperty("custoUnitarioSubstratoAplicado");
      expect(plano).not.toHaveProperty("insumoDetalhe");
      expect(plano.comparadorMaquinas[0]).toMatchObject({
        machineName: "Versant 180",
        nestingText: "4 pçs/fl",
      });
      expect(plano.comparadorMaquinas[0]).not.toHaveProperty("planCost");
      expect(plano.comparadorMaquinas[0]).not.toHaveProperty("custoHoraRkw");
      expect(plano.painelInput).not.toHaveProperty("custoUnitarioSubstrato");
      expect(plano.painelInput).not.toHaveProperty("custoPorPassada");
    },
  );

  it.each(["manager", "admin", "owner"] as const)(
    "preserva todos os campos de custo, RKW e margem para %s",
    (role) => {
      expect(podeVerCustosMargem(role)).toBe(true);

      const raw = buildSensitiveQuotePayload();
      const preserved = sanitizarOrcamentoPorPapel(raw, role);

      expect(preserved.custoTotal).toBe(710.25);
      expect(preserved.custoHoraRkw).toBe(95.5);
      expect(preserved.lucroLiquido).toBe(495.4);
      expect(preserved.margemRealSobreVendaPct).toBe(31.34);
      expect(preserved.rkwRows).toHaveLength(1);
      expect(preserved.itens[0]!.custoTotalItem).toBe(710.25);
      expect(preserved.itens[0]!.planos[0]!.custoHoraRkwAplicado).toBe(95.5);
      expect(preserved.itens[0]!.planos[0]!.comparadorMaquinas[0]!.planCost).toBe(510.25);
    },
  );

  it("remove RKW/custos/taxas do contexto para agent preservando margens geométricas de máquina/chapa", () => {
    const contextPayload = {
      machines: [
        {
          id: "maq-1",
          nome: "Versant 180",
          margem_lateral_mm: 5,
          custo_hora_rkw_efetivo: 145.8,
          depreciacao_hora: 22.5,
          custo_insumo_json: { cor_media: 0.28 },
        },
      ],
      substrates: [
        {
          id: "sub-1",
          nome: "Couché 170g",
          custo_unitario: 1.45,
          margemBordaChapaMm: 15,
        },
      ],
      configFinanceira: {
        margem_lucro_padrao_pct: 35,
        margem_minima_alerta_pct: 20,
        taxas_credito_parcelas_json: { "1": 3.5, "6": 8.9 },
      },
      tiposOrcamento: [
        {
          id: "prod-1",
          nome: "Folder A4",
          margem_padrao_pct: 42,
        },
      ],
      totalManualOverride: 1990,
      hasTotalManualOverride: true,
    };

    const sanitized = sanitizarOrcamentoPorPapel(contextPayload, "agent");
    expect(sanitized.machines[0]!.margem_lateral_mm).toBe(5);
    expect(sanitized.machines[0]).not.toHaveProperty("custo_hora_rkw_efetivo");
    expect(sanitized.machines[0]).not.toHaveProperty("depreciacao_hora");
    expect(sanitized.machines[0]).not.toHaveProperty("custo_insumo_json");
    expect(sanitized.substrates[0]!.margemBordaChapaMm).toBe(15);
    expect(sanitized.substrates[0]).not.toHaveProperty("custo_unitario");
    expect(sanitized.configFinanceira).not.toHaveProperty("margem_lucro_padrao_pct");
    expect(sanitized.configFinanceira).not.toHaveProperty("taxas_credito_parcelas_json");
    expect(sanitized.tiposOrcamento[0]).not.toHaveProperty("margem_padrao_pct");
    expect(sanitized).not.toHaveProperty("totalManualOverride");
    expect(sanitized).not.toHaveProperty("hasTotalManualOverride");
  });
});

describe("Cliente digitável na hora — Schema de criação de orçamento", () => {
  const itemValido = {
    id: "itm-1",
    tituloServico: "Cartão de Visita Couché 300g",
    quantidade: 1000,
    unidadeComercial: "Un",
    prazoDiasUteis: 3,
    planos: [
      {
        id: "pln-1",
        nome: "Plano #1",
        larguraCm: 9,
        alturaCm: 5,
      },
    ],
  };

  it('aceita cliente_nome "João da Padaria" com contact_id: null, cliente_telefone: "" e cliente_documento: ""', () => {
    const parsed = OrcamentoCreateInputSchema.safeParse({
      cliente_nome: "João da Padaria",
      contact_id: null,
      cliente_telefone: "",
      cliente_documento: "",
      itens: [itemValido],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.cliente.nomeRazao).toBe("João da Padaria");
      expect(parsed.data.contactId).toBeNull();
      expect(parsed.data.cliente.telefoneSolicitante).toBe("");
      expect(parsed.data.cliente.cpfCnpj).toBeNull();
    }
  });

  it("rejeita cliente_nome vazio", () => {
    const parsed = OrcamentoCreateInputSchema.safeParse({
      cliente_nome: "   ",
      contact_id: null,
      cliente_telefone: "",
      cliente_documento: "",
      itens: [itemValido],
    });

    expect(parsed.success).toBe(false);
  });
});

describe("Regra 2b — gerarOuAtualizarPropostaDoOrcamento com cliente avulso", () => {
  it("cria contacts + crm_leads + crm_proposals + crm_proposal_items em centavos inteiros e NÃO move etapa para Acompanhar Proposta", async () => {
    const orgId = "22222222-2222-4222-8222-222222222222";
    const userId = "11111111-1111-4111-8111-111111111111";
    const orcId = "33333333-3333-4333-8333-333333333333";
    const pipelineId = "44444444-4444-4444-8444-444444444444";
    const stageInicialId = "55555555-5555-4555-8555-555555555555";
    const stageAcompanharId = "66666666-6666-4666-8666-666666666666";

    const dbState: {
      mg_orcamentos: Array<Record<string, unknown>>;
      mg_orcamento_itens: Array<Record<string, unknown>>;
      contacts: Array<Record<string, unknown>>;
      crm_pipelines: Array<Record<string, unknown>>;
      crm_stages: Array<Record<string, unknown>>;
      crm_leads: Array<Record<string, unknown>>;
      crm_proposals: Array<Record<string, unknown>>;
      crm_proposal_items: Array<Record<string, unknown>>;
      crm_lead_activities: Array<Record<string, unknown>>;
    } = {
      mg_orcamentos: [
        {
          id: orcId,
          organization_id: orgId,
          numero_sequencial: 1001,
          revisao: 1,
          codigo_exibicao: "001001.01",
          contact_id: null,
          lead_id: null,
          conversation_id: null,
          proposal_id: null,
          cliente_nome: "João da Padaria",
          cliente_telefone: "",
          cliente_documento: null,
          cliente_email: null,
          cliente_snapshot_json: {
            nomeRazao: "João da Padaria",
            telefoneSolicitante: "",
          },
          validade_dias: 15,
          condicao_pagamento_texto: "PIX — À Vista (100%)",
          observacoes_comerciais: "Entrega em balcão",
          valor_total: 450.0,
          payload_json: {},
        },
      ],
      mg_orcamento_itens: [
        {
          id: "77777777-7777-4777-8777-777777777777",
          organization_id: orgId,
          orcamento_id: orcId,
          ordem: 1,
          catalog_product_id: null,
          titulo_servico: "Folder Promocional A4 Couché 170g",
          quantidade: 1000,
          unidade_comercial: "Un",
          prazo_dias_uteis: 4,
          valor_total: 450.0,
          dados_json: {
            planos: [{ nome: "Miolo", larguraCm: 21, alturaCm: 29.7, cores: "4x4" }],
            acabamentos: [{ nome: "Dobra Simples", checked: true }],
          },
        },
      ],
      contacts: [],
      crm_pipelines: [
        {
          id: pipelineId,
          organization_id: orgId,
          name: "Funil Principal",
          is_default: true,
          is_archived: false,
          position: 1,
        },
      ],
      crm_stages: [
        {
          id: stageInicialId,
          organization_id: orgId,
          pipeline_id: pipelineId,
          name: "Novo Atendimento",
          position: 1,
          is_won: false,
          is_lost: false,
          is_archived: false,
        },
        {
          id: stageAcompanharId,
          organization_id: orgId,
          pipeline_id: pipelineId,
          name: "Acompanhar Proposta",
          position: 2,
          is_won: false,
          is_lost: false,
          is_archived: false,
        },
      ],
      crm_leads: [],
      crm_proposals: [],
      crm_proposal_items: [],
      crm_lead_activities: [],
    };

    const leadUpdates: Array<Record<string, unknown>> = [];
    let seq = 1;

    const makeBuilder = (tableName: keyof typeof dbState) => {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      const orders: Array<{ col: string; asc: boolean }> = [];
      let lim: number | null = null;
      let pendingOp: "select" | "insert" | "update" | "delete" = "select";
      let payload: unknown = null;

      const exec = async (): Promise<{ data: unknown; error: null }> => {
        const rows = dbState[tableName];
        if (pendingOp === "insert") {
          const items = (Array.isArray(payload) ? payload : [payload]).map((item) => ({
            id:
              (item as Record<string, unknown>).id ??
              `00000000-0000-4000-8000-${String(seq++).padStart(12, "0")}`,
            created_at: new Date().toISOString(),
            ...item,
          }));
          rows.push(...items);
          return { data: Array.isArray(payload) ? items : items[0], error: null };
        }
        if (pendingOp === "update") {
          const patch = payload as Record<string, unknown>;
          if (tableName === "crm_leads") leadUpdates.push(patch);
          const matched: Array<Record<string, unknown>> = [];
          for (let i = 0; i < rows.length; i++) {
            const row = rows[i]!;
            if (filters.every((fn) => fn(row))) {
              rows[i] = { ...row, ...patch };
              matched.push(rows[i]!);
            }
          }
          return { data: matched, error: null };
        }
        if (pendingOp === "delete") {
          const kept = rows.filter((row) => !filters.every((fn) => fn(row)));
          dbState[tableName] = kept as never;
          return { data: null, error: null };
        }

        let res = rows.filter((row) => filters.every((fn) => fn(row)));
        for (const ord of [...orders].reverse()) {
          res = [...res].sort((a, b) => {
            const av = a[ord.col];
            const bv = b[ord.col];
            if (av === bv) return 0;
            if (av === null || av === undefined) return 1;
            if (bv === null || bv === undefined) return -1;
            if (typeof av === "boolean" && typeof bv === "boolean") {
              return ord.asc ? Number(av) - Number(bv) : Number(bv) - Number(av);
            }
            if (typeof av === "number" && typeof bv === "number") {
              return ord.asc ? av - bv : bv - av;
            }
            return ord.asc
              ? String(av).localeCompare(String(bv))
              : String(bv).localeCompare(String(av));
          });
        }
        if (lim !== null) res = res.slice(0, lim);
        return { data: res, error: null };
      };

      const builder: Record<string, unknown> = {
        select: () => builder,
        insert: (p: unknown) => {
          pendingOp = "insert";
          payload = p;
          return builder;
        },
        update: (p: unknown) => {
          pendingOp = "update";
          payload = p;
          return builder;
        },
        delete: () => {
          pendingOp = "delete";
          return builder;
        },
        eq: (col: string, val: unknown) => {
          filters.push((r) => r[col] === val);
          return builder;
        },
        is: (col: string, val: unknown) => {
          filters.push((r) => (val === null ? r[col] == null : r[col] === val));
          return builder;
        },
        in: (col: string, vals: unknown[]) => {
          filters.push((r) => vals.includes(r[col]));
          return builder;
        },
        order: (col: string, opts?: { ascending?: boolean }) => {
          orders.push({ col, asc: opts?.ascending !== false });
          return builder;
        },
        limit: (n: number) => {
          lim = n;
          return builder;
        },
        maybeSingle: async () => {
          const r = await exec();
          const arr = Array.isArray(r.data) ? r.data : [r.data];
          return { data: arr[0] ?? null, error: null };
        },
        single: async () => {
          const r = await exec();
          const arr = Array.isArray(r.data) ? r.data : [r.data];
          return { data: arr[0] ?? null, error: null };
        },
        then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) =>
          exec().then(resolve, reject),
      };
      return builder;
    };

    const fakeSupabase = {
      from: (table: string) => {
        if (table === "organizations") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { currency: "BRL", timezone: "America/Sao_Paulo", settings: {} },
                  error: null,
                }),
                single: async () => ({
                  data: { currency: "BRL", timezone: "America/Sao_Paulo", settings: {} },
                  error: null,
                }),
              }),
            }),
          };
        }
        return makeBuilder(table as keyof typeof dbState);
      },
      rpc: vi.fn(async () => ({ data: null, error: null })),
    };

    const res = await gerarOuAtualizarPropostaDoOrcamento(
      fakeSupabase as never,
      orgId,
      userId,
      orcId,
    );

    expect(res.createdContact).toBe(true);
    expect(res.createdLead).toBe(true);
    expect(dbState.contacts).toHaveLength(1);
    expect(dbState.contacts[0]!.name).toBe("João da Padaria");
    expect(dbState.contacts[0]!.phone_number).toBeNull();

    expect(dbState.crm_leads).toHaveLength(1);
    expect(dbState.crm_leads[0]!.stage_id).toBe(stageInicialId);
    expect(dbState.crm_leads[0]!.stage_id).not.toBe(stageAcompanharId);
    expect(dbState.crm_leads[0]!.value_cents).toBe(45000);
    for (const upd of leadUpdates) {
      expect(upd).not.toHaveProperty("stage_id");
    }

    expect(dbState.crm_proposals).toHaveLength(1);
    expect(dbState.crm_proposals[0]!.status).toBe("rascunho");
    expect(dbState.crm_proposals[0]!.total_cents).toBe(45000);
    expect(dbState.crm_proposals[0]!.contact_id).toBe(res.contactId);
    expect(dbState.crm_proposals[0]!.lead_id).toBe(res.leadId);

    expect(dbState.crm_proposal_items).toHaveLength(1);
    const propItem = dbState.crm_proposal_items[0]!;
    expect(propItem.preco_unitario_cents).toBe(45);
    expect(Number.isInteger(propItem.preco_unitario_cents)).toBe(true);
    expect(propItem.desconto_cents).toBe(0);

    expect(dbState.mg_orcamentos[0]!.proposal_id).toBe(res.proposalId);
    expect(dbState.mg_orcamentos[0]!.contact_id).toBe(res.contactId);
    expect(dbState.mg_orcamentos[0]!.lead_id).toBe(res.leadId);

    // 2ª chamada: atualiza proposta em rascunho existente e sincroniza valor do lead sem mover stage_id
    dbState.mg_orcamentos[0]!.valor_total = 790.0;
    dbState.mg_orcamento_itens[0]!.valor_total = 790.0;
    const resUpdate = await gerarOuAtualizarPropostaDoOrcamento(
      fakeSupabase as never,
      orgId,
      userId,
      orcId,
    );

    expect(resUpdate.updatedProposal).toBe(true);
    expect(resUpdate.proposalId).toBe(res.proposalId);
    expect(resUpdate.createdContact).toBe(false);
    expect(resUpdate.createdLead).toBe(false);
    expect(dbState.crm_proposals).toHaveLength(1);
    expect(dbState.crm_proposals[0]!.total_cents).toBe(79000);
    expect(dbState.crm_proposals[0]!.revision).toBe(2);
    expect(dbState.crm_leads).toHaveLength(1);
    expect(dbState.crm_leads[0]!.value_cents).toBe(79000);
    expect(dbState.crm_leads[0]!.stage_id).toBe(stageInicialId);
    for (const upd of leadUpdates) {
      expect(upd).not.toHaveProperty("stage_id");
    }
  });
});

describe("Catálogo Técnico — produtoPatchSchema e diff de edição", () => {
  it("aceita config_tecnica_grafica e mantém compatibilidade com patch simples", () => {
    const simplePatch = produtoPatchSchema.safeParse({ preco_cents: 29990 });
    expect(simplePatch.success).toBe(true);

    const techPatch = produtoPatchSchema.safeParse({
      config_tecnica_grafica: {
        margem_padrao_pct: 42,
        largura_padrao_cm: 21,
        altura_padrao_cm: 29.7,
        sangria_padrao_mm: 3,
        trava_fibra: false,
        substrato_padrao_codigo: "SUB-PAP-COUCHE170-6696",
        maquina_padrao_codigo: "MAQ-DIG-VERSANT180",
        acabamentos_padrao_codigos: ["ACB-LAM-FOSCA"],
      },
    });
    expect(techPatch.success).toBe(true);
    if (techPatch.success) {
      expect(techPatch.data.config_tecnica_grafica?.margem_padrao_pct).toBe(42);
      expect(techPatch.data.config_tecnica_grafica?.largura_padrao_cm).toBe(21);
    }

    const nullTech = produtoPatchSchema.safeParse({ config_tecnica_grafica: null });
    expect(nullTech.success).toBe(true);
  });

  it("rascunhoDaEdicao e corpoDaEdicao não emitem config_tecnica_grafica quando intocado", () => {
    const baseProduto: Produto = {
      id: "11111111-1111-4111-8111-111111111111",
      codigo: "FOLD-A4",
      nome: "Folder A4",
      descricao: null,
      marca: null,
      categoria: null,
      preco_cents: 15000,
      moeda: "BRL",
      custo_cents: null,
      controla_estoque: false,
      quantidade: 0,
      ativo: true,
      origem: "manual",
      imagem_url: null,
      fotos: [],
      config_tecnica_grafica: null,
      updated_at: "2026-11-29T00:00:00.000Z",
    };

    const identity = (s: string) => s;
    const draft = rascunhoDaEdicao(baseProduto);
    expect(corpoDaEdicao(draft, baseProduto, identity)).toEqual({ corpo: {} });

    const priceOnly = corpoDaEdicao({ ...draft, preco: "199,00" }, baseProduto, identity);
    expect(priceOnly).toEqual({ corpo: { preco_cents: 19900 } });

    const withTech = corpoDaEdicao(
      {
        ...draft,
        largura_padrao_cm: "21",
        altura_padrao_cm: "29,7",
        sangria_padrao_mm: "3",
        margem_padrao_pct: "40",
        trava_fibra: true,
        acabamentos_padrao_codigos: ["ACB-1"],
      },
      baseProduto,
      identity,
    );
    expect(withTech.erro).toBeUndefined();
    expect(withTech.corpo.config_tecnica_grafica).toMatchObject({
      largura_padrao_cm: 21,
      altura_padrao_cm: 29.7,
      sangria_padrao_mm: 3,
      margem_padrao_pct: 40,
      trava_fibra: true,
      acabamentos_padrao_codigos: ["ACB-1"],
    });

    const badMargin = corpoDaEdicao(
      { ...draft, margem_padrao_pct: "80", impostos_padrao_pct: "20" },
      baseProduto,
      identity,
    );
    expect(badMargin.erro).toBeTruthy();
  });
});

describe("Review Fix #4, #6, #7 — arredondamento de centavos, erros Supabase e dedupe CPF", () => {
  function makeTestSupabase(opts?: {
    existingContacts?: Array<Record<string, unknown>>;
    contactIdOnOrc?: string | null;
    valorTotal?: number;
    proposalId?: string | null;
    failTableOp?: { table: string; op: "update" | "delete" };
  }) {
    const orgId = "22222222-2222-4222-8222-222222222222";
    const orcId = "33333333-3333-4333-8333-333333333333";
    const pipelineId = "44444444-4444-4444-8444-444444444444";
    const stageId = "55555555-5555-4555-8555-555555555555";
    const valorTotal = opts?.valorTotal ?? 450.5;
    let seq = 1;

    const dbState = {
      mg_orcamentos: [
        {
          id: orcId,
          organization_id: orgId,
          numero_sequencial: 1002,
          revisao: 1,
          codigo_exibicao: "001002.01",
          contact_id: opts?.contactIdOnOrc ?? null,
          lead_id: opts?.proposalId ? "66666666-6666-4666-8666-666666666666" : null,
          conversation_id: null,
          proposal_id: opts?.proposalId ?? null,
          cliente_nome: "Maria Silva",
          cliente_telefone: "",
          cliente_documento: "123.456.789-01",
          cliente_email: null,
          cliente_snapshot_json: { nomeRazao: "Maria Silva", cpfCnpj: "123.456.789-01" },
          validade_dias: 15,
          condicao_pagamento_texto: "PIX — À Vista",
          observacoes_comerciais: "",
          valor_total: valorTotal,
          payload_json: {},
        },
      ] as Array<Record<string, unknown>>,
      mg_orcamento_itens: [
        {
          id: "77777777-7777-4777-8777-777777777777",
          organization_id: orgId,
          orcamento_id: orcId,
          ordem: 1,
          titulo_servico: "Cartão de Visita Couché 300g",
          quantidade: 1000,
          unidade_comercial: "Un",
          prazo_dias_uteis: 3,
          valor_total: valorTotal,
          dados_json: { planos: [{ nome: "Frente", larguraCm: 9, alturaCm: 5, cores: "4x4" }] },
        },
      ] as Array<Record<string, unknown>>,
      contacts: [...(opts?.existingContacts ?? [])] as Array<Record<string, unknown>>,
      crm_pipelines: [
        {
          id: pipelineId,
          organization_id: orgId,
          is_default: true,
          is_archived: false,
          position: 1,
        },
      ] as Array<Record<string, unknown>>,
      crm_stages: [
        {
          id: stageId,
          organization_id: orgId,
          pipeline_id: pipelineId,
          name: "Novo Atendimento",
          position: 1,
          is_won: false,
          is_lost: false,
          is_archived: false,
        },
      ] as Array<Record<string, unknown>>,
      crm_leads: (opts?.proposalId
        ? [
            {
              id: "66666666-6666-4666-8666-666666666666",
              organization_id: orgId,
              stage_id: stageId,
              contact_id: opts?.existingContacts?.[0]?.id ?? null,
              value_cents: 10000,
            },
          ]
        : []) as Array<Record<string, unknown>>,
      crm_proposals: (opts?.proposalId
        ? [
            {
              id: opts.proposalId,
              organization_id: orgId,
              lead_id: "66666666-6666-4666-8666-666666666666",
              status: "rascunho",
              revision: 1,
            },
          ]
        : []) as Array<Record<string, unknown>>,
      crm_proposal_items: [] as Array<Record<string, unknown>>,
      crm_lead_activities: [] as Array<Record<string, unknown>>,
    };

    const makeBuilder = (tableName: keyof typeof dbState) => {
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      let pendingOp: "select" | "insert" | "update" | "delete" = "select";
      let payload: unknown = null;
      let lim: number | null = null;

      const exec = async () => {
        if (
          opts?.failTableOp &&
          opts.failTableOp.table === tableName &&
          opts.failTableOp.op === pendingOp
        ) {
          return { data: null, error: { message: `simulated ${pendingOp} failure on ${tableName}` } };
        }
        const rows = dbState[tableName];
        if (pendingOp === "insert") {
          const items = (Array.isArray(payload) ? payload : [payload]).map((it) => ({
            id: `00000000-0000-4000-9000-${String(seq++).padStart(12, "0")}`,
            ...(it as Record<string, unknown>),
          }));
          rows.push(...items);
          return { data: Array.isArray(payload) ? items : items[0], error: null };
        }
        if (pendingOp === "update") {
          const matched: Array<Record<string, unknown>> = [];
          for (let i = 0; i < rows.length; i++) {
            if (filters.every((fn) => fn(rows[i]!))) {
              rows[i] = { ...rows[i]!, ...(payload as Record<string, unknown>) };
              matched.push(rows[i]!);
            }
          }
          return { data: matched, error: null };
        }
        if (pendingOp === "delete") {
          dbState[tableName] = rows.filter((row) => !filters.every((fn) => fn(row)));
          return { data: null, error: null };
        }
        let res = rows.filter((row) => filters.every((fn) => fn(row)));
        if (lim !== null) res = res.slice(0, lim);
        return { data: res, error: null };
      };

      const builder: Record<string, unknown> = {
        select: () => builder,
        insert: (p: unknown) => {
          pendingOp = "insert";
          payload = p;
          return builder;
        },
        update: (p: unknown) => {
          pendingOp = "update";
          payload = p;
          return builder;
        },
        delete: () => {
          pendingOp = "delete";
          return builder;
        },
        eq: (col: string, val: unknown) => {
          filters.push((r) => r[col] === val);
          return builder;
        },
        is: (col: string, val: unknown) => {
          filters.push((r) => (val === null ? r[col] == null : r[col] === val));
          return builder;
        },
        order: () => builder,
        limit: (n: number) => {
          lim = n;
          return builder;
        },
        maybeSingle: async () => {
          const r = await exec();
          if (r.error) return r;
          const arr = Array.isArray(r.data) ? r.data : [r.data];
          return { data: arr[0] ?? null, error: null };
        },
        single: async () => {
          const r = await exec();
          if (r.error) return r;
          const arr = Array.isArray(r.data) ? r.data : [r.data];
          return { data: arr[0] ?? null, error: null };
        },
        then: (resolve: (v: unknown) => void, reject?: (e: unknown) => void) =>
          exec().then(resolve, reject),
      };
      return builder;
    };

    const supabase = {
      from: (table: string) => {
        if (table === "organizations") {
          return {
            select: () => ({
              eq: () => ({
                maybeSingle: async () => ({
                  data: { currency: "BRL", timezone: "America/Sao_Paulo", settings: {} },
                  error: null,
                }),
              }),
            }),
          };
        }
        return makeBuilder(table as keyof typeof dbState);
      },
      rpc: vi.fn(async () => ({ data: new Uint8Array([1, 2, 3]), error: null })),
    };

    return { orgId, orcId, dbState, supabase };
  }

  it("não perde centavos quando total do item não é divisível pela quantidade (1000 un a R$ 450,50 -> 45050)", async () => {
    const { orgId, orcId, dbState, supabase } = makeTestSupabase({ valorTotal: 450.5 });
    const res = await gerarOuAtualizarPropostaDoOrcamento(
      supabase as never,
      orgId,
      "11111111-1111-4111-8111-111111111111",
      orcId,
    );

    expect(res.totalCents).toBe(45050);
    expect(dbState.crm_proposal_items).toHaveLength(1);
    const item = dbState.crm_proposal_items[0]!;
    expect(item.quantidade).toBe(1);
    expect(item.preco_unitario_cents).toBe(45050);
    expect(String(item.descricao)).toContain("1.000 un — Cartão de Visita Couché 300g");
    expect(calcularTotal(dbState.crm_proposal_items as unknown as ProposalItemInput[])).toBe(45050);
  });

  it("falha explicitamente com RepoError quando crm_proposal_items.delete ou mg_orcamentos.update falha", async () => {
    const propId = "88888888-8888-4888-8888-888888888888";
    const failDelete = makeTestSupabase({
      proposalId: propId,
      failTableOp: { table: "crm_proposal_items", op: "delete" },
    });
    await expect(
      gerarOuAtualizarPropostaDoOrcamento(
        failDelete.supabase as never,
        failDelete.orgId,
        "11111111-1111-4111-8111-111111111111",
        failDelete.orcId,
      ),
    ).rejects.toThrow(/Falha ao limpar itens anteriores da proposta/);

    const existingContactId = "99999999-9999-4999-8999-999999999999";
    const failOrcUpdate = makeTestSupabase({
      existingContacts: [
        {
          id: existingContactId,
          organization_id: "22222222-2222-4222-8222-222222222222",
          is_personal: false,
          is_merged_into: null,
        },
      ],
      contactIdOnOrc: existingContactId,
      failTableOp: { table: "mg_orcamentos", op: "update" },
    });
    await expect(
      gerarOuAtualizarPropostaDoOrcamento(
        failOrcUpdate.supabase as never,
        failOrcUpdate.orgId,
        "11111111-1111-4111-8111-111111111111",
        failOrcUpdate.orcId,
      ),
    ).rejects.toThrow(/Falha ao vincular proposta ao orçamento/);

    const failSyncContact = makeTestSupabase({
      existingContacts: [
        {
          id: existingContactId,
          organization_id: "22222222-2222-4222-8222-222222222222",
          cpf_hash: hashCpf("12345678901"),
          is_merged_into: null,
        },
      ],
      failTableOp: { table: "mg_orcamentos", op: "update" },
    });
    await expect(
      ensureContactFromSnapshot(
        failSyncContact.supabase as never,
        failSyncContact.orgId,
        "11111111-1111-4111-8111-111111111111",
        failSyncContact.dbState.mg_orcamentos[0]!,
      ),
    ).rejects.toThrow(/vincular contato ao orçamento/);
  });

  it("ensureContactFromSnapshot deduplica por cpf_hash quando telefone e email estão vazios", async () => {
    const existingId = "99999999-9999-4999-8999-999999999999";
    const { orgId, dbState, supabase } = makeTestSupabase({
      existingContacts: [
        {
          id: existingId,
          organization_id: "22222222-2222-4222-8222-222222222222",
          cpf_hash: hashCpf("12345678901"),
          is_merged_into: null,
        },
      ],
    });

    const res = await ensureContactFromSnapshot(
      supabase as never,
      orgId,
      "11111111-1111-4111-8111-111111111111",
      dbState.mg_orcamentos[0]!,
    );

    expect(res).toEqual({ contactId: existingId, created: false });
    expect(dbState.contacts).toHaveLength(1);
    expect(dbState.mg_orcamentos[0]!.contact_id).toBe(existingId);
  });
});
