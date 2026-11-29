import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  requireRole: vi.fn(),
  requireSupportWrite: vi.fn(),
  createClient: vi.fn(),
  createAdminClient: vi.fn(),
  audit: vi.fn(),
  sePropostasDesligadas: vi.fn(),
  gerarProposta: vi.fn(),
  enviarWhatsApp: vi.fn(),
}));

vi.mock("@/lib/auth/require-role", () => ({
  requireRole: hoisted.requireRole,
}));
vi.mock("@/lib/impersonate/support", () => ({
  requireSupportWrite: hoisted.requireSupportWrite,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: hoisted.createClient,
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: hoisted.createAdminClient,
}));
vi.mock("@/lib/audit", () => ({
  audit: hoisted.audit,
}));
vi.mock("@/lib/propostas/porta", () => ({
  sePropostasDesligadas: hoisted.sePropostasDesligadas,
}));
vi.mock("@/lib/metrikgraf/orcamentos/propostaBridge", () => ({
  gerarOuAtualizarPropostaDoOrcamento: hoisted.gerarProposta,
}));
vi.mock("@/lib/metrikgraf/integracao/whatsappOrcamento", () => ({
  enviarOrcamentoWhatsAppEAvancar: hoisted.enviarWhatsApp,
}));

import { GET as getCadastrosRoute } from "@/app/api/v1/mg/cadastros/route";
import { POST as postOrcamentoRoute } from "@/app/api/v1/mg/orcamentos/route";
import { PATCH as patchOrcamentoRoute } from "@/app/api/v1/mg/orcamentos/[id]/route";
import { POST as postGerarPropostaRoute } from "@/app/api/v1/mg/orcamentos/[id]/gerar-proposta/route";
import { POST as postEnviarWhatsAppRoute } from "@/app/api/v1/mg/orcamentos/[id]/enviar-whatsapp/route";
import { GET as getRelatoriosRoute } from "@/app/api/v1/mg/relatorios/route";
import {
  hydrateHiddenPricingForRestrictedRole,
  mapCatalogProductRowToTemplate,
} from "@/lib/metrikgraf/orcamentos/repo";
import { sanitizarOrcamentoPorPapel } from "@/lib/metrikgraf/orcamentos/visibilidade";
import { OrcamentoCreateInputSchema } from "@/lib/metrikgraf/validators/orcamentos";

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";
const ORC_ID = "33333333-3333-4333-8333-333333333333";
const CONTACT_ID = "44444444-4444-4444-8444-444444444444";
const LEAD_ID = "55555555-5555-4555-8555-555555555555";
const CONV_ID = "66666666-6666-4666-8666-666666666666";
const PROP_ID = "77777777-7777-4777-8777-777777777777";
const MAQ_ID = "88888888-8888-4888-8888-888888888888";
const SUB_ID = "99999999-9999-4999-8999-999999999999";
const ACAB_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RKW_CC_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

type Row = Record<string, unknown>;

function createInMemorySupabase(initialTables: Record<string, Row[]>) {
  const tables: Record<string, Row[]> = Object.fromEntries(
    Object.entries(initialTables).map(([k, v]) => [k, v.map((r) => ({ ...r }))]),
  );
  let seq = 1;

  return {
    tables,
    from(table: string) {
      if (!tables[table]) tables[table] = [];
      let op: "select" | "insert" | "update" | "delete" = "select";
      let insertData: Row[] = [];
      let updatePatch: Row | null = null;
      const filters: Array<(r: Row) => boolean> = [];
      let limitVal: number | null = null;
      const orderSpecs: Array<{ col: string; ascending: boolean }> = [];

      const applyFiltersAndSort = (source: Row[]) => {
        let rows = source.filter((r) => filters.every((fn) => fn(r)));
        if (orderSpecs.length > 0) {
          rows = [...rows].sort((a, b) => {
            for (const spec of orderSpecs) {
              const av = a[spec.col];
              const bv = b[spec.col];
              if (av === bv) continue;
              const cmp = String(av ?? "") < String(bv ?? "") ? -1 : 1;
              return spec.ascending ? cmp : -cmp;
            }
            return 0;
          });
        }
        if (limitVal !== null) {
          rows = rows.slice(0, limitVal);
        }
        return rows;
      };

      const execute = (): { data: Row[]; error: null } => {
        const list = tables[table]!;
        if (op === "insert") {
          const inserted = insertData.map((item) => {
            const id =
              typeof item.id === "string" && item.id
                ? item.id
                : `00000000-0000-4000-8000-${String(seq++).padStart(12, "0")}`;
            const row: Row = {
              created_at: "2026-11-29T12:00:00.000Z",
              updated_at: "2026-11-29T12:00:00.000Z",
              ...item,
              id,
            };
            list.push(row);
            return row;
          });
          return { data: inserted, error: null };
        }
        if (op === "update" && updatePatch) {
          const matched: Row[] = [];
          for (let i = 0; i < list.length; i++) {
            const row = list[i]!;
            if (filters.every((fn) => fn(row))) {
              const next = { ...row, ...updatePatch };
              list[i] = next;
              matched.push(next);
            }
          }
          return { data: matched, error: null };
        }
        if (op === "delete") {
          const kept: Row[] = [];
          const removed: Row[] = [];
          for (const row of list) {
            if (filters.every((fn) => fn(row))) removed.push(row);
            else kept.push(row);
          }
          tables[table] = kept;
          return { data: removed, error: null };
        }
        return { data: applyFiltersAndSort(list), error: null };
      };

      const builder: Record<string, unknown> = {
        select() {
          return builder;
        },
        insert(payload: Row | Row[]) {
          op = "insert";
          insertData = Array.isArray(payload) ? payload : [payload];
          return builder;
        },
        update(patch: Row) {
          op = "update";
          updatePatch = patch;
          return builder;
        },
        delete() {
          op = "delete";
          return builder;
        },
        eq(col: string, val: unknown) {
          filters.push((r) => r[col] === val);
          return builder;
        },
        in(col: string, vals: unknown[]) {
          filters.push((r) => vals.includes(r[col]));
          return builder;
        },
        order(col: string, opts?: { ascending?: boolean }) {
          orderSpecs.push({ col, ascending: opts?.ascending ?? true });
          return builder;
        },
        limit(n: number) {
          limitVal = n;
          return builder;
        },
        maybeSingle() {
          const res = execute();
          return Promise.resolve({ data: res.data[0] ?? null, error: null });
        },
        single() {
          const res = execute();
          return Promise.resolve({ data: res.data[0] ?? null, error: null });
        },
        then(resolve: (res: { data: Row[]; error: null }) => unknown) {
          return Promise.resolve(resolve(execute()));
        },
      };
      return builder;
    },
  };
}

function makeAuth(role: "agent" | "manager" | "admin", overrides?: { isPlatformAdmin?: boolean; support?: unknown }) {
  return {
    ok: true as const,
    org: { orgId: ORG_ID, role },
    user: {
      id: USER_ID,
      idioma: "pt-BR",
      is_platform_admin: overrides?.isPlatformAdmin ?? false,
      support: overrides?.support ?? null,
    },
  };
}

function makeBaseQuoteBody(overrides?: Record<string, unknown>) {
  return {
    cliente: {
      nomeRazao: "Gráfica Teste Ltda",
    },
    itens: [
      {
        id: "itm-1",
        tituloServico: "Folder Institucional A4",
        quantidade: 500,
        unidadeComercial: "Un",
        prazoDiasUteis: 4,
        planos: [
          {
            id: "pln-1",
            nome: "Miolo",
            larguraCm: 21,
            alturaCm: 29.7,
            maquinaCodigo: "MAQ-DIG-1",
            substratoCodigo: "SUB-COU-170",
          },
        ],
      },
    ],
    ...overrides,
  };
}

describe("Final Review Fix Wave — Regra 4a, PATCH link IDs, finishes, proposals gate, reports, PS1", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hoisted.requireSupportWrite.mockResolvedValue(null);
    hoisted.audit.mockResolvedValue(undefined);
    hoisted.sePropostasDesligadas.mockResolvedValue(null);
  });

  it("1. GET /api/v1/mg/cadastros como agent remove TODOS os custos RKW/unitário/depreciação/variações e esvazia centrosCustoRkw; manager recebe tudo", async () => {
    const mockDb = createInMemorySupabase({
      mg_maquinas: [
        {
          id: MAQ_ID,
          organization_id: ORG_ID,
          preset_origem_codigo: "MAQ-DIG-1",
          rkw_centro_custo_id: RKW_CC_ID,
          nome: "Versant 180",
          fabricante: "Xerox",
          modelo: "180",
          categoria: "digital_folha",
          tipo_alimentacao: "folha_plana",
          formato_max_w_mm: 330,
          formato_max_h_mm: 488,
          formato_min_w_mm: 100,
          formato_min_h_mm: 148,
          pinca_mm: 3.5,
          contrapinca_mm: 3.5,
          margem_lateral_mm: 3.5,
          kerf_mm: 0,
          cores_suportadas_json: ["4x4"],
          modos_impressao_json: ["duplex_auto"],
          tempo_acerto_min: 5,
          perda_acerto_fixa: 3,
          perda_variavel_pct: 1,
          velocidade_nominal: 2200,
          unidade_velocidade: "fls/h",
          fator_eficiencia: 0.85,
          consumo_kwh: 2.4,
          valor_equipamento: 180000,
          valor_residual: 20000,
          vida_util_meses: 60,
          horas_mes_referencia: 160,
          depreciacao_hora: 16.67,
          custo_hora_rkw_manual: 110,
          custo_hora_rkw_efetivo: 110,
          custo_insumo_json: { tipo: "clique_digital", cor_media: 0.28 },
          parametros_especificos_json: { duplex_auto: true },
          ativo: true,
        },
      ],
      mg_substratos: [
        {
          id: SUB_ID,
          organization_id: ORG_ID,
          preset_origem_codigo: "SUB-COU-170",
          nome: "Couché Fosco 170g",
          categoria: "papeis",
          origem: "Nacional",
          formato_tipo: "folha",
          largura_mm: 660,
          altura_mm: 960,
          gramatura_g: 170,
          espessura_mm: 0.16,
          peso_kg: 0,
          sentido_fibra: "longa",
          unidade_compra: "folha",
          unidade_consumo: "folha",
          fator_conversao: 1,
          custo_unitario: 1.85,
          perda_tecnica_pct: 2,
          estoque_atual: 500,
          estoque_minimo: 50,
          aceita_retalho_util: true,
          retalho_min_w_mm: 150,
          retalho_min_h_mm: 210,
          regras_calculo_json: {
            perfil_nome: "Papel Couché",
            variacoes_extras: [
              {
                id: "var-1",
                especificacao: "170g",
                larguraMm: 640,
                alturaMm: 880,
                custoUnitario: 1.65,
              },
            ],
          },
          ativo: true,
        },
      ],
      mg_acabamentos: [
        {
          id: ACAB_ID,
          organization_id: ORG_ID,
          preset_origem_codigo: "ACAB-LAM-FOSCA",
          nome: "Laminação BOPP Fosca",
          categoria: "laminacao",
          tipo_aplicacao: "grafico",
          escala_tiragem: "ambas",
          unidade_calculo: "m2",
          custo_insumo_unitario: 1.2,
          tempo_setup_min: 10,
          velocidade_hora: 500,
          custo_hora_rkw: 45,
          quebra_variavel_pct: 2,
          parametros_json: {},
          ativo: true,
        },
      ],
      mg_formulas: [
        {
          id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
          organization_id: ORG_ID,
          codigo: "FRM-1",
          nome: "Fórmula Área",
          escopo: "acabamento",
          expressao: "AREA_M2 * QTD",
          variaveis_aceitas_json: ["AREA_M2", "QTD"],
          versao: 1,
          descricao: "Teste",
          ativo: true,
        },
      ],
      mg_rkw_centros_custo: [
        {
          id: RKW_CC_ID,
          organization_id: ORG_ID,
          codigo: "CC-DIG",
          nome: "Impressão Digital",
          custo_hora_rkw_calculado: 112.5,
          tipo_centro: "produtivo",
          ativo: true,
        },
      ],
      mg_catalogo_presets: [
        {
          codigo: "PRESET-MAQ-1",
          entidade: "maquina",
          categoria: "digital_folha",
          nome: "Preset Digital",
          payload_json: {
            codigo: "PRESET-MAQ-1",
            nome: "Preset Digital",
            categoria: "digital_folha",
            formato_max_mm: [330, 488],
            velocidade_nominal: 2000,
            depreciacao_hora_est: 15,
            custo_hora_rkw_est: 90,
            custo_insumo_est: { cor_media: 0.25 },
          },
        },
      ],
    });
    hoisted.createClient.mockResolvedValue(mockDb);

    // Agent
    hoisted.requireRole.mockResolvedValueOnce(makeAuth("agent"));
    const agentRes = await getCadastrosRoute(new NextRequest("http://localhost/api/v1/mg/cadastros"));
    expect(agentRes.status).toBe(200);
    const agentJson = (await agentRes.json()) as { data: Record<string, unknown> };
    const agentData = agentJson.data as {
      maquinas: Array<Record<string, unknown>>;
      substratos: Array<Record<string, unknown>>;
      acabamentos: Array<Record<string, unknown>>;
      formulas: Array<Record<string, unknown>>;
      centrosCustoRkw: Array<Record<string, unknown>>;
      presets: Array<{ codigo: string; nome: string; payload: Record<string, unknown>; raw: Record<string, unknown> }>;
    };

    expect(agentData.centrosCustoRkw).toEqual([]);

    const agentMaq = agentData.maquinas[0]!;
    expect(agentMaq).toMatchObject({
      id: MAQ_ID,
      nome: "Versant 180",
      preset_origem_codigo: "MAQ-DIG-1",
      categoria: "digital_folha",
      ativo: true,
      formato_max_w_mm: 330,
      margem_lateral_mm: 3.5,
    });
    expect(agentMaq).not.toHaveProperty("custo_hora_rkw_manual");
    expect(agentMaq).not.toHaveProperty("custo_hora_rkw_efetivo");
    expect(agentMaq).not.toHaveProperty("depreciacao_hora");
    expect(agentMaq).not.toHaveProperty("valor_equipamento");
    expect(agentMaq).not.toHaveProperty("valor_residual");
    expect(agentMaq).not.toHaveProperty("custo_insumo_json");
    expect(agentMaq).not.toHaveProperty("rkw_centro_custo_id");

    const agentSub = agentData.substratos[0]!;
    expect(agentSub).toMatchObject({
      id: SUB_ID,
      nome: "Couché Fosco 170g",
      preset_origem_codigo: "SUB-COU-170",
      categoria: "papeis",
      ativo: true,
      largura_mm: 660,
      altura_mm: 960,
    });
    expect(agentSub).not.toHaveProperty("custo_unitario");
    const subVariacoes = (agentSub.regras_calculo_json as { variacoes_extras: Array<Record<string, unknown>> })
      .variacoes_extras;
    expect(subVariacoes[0]).toMatchObject({ id: "var-1", especificacao: "170g", larguraMm: 640 });
    expect(subVariacoes[0]).not.toHaveProperty("custoUnitario");

    const agentAcab = agentData.acabamentos[0]!;
    expect(agentAcab).toMatchObject({
      id: ACAB_ID,
      nome: "Laminação BOPP Fosca",
      preset_origem_codigo: "ACAB-LAM-FOSCA",
      categoria: "laminacao",
      ativo: true,
    });
    expect(agentAcab).not.toHaveProperty("custo_insumo_unitario");
    expect(agentAcab).not.toHaveProperty("custo_hora_rkw");

    expect(agentData.formulas[0]).toMatchObject({ codigo: "FRM-1", nome: "Fórmula Área" });

    const agentPreset = agentData.presets[0]!;
    expect(agentPreset.codigo).toBe("PRESET-MAQ-1");
    expect(agentPreset.payload).not.toHaveProperty("custo_hora_rkw_efetivo");
    expect(agentPreset.payload).not.toHaveProperty("depreciacao_hora");
    expect(agentPreset.payload).not.toHaveProperty("valor_equipamento");
    expect(agentPreset.payload).not.toHaveProperty("custo_insumo_json");
    expect(agentPreset.raw).not.toHaveProperty("custo_hora_rkw_est");
    expect(agentPreset.raw).not.toHaveProperty("depreciacao_hora_est");
    expect(agentPreset.raw).not.toHaveProperty("custo_insumo_est");

    // Manager
    hoisted.requireRole.mockResolvedValueOnce(makeAuth("manager"));
    const mgrRes = await getCadastrosRoute(new NextRequest("http://localhost/api/v1/mg/cadastros"));
    expect(mgrRes.status).toBe(200);
    const mgrJson = (await mgrRes.json()) as { data: typeof agentData };
    expect(mgrJson.data.centrosCustoRkw).toHaveLength(1);
    expect(mgrJson.data.centrosCustoRkw[0]!.custo_hora_rkw_calculado).toBe(112.5);
    expect(mgrJson.data.maquinas[0]!.custo_hora_rkw_efetivo).toBe(110);
    expect(mgrJson.data.maquinas[0]!.depreciacao_hora).toBe(16.67);
    expect(mgrJson.data.substratos[0]!.custo_unitario).toBe(1.85);
    expect(
      (mgrJson.data.substratos[0]!.regras_calculo_json as { variacoes_extras: Array<Record<string, unknown>> })
        .variacoes_extras[0]!.custoUnitario,
    ).toBe(1.65);
    expect(mgrJson.data.acabamentos[0]!.custo_insumo_unitario).toBe(1.2);
    expect(mgrJson.data.acabamentos[0]!.custo_hora_rkw).toBe(45);
  });

  it("2. PATCH /api/v1/mg/orcamentos/[id] preserva lead_id, conversation_id, proposal_id, contact_id quando omitidos e desvincula quando null explícito", async () => {
    const mockDb = createInMemorySupabase({
      mg_orcamentos: [
        {
          id: ORC_ID,
          organization_id: ORG_ID,
          numero_sequencial: 1001,
          revisao: 1,
          codigo_exibicao: "001001.01",
          contact_id: CONTACT_ID,
          lead_id: LEAD_ID,
          conversation_id: CONV_ID,
          proposal_id: PROP_ID,
          cliente_nome: "Gráfica Teste Ltda",
          status: "rascunho",
          validade_dias: 30,
          forma_pagamento: "Pix",
          parcelas_credito: 1,
          condicao_pagamento_texto: "PIX — À Vista",
          payload_json: { itens: [] },
          ativo: true,
        },
      ],
      contacts: [{ id: CONTACT_ID, organization_id: ORG_ID, is_personal: false }],
      crm_leads: [{ id: LEAD_ID, organization_id: ORG_ID }],
      conversations: [{ id: CONV_ID, organization_id: ORG_ID }],
      crm_proposals: [{ id: PROP_ID, organization_id: ORG_ID }],
      mg_maquinas: [],
      mg_substratos: [],
      mg_acabamentos: [],
      mg_config_financeira: [],
      mg_orcamento_itens: [],
      mg_orcamento_planos: [],
      mg_orcamento_overrides: [],
    });
    hoisted.createClient.mockResolvedValue(mockDb);
    hoisted.requireRole.mockResolvedValue(makeAuth("manager"));

    // PATCH omitting all 4 CRM link IDs -> must preserve all 4
    const patchPreserveReq = new NextRequest(`http://localhost/api/v1/mg/orcamentos/${ORC_ID}`, {
      method: "PATCH",
      body: JSON.stringify(makeBaseQuoteBody()),
      headers: { "Content-Type": "application/json" },
    });
    const resPreserve = await patchOrcamentoRoute(patchPreserveReq, {
      params: Promise.resolve({ id: ORC_ID }),
    });
    expect(resPreserve.status).toBe(200);

    const rowAfterPreserve = mockDb.tables.mg_orcamentos![0]!;
    expect(rowAfterPreserve.contact_id).toBe(CONTACT_ID);
    expect(rowAfterPreserve.lead_id).toBe(LEAD_ID);
    expect(rowAfterPreserve.conversation_id).toBe(CONV_ID);
    expect(rowAfterPreserve.proposal_id).toBe(PROP_ID);

    // PATCH passing explicit contactId: null -> unlinks contact_id only, preserving other 3
    const patchUnlinkReq = new NextRequest(`http://localhost/api/v1/mg/orcamentos/${ORC_ID}`, {
      method: "PATCH",
      body: JSON.stringify(makeBaseQuoteBody({ contactId: null })),
      headers: { "Content-Type": "application/json" },
    });
    const resUnlink = await patchOrcamentoRoute(patchUnlinkReq, {
      params: Promise.resolve({ id: ORC_ID }),
    });
    expect(resUnlink.status).toBe(200);

    const rowAfterUnlink = mockDb.tables.mg_orcamentos![0]!;
    expect(rowAfterUnlink.contact_id).toBeNull();
    expect(rowAfterUnlink.lead_id).toBe(LEAD_ID);
    expect(rowAfterUnlink.conversation_id).toBe(CONV_ID);
    expect(rowAfterUnlink.proposal_id).toBe(PROP_ID);

    // POST (creation) omitting link IDs -> defaults to null
    const postCreateReq = new NextRequest("http://localhost/api/v1/mg/orcamentos", {
      method: "POST",
      body: JSON.stringify(makeBaseQuoteBody()),
      headers: { "Content-Type": "application/json" },
    });
    const resCreate = await postOrcamentoRoute(postCreateReq);
    expect(resCreate.status).toBe(201);
    const createdRow = mockDb.tables.mg_orcamentos![1]!;
    expect(createdRow.contact_id).toBeNull();
    expect(createdRow.lead_id).toBeNull();
    expect(createdRow.conversation_id).toBeNull();
    expect(createdRow.proposal_id).toBeNull();
  });

  it("3. mapCatalogProductRowToTemplate mantém acabamentos [] quando acabamentos_padrao_codigos é [] mesmo com acabamentos_comuns_json legado", () => {
    const emptyExplicit = mapCatalogProductRowToTemplate(
      {
        id: "prod-1",
        nome: "Cartão de Visita",
        ativo: true,
        config_tecnica_grafica: {
          acabamentos_padrao_codigos: [],
          acabamentos_comuns_json: [
            { tipo: "cadastrado", acabamento_codigo: "ACAB-LAM", nome: "Laminação Fosca" },
          ],
        },
      },
      { machines: [], substrates: [], finishes: [] },
    );
    expect(emptyExplicit.acabamentos_comuns_json).toEqual([]);

    const legacyFallback = mapCatalogProductRowToTemplate(
      {
        id: "prod-2",
        nome: "Folder Legado",
        ativo: true,
        config_tecnica_grafica: {
          acabamentos_comuns_json: [
            { tipo: "cadastrado", acabamento_codigo: "ACAB-DOBRA", nome: "Dobra Paralela" },
          ],
        },
      },
      { machines: [], substrates: [], finishes: [] },
    );
    expect(legacyFallback.acabamentos_comuns_json).toHaveLength(1);
    expect(legacyFallback.acabamentos_comuns_json[0]!.nome).toBe("Dobra Paralela");
  });

  it("4. sanitizarOrcamentoPorPapel remove comparadorMaquinas[*].badge para agent e hydrateHiddenPricingForRestrictedRole protege custos ocultos de insumos/instalação/matriz/metalon", async () => {
    const quoteOutput = {
      precoVendaTotal: 1200,
      itens: [
        {
          id: "itm-1",
          planos: [
            {
              id: "pln-1",
              comparadorMaquinas: [
                {
                  maquinaCodigo: "MAQ-1",
                  machineName: "Versant 180",
                  nestingText: "4 pçs/fl",
                  tempoMin: 20,
                  planCost: 410,
                  custoHoraRkw: 95,
                  selected: true,
                  badge: "Menor Custo",
                },
              ],
            },
          ],
        },
      ],
    };

    const sanitizedAgent = sanitizarOrcamentoPorPapel(quoteOutput, "agent");
    const agentComp = sanitizedAgent.itens[0]!.planos[0]!.comparadorMaquinas[0]!;
    expect(agentComp).not.toHaveProperty("badge");
    expect(agentComp).not.toHaveProperty("planCost");
    expect(agentComp).not.toHaveProperty("custoHoraRkw");
    expect(agentComp.machineName).toBe("Versant 180");

    const preservedManager = sanitizarOrcamentoPorPapel(quoteOutput, "manager");
    expect(preservedManager.itens[0]!.planos[0]!.comparadorMaquinas[0]!.badge).toBe("Menor Custo");

    // hydrateHiddenPricingForRestrictedRole on new quote (strips to safe defaults)
    const parsedNew = OrcamentoCreateInputSchema.parse({
      cliente: { nomeRazao: "Cliente Direto" },
      itens: [
        {
          id: "itm-1",
          tituloServico: "Fachada ACM",
          quantidade: 1,
          planos: [
            {
              id: "pln-1",
              nome: "Placa",
              larguraCm: 200,
              alturaCm: 100,
              metalonConfig: {
                enabled: true,
                custoPorBarra: 9999,
              },
            },
          ],
          insumosAvulsos: [
            { id: "ins-1", nome: "Parafuso", quantidade: 10, unidade: "un", custoUnitario: 888 },
          ],
          instalacao: {
            ativo: true,
            horasCampo: 3,
            valorHoraEquipe: 999,
            deslocamentoKm: 20,
            valorKm: 77,
            custoInfraEstrutura: 555,
          },
          matriz: {
            ativo: true,
            custoConfeccao: 4444,
          },
        },
      ],
    });

    const mockDb = createInMemorySupabase({
      mg_orcamentos: [
        {
          id: ORC_ID,
          organization_id: ORG_ID,
          total_manual_override: null,
          payload_json: {
            itens: [
              {
                id: "itm-1",
                planos: [
                  {
                    id: "pln-1",
                    metalonConfig: { enabled: true, custoPorBarra: 62 },
                  },
                ],
                insumosAvulsos: [{ id: "ins-1", custoUnitario: 3.5 }],
                instalacao: { valorHoraEquipe: 160, valorKm: 3.2, custoInfraEstrutura: 90 },
                matriz: { custoConfeccao: 220 },
              },
            ],
          },
        },
      ],
      catalog_products: [],
    });

    const newHydrated = await hydrateHiddenPricingForRestrictedRole(
      mockDb as never,
      ORG_ID,
      parsedNew,
      null,
    );
    const newItem = newHydrated.payload.itens[0]!;
    expect(newItem.insumosAvulsos[0]!.custoUnitario).toBe(0);
    expect(newItem.instalacao.valorHoraEquipe).toBe(145);
    expect(newItem.instalacao.valorKm).toBe(2.5);
    expect(newItem.instalacao.custoInfraEstrutura).toBe(0);
    expect(newItem.matriz.custoConfeccao).toBe(180);
    expect(newItem.planos[0]!.metalonConfig?.custoPorBarra).toBe(54);

    // hydrateHiddenPricingForRestrictedRole on existing quote (restores from prevRow)
    const existingHydrated = await hydrateHiddenPricingForRestrictedRole(
      mockDb as never,
      ORG_ID,
      parsedNew,
      ORC_ID,
    );
    const existingItem = existingHydrated.payload.itens[0]!;
    expect(existingItem.insumosAvulsos[0]!.custoUnitario).toBe(3.5);
    expect(existingItem.instalacao.valorHoraEquipe).toBe(160);
    expect(existingItem.instalacao.valorKm).toBe(3.2);
    expect(existingItem.instalacao.custoInfraEstrutura).toBe(90);
    expect(existingItem.matriz.custoConfeccao).toBe(220);
    expect(existingItem.planos[0]!.metalonConfig?.custoPorBarra).toBe(62);
  });

  it("5. GET /api/v1/mg/relatorios com intervalo invertido (de > ate) retorna 422 validation_failed", async () => {
    hoisted.requireRole.mockResolvedValue(makeAuth("manager"));
    const req = new NextRequest("http://localhost/api/v1/mg/relatorios?de=2026-12-01&ate=2026-11-01");
    const res = await getRelatoriosRoute(req);
    expect(res.status).toBe(422);
    const json = (await res.json()) as { error?: { code?: string } };
    expect(json.error?.code).toBe("validation_failed");
  });

  it("6. gerar-proposta e enviar-whatsapp respeitam sePropostasDesligadas retornando 404 quando desligado", async () => {
    hoisted.requireRole.mockResolvedValue(makeAuth("agent"));
    const { fail } = await import("@/lib/api/wrappers");
    hoisted.sePropostasDesligadas.mockImplementation(async (_orgId: string, requestId: string) =>
      fail("not_found", "Not found.", 404, { requestId }),
    );

    const resProp = await postGerarPropostaRoute(
      new NextRequest(`http://localhost/api/v1/mg/orcamentos/${ORC_ID}/gerar-proposta`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: ORC_ID }) },
    );
    expect(resProp.status).toBe(404);
    expect(hoisted.gerarProposta).not.toHaveBeenCalled();

    const resWa = await postEnviarWhatsAppRoute(
      new NextRequest(`http://localhost/api/v1/mg/orcamentos/${ORC_ID}/enviar-whatsapp`, {
        method: "POST",
      }),
      { params: Promise.resolve({ id: ORC_ID }) },
    );
    expect(resWa.status).toBe(404);
    expect(hoisted.enviarWhatsApp).not.toHaveBeenCalled();
  });
});
