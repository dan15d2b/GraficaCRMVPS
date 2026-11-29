import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { moveLeadHandler as MoveLeadHandlerFn } from "@/app/api/v1/leads/_handler";

const hoisted = vi.hoisted(() => ({
  requireRole: vi.fn(),
  requireSupportWrite: vi.fn(),
  createClient: vi.fn(),
  createAdminClient: vi.fn(),
  sendMessageHandler: vi.fn(),
  getAdapter: vi.fn(),
  moveLeadSpy: vi.fn(),
  delegateMoveToReal: { value: false },
  emitLeadActivity: vi.fn(),
  audit: vi.fn(),
  adiarAteAJanelaAbrir: vi.fn(),
  checkDailyLimit: vi.fn(),
  espacarEnvio: vi.fn(),
  alocarNumero: vi.fn(),
  decidirVersao: vi.fn(),
  renderDocumentoPdf: vi.fn(),
  salvarPdfDaProposta: vi.fn(),
  marcaDaOrganizacaoParaPdf: vi.fn(),
  agendaRetornoNoCrm: vi.fn(),
  cancelaRetornoNoCrm: vi.fn(),
  buscarPadroesDaOrganizacao: vi.fn(),
  resolverModelo: vi.fn(),
  resolverAvisoDeRevisaoSeProntaOuEncerrada: vi.fn(),
}));

vi.mock("@/lib/auth/require-role", () => ({ requireRole: hoisted.requireRole }));
vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: hoisted.requireSupportWrite }));
vi.mock("@/lib/supabase/server", () => ({ createClient: hoisted.createClient }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: hoisted.createAdminClient }));
vi.mock("@/app/api/v1/messages/_handler", () => ({ sendMessageHandler: hoisted.sendMessageHandler }));
vi.mock("@/lib/channels", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    getAdapter: hoisted.getAdapter,
  };
});
vi.mock("@/app/api/v1/leads/_handler", async (importOriginal) => {
  const actual = await importOriginal<{ moveLeadHandler: typeof MoveLeadHandlerFn }>();
  return {
    ...actual,
    moveLeadHandler: vi.fn(async (...args: Parameters<typeof MoveLeadHandlerFn>) => {
      hoisted.moveLeadSpy(...args);
      if (hoisted.delegateMoveToReal.value) {
        return actual.moveLeadHandler(...args);
      }
      return {
        id: args[2],
        stage_id: args[3].to_stage_id,
        updated_at: "2026-11-29T12:00:00.000Z",
      };
    }),
  };
});
vi.mock("@/lib/leads/activity-emitter", () => ({
  emitLeadActivity: hoisted.emitLeadActivity,
  stageChangeReason: vi.fn((from: string | null, to: string | null) => `${from ?? "—"} -> ${to ?? "—"}`),
}));
vi.mock("@/lib/leads/activity-write-failure", () => ({
  registraFalhaDeAtividade: vi.fn(async () => undefined),
}));
vi.mock("@/lib/audit", () => ({ audit: hoisted.audit }));
vi.mock("@/lib/propostas/porta", () => ({ sePropostasDesligadas: vi.fn(async () => null) }));
vi.mock("@/lib/automation/janela-do-canal", () => ({
  adiarAteAJanelaAbrir: hoisted.adiarAteAJanelaAbrir,
}));
vi.mock("@/lib/automation/throttle", () => ({
  checkDailyLimit: hoisted.checkDailyLimit,
  espacarEnvio: hoisted.espacarEnvio,
}));
vi.mock("@/lib/propostas/numeracao", () => ({ alocarNumero: hoisted.alocarNumero }));
vi.mock("@/lib/propostas/versao", () => ({ decidirVersao: hoisted.decidirVersao }));
vi.mock("@/lib/propostas/documento/pdf-do-documento", () => ({
  renderDocumentoPdf: hoisted.renderDocumentoPdf,
}));
vi.mock("@/lib/propostas/storage", () => ({ salvarPdfDaProposta: hoisted.salvarPdfDaProposta }));
vi.mock("@/lib/branding/saida", () => ({
  marcaDaSaida: vi.fn(async () => ({ nome: "App", accent: "#000", accentFg: "#fff", logoUrl: null })),
}));
vi.mock("@/lib/propostas/marca-da-organizacao-para-pdf", () => ({
  marcaDaOrganizacaoParaPdf: hoisted.marcaDaOrganizacaoParaPdf,
}));
vi.mock("@/lib/followup/retorno-crm", () => ({
  agendaRetornoNoCrm: hoisted.agendaRetornoNoCrm,
  cancelaRetornoNoCrm: hoisted.cancelaRetornoNoCrm,
}));
vi.mock("@/lib/propostas/padroes-da-organizacao", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    buscarPadroesDaOrganizacao: hoisted.buscarPadroesDaOrganizacao,
  };
});
vi.mock("@/lib/propostas/modelos/resolver", () => ({ resolverModelo: hoisted.resolverModelo }));
vi.mock("@/lib/propostas/aviso-de-revisao", () => ({
  resolverAvisoDeRevisaoSeProntaOuEncerrada: hoisted.resolverAvisoDeRevisaoSeProntaOuEncerrada,
}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));
vi.mock("@/lib/i18n/dicionario", async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    traduzir: vi.fn((texto: string) => texto),
  };
});
vi.mock("@/lib/atendimento/fronteira-server", () => ({
  guardServiceEffect: vi.fn(async () => undefined),
}));
vi.mock("@/lib/atendimento/origem", () => ({
  observeServiceOrigin: vi.fn(async () => null),
}));

import {
  classificarTipoEtapaFunil,
  encontrarEtapaDoFunilPorTipo,
  tratarPerdaNegocioGrafica,
  validarTravaEtapaGrafica,
} from "@/lib/metrikgraf/integracao/travasFunil";
import { criarOsDeOrcamento } from "@/lib/metrikgraf/ordens-servico/criarDeOrcamento";
import { enviarOrcamentoWhatsAppEAvancar } from "@/lib/metrikgraf/integracao/whatsappOrcamento";
import { POST as moveLeadRoutePost } from "@/app/api/v1/leads/[id]/move/route";
import { POST as sendProposalRoutePost } from "@/app/api/v1/proposals/[id]/send/route";
import { POST as decideProposalRoutePost } from "@/app/api/v1/proposals/[id]/decide/route";

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";
const PIPELINE_ID = "33333333-3333-4333-8333-333333333333";
const STAGE_ORCAMENTO_ID = "44444444-4444-4444-8444-444444444401";
const STAGE_ACOMPANHAR_ID = "44444444-4444-4444-8444-444444444402";
const STAGE_PRODUCAO_ID = "44444444-4444-4444-8444-444444444403";
const STAGE_NEGOCIACAO_ID = "44444444-4444-4444-8444-444444444404";
const STAGE_PERDIDO_ID = "44444444-4444-4444-8444-444444444405";
const STAGE_GANHO_ID = "44444444-4444-4444-8444-444444444406";
const LEAD_ID = "55555555-5555-4555-8555-555555555555";
const CONTACT_ID = "66666666-6666-4666-8666-666666666666";
const CONVERSATION_ID = "77777777-7777-4777-8777-777777777777";
const CHANNEL_SESSION_ID = "88888888-8888-4888-8888-888888888888";
const ORC_ID = "99999999-9999-4999-8999-999999999999";
const PROPOSAL_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const UPDATED_AT = "2026-11-29T10:00:00.000Z";

type Row = Record<string, unknown>;

function criarBancoEmMemoria(seed: Partial<Record<string, Row[]>> = {}) {
  let seqId = 1;
  const tables: Record<string, Row[]> = {
    organizations: [{ id: ORG_ID, currency: "BRL", timezone: "America/Sao_Paulo", settings: {} }],
    crm_pipelines: [{ id: PIPELINE_ID, organization_id: ORG_ID, is_default: true, is_archived: false, position: 1, settings: {} }],
    crm_stages: [
      { id: STAGE_ORCAMENTO_ID, organization_id: ORG_ID, pipeline_id: PIPELINE_ID, name: "Fazer Orçamento", slug: "fazer_orcamento", position: 1, is_won: false, is_lost: false, is_archived: false },
      { id: STAGE_ACOMPANHAR_ID, organization_id: ORG_ID, pipeline_id: PIPELINE_ID, name: "Acompanhar Proposta", slug: "acompanhar_proposta", position: 2, is_won: false, is_lost: false, is_archived: false },
      { id: STAGE_PRODUCAO_ID, organization_id: ORG_ID, pipeline_id: PIPELINE_ID, name: "Em Produção", slug: "em_producao", position: 3, is_won: false, is_lost: false, is_archived: false },
      { id: STAGE_NEGOCIACAO_ID, organization_id: ORG_ID, pipeline_id: PIPELINE_ID, name: "Negociação", slug: "negociacao", position: 4, is_won: false, is_lost: false, is_archived: false },
      { id: STAGE_PERDIDO_ID, organization_id: ORG_ID, pipeline_id: PIPELINE_ID, name: "Não Fechou", slug: "perdido", position: 5, is_won: false, is_lost: true, is_archived: false },
      { id: STAGE_GANHO_ID, organization_id: ORG_ID, pipeline_id: PIPELINE_ID, name: "Concluído", slug: "ganho", position: 6, is_won: true, is_lost: false, is_archived: false },
    ],
    crm_leads: [
      {
        id: LEAD_ID,
        organization_id: ORG_ID,
        pipeline_id: PIPELINE_ID,
        stage_id: STAGE_ORCAMENTO_ID,
        contact_id: CONTACT_ID,
        title: "Folders Couché (001001.01)",
        status: "open",
        lost_reason: null,
        won_reason: null,
        value_cents: 120000,
        currency: "BRL",
        position_in_stage: 1000,
        custom_fields: {},
        updated_at: UPDATED_AT,
      },
    ],
    contacts: [
      {
        id: CONTACT_ID,
        organization_id: ORG_ID,
        name: "Gráfica Cliente Teste",
        display_name: "Gráfica Cliente Teste",
        phone_number: "+5561999998888",
        email: "cliente@teste.com",
        is_personal: false,
        is_merged_into: null,
      },
    ],
    conversations: [
      {
        id: CONVERSATION_ID,
        organization_id: ORG_ID,
        contact_id: CONTACT_ID,
        channel_session_id: CHANNEL_SESSION_ID,
        status: "open",
        created_at: UPDATED_AT,
        last_message_at: UPDATED_AT,
      },
    ],
    channel_sessions: [
      {
        id: CHANNEL_SESSION_ID,
        organization_id: ORG_ID,
        provider: "waha",
        status: "WORKING",
        archived_at: null,
        metadata: {},
      },
    ],
    mg_orcamentos: [],
    mg_orcamento_itens: [],
    mg_orcamento_planos: [],
    mg_ordens_servico: [],
    mg_rkw_config: [{ id: "cfg-1", organization_id: ORG_ID, ativo: true }],
    crm_proposals: [],
    crm_proposal_items: [],
    messages: [],
    ...seed,
  };

  function applyFilters(rows: Row[], filters: Array<(row: Row) => boolean>) {
    return rows.filter((row) => filters.every((fn) => fn(row)));
  }

  const from = (tabela: string) => {
    let op: "select" | "insert" | "update" | "delete" = "select";
    let insertPayload: Row | Row[] | null = null;
    let updatePatch: Row | null = null;
    const filters: Array<(row: Row) => boolean> = [];
    const orders: Array<{ col: string; ascending: boolean }> = [];
    let limitNum: number | null = null;

    const execute = async (): Promise<{ data: unknown; error: null }> => {
      const list = (tables[tabela] ??= []);

      if (op === "insert" && insertPayload) {
        const items = Array.isArray(insertPayload) ? insertPayload : [insertPayload];
        const inserted = items.map((item) => {
          const row = {
            id: item.id ?? `00000000-0000-4000-8000-${String(seqId++).padStart(12, "0")}`,
            created_at: item.created_at ?? "2026-11-29T11:00:00.000Z",
            updated_at: item.updated_at ?? "2026-11-29T11:00:00.000Z",
            ...structuredClone(item),
          };
          list.push(row);
          return structuredClone(row);
        });
        return { data: Array.isArray(insertPayload) ? inserted : inserted[0], error: null };
      }

      if (op === "update" && updatePatch) {
        const matched = applyFilters(list, filters);
        const updatedRows = matched.map((row) => {
          Object.assign(row, structuredClone(updatePatch));
          return structuredClone(row);
        });
        return { data: updatedRows, error: null };
      }

      if (op === "delete") {
        const kept: Row[] = [];
        const deleted: Row[] = [];
        for (const row of list) {
          if (filters.every((fn) => fn(row))) deleted.push(row);
          else kept.push(row);
        }
        tables[tabela] = kept;
        return { data: deleted, error: null };
      }

      let result = applyFilters(list, filters).map((r) => structuredClone(r));
      for (const ord of [...orders].reverse()) {
        result.sort((a, b) => {
          const av = a[ord.col];
          const bv = b[ord.col];
          if (typeof av === "number" && typeof bv === "number") {
            return ord.ascending ? av - bv : bv - av;
          }
          const cmp = String(av ?? "").localeCompare(String(bv ?? ""));
          return ord.ascending ? cmp : -cmp;
        });
      }
      if (limitNum !== null) {
        result = result.slice(0, limitNum);
      }
      return { data: result, error: null };
    };

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const builder: any = {
      select: () => builder,
      insert: (payload: Row | Row[]) => {
        op = "insert";
        insertPayload = payload;
        return builder;
      },
      update: (patch: Row) => {
        op = "update";
        updatePatch = patch;
        return builder;
      },
      delete: () => {
        op = "delete";
        return builder;
      },
      eq: (col: string, val: unknown) => {
        filters.push((r) => (r[col] ?? null) === val);
        return builder;
      },
      neq: (col: string, val: unknown) => {
        filters.push((r) => (r[col] ?? null) !== val);
        return builder;
      },
      in: (col: string, vals: unknown[]) => {
        filters.push((r) => vals.includes(r[col]));
        return builder;
      },
      is: (col: string, val: unknown) => {
        filters.push((r) => (r[col] ?? null) === val);
        return builder;
      },
      not: (col: string, operator: string, val: unknown) => {
        if (operator === "is" && val === null) {
          filters.push((r) => r[col] !== null && r[col] !== undefined);
        }
        return builder;
      },
      order: (col: string, opts?: { ascending?: boolean }) => {
        orders.push({ col, ascending: opts?.ascending ?? true });
        return builder;
      },
      limit: (n: number) => {
        limitNum = n;
        return builder;
      },
      maybeSingle: async () => {
        const res = await execute();
        const rows = Array.isArray(res.data) ? res.data : res.data ? [res.data] : [];
        return { data: rows[0] ?? null, error: null };
      },
      single: async () => {
        const res = await execute();
        const rows = Array.isArray(res.data) ? res.data : res.data ? [res.data] : [];
        return { data: rows[0] ?? null, error: null };
      },
      then: <T>(
        resolve: (value: { data: unknown; error: null }) => T,
        reject?: (reason: unknown) => T,
      ) => execute().then(resolve, reject),
    };
    return builder;
  };

  return {
    tables,
    from,
    rpc: vi.fn(async () => ({ data: null, error: null })),
  };
}

function orcamentoSample(overrides: Row = {}): Row {
  return {
    id: ORC_ID,
    organization_id: ORG_ID,
    numero_sequencial: 1001,
    revisao: 1,
    codigo_exibicao: "001001.01",
    contact_id: CONTACT_ID,
    lead_id: LEAD_ID,
    conversation_id: CONVERSATION_ID,
    proposal_id: null,
    cliente_nome: "Gráfica Cliente Teste",
    cliente_telefone: "(61) 99999-8888",
    cliente_documento: "12.345.678/0001-90",
    cliente_email: "cliente@teste.com",
    cliente_snapshot_json: {
      clienteId: CONTACT_ID,
      tipoPessoa: "PJ",
      grupoCliente: "empresa",
      nomeRazao: "Gráfica Cliente Teste",
      solicitanteNome: "Ana Souza",
      telefoneSolicitante: "(61) 99999-8888",
      email: "cliente@teste.com",
      cpfCnpj: "12.345.678/0001-90",
    },
    vendedor_nome: "Carlos Vendedor",
    status: "rascunho",
    validade_dias: 15,
    forma_pagamento: "Pix",
    parcelas_credito: 1,
    condicao_pagamento_texto: "PIX — 50% entrada + 50% na entrega",
    impostos_pct: 14.7,
    margem_lucro_pct: 35,
    taxa_pagamento_pct: 0,
    custo_total: 650,
    valor_total: 1200,
    lucro_liquido: 373.6,
    enviado_whatsapp_em: null,
    observacoes_comerciais: "Entrega em 4 dias úteis.",
    instrucoes_tecnicas_internas: "USAR IMPRESSORA VERSANT 180",
    payload_json: {
      condicaoPagamento: "sinal_50_50",
      entradaPct: 50,
      itens: [
        {
          id: "itm-1",
          tipoOrcamentoNome: "Folder A4",
          tituloServico: "Folder Institucional A4 4x4",
          quantidade: 1000,
          unidadeComercial: "Un",
          prazoDiasUteis: 4,
          sangriaMm: 3,
          travaFibra: false,
          valorTotal: 1200,
          planos: [
            {
              id: "pln-1",
              nome: "Miolo",
              substratoNome: "Couché Brilho 170g",
              maquinaNome: "Xerox Versant 180",
              larguraCm: 21,
              alturaCm: 29.7,
              paginasOuVias: 1,
              cores: "4x4",
            },
          ],
          acabamentos: [{ id: "acb-1", nome: "Dobra Paralela", checked: true }],
          insumosAvulsos: [],
        },
      ],
    },
    ativo: true,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  hoisted.delegateMoveToReal.value = false;
  hoisted.requireSupportWrite.mockResolvedValue(null);
  hoisted.emitLeadActivity.mockResolvedValue({ ok: true });
  hoisted.audit.mockResolvedValue(undefined);
  hoisted.adiarAteAJanelaAbrir.mockResolvedValue(null);
  hoisted.checkDailyLimit.mockResolvedValue({ allowed: true });
  hoisted.espacarEnvio.mockResolvedValue(undefined);
  hoisted.alocarNumero.mockResolvedValue({ numero: 77, ano: 2026 });
  hoisted.decidirVersao.mockImplementation((p: { status?: string }) => {
    if (p.status === "rascunho") return { tipo: "patch_no_mesmo" };
    throw new Error("status_invalido");
  });
  hoisted.renderDocumentoPdf.mockResolvedValue(Buffer.from("PDF"));
  hoisted.salvarPdfDaProposta.mockResolvedValue({ path: "org/prop.pdf", signedUrl: "https://cdn/prop.pdf" });
  hoisted.marcaDaOrganizacaoParaPdf.mockResolvedValue({ appName: "Gráfica", accentHex: "#000", logoUrl: null });
  hoisted.resolverModelo.mockResolvedValue({
    slug: "modelo_grafica",
    version: 1,
    sectionOrder: ["resumo"],
    sections: [{ id: "resumo", title: "Resumo", body: "Projeto", required: true, conditional: false }],
    origem: "base",
  });
  hoisted.buscarPadroesDaOrganizacao.mockResolvedValue({ defaultValidDays: 15, defaultConditions: null, followupDias: 3 });
  hoisted.agendaRetornoNoCrm.mockResolvedValue({ ok: true, retorno: { id: "ret-1", quando: "2026-12-02T12:00:00Z" } });
  hoisted.cancelaRetornoNoCrm.mockResolvedValue({ ok: true });
  hoisted.getAdapter.mockReturnValue({
    isConfigured: () => true,
    send: vi.fn(async () => ({ externalId: "waha-1" })),
  });
  hoisted.sendMessageHandler.mockResolvedValue({ id: "msg-wa-1", status: "sent", error_message: null });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Task 5 — classificarTipoEtapaFunil", () => {
  it("reconhece acentos, caixa e slugs sem confundir Fazer Orçamento com Proposta/Produção", () => {
    expect(classificarTipoEtapaFunil("Acompanhar Proposta")).toBe("acompanhar_proposta");
    expect(classificarTipoEtapaFunil("Proposta Enviada", "acompanhar_proposta")).toBe("acompanhar_proposta");
    expect(classificarTipoEtapaFunil("Em Produção")).toBe("producao");
    expect(classificarTipoEtapaFunil("PRODUCAO", "em_producao")).toBe("producao");
    expect(classificarTipoEtapaFunil("Fila de Produção")).toBe("producao");
    expect(classificarTipoEtapaFunil("Fazer Orçamento")).toBe("fazer_orcamento");
    expect(classificarTipoEtapaFunil("Contato Inicial")).toBe("outra");
  });
});

describe("Task 5 — validarTravaEtapaGrafica", () => {
  it("bloqueia Acompanhar Proposta com mg_orcamento_nao_enviado_whatsapp sem orçamento ou só com rascunho", async () => {
    const dbSemOrc = criarBancoEmMemoria();
    const resVazio = await validarTravaEtapaGrafica(dbSemOrc as never, ORG_ID, LEAD_ID, {
      name: "Acompanhar Proposta",
      slug: "acompanhar_proposta",
    });
    expect(resVazio).toEqual({
      ok: false,
      code: "mg_orcamento_nao_enviado_whatsapp",
      message: expect.stringContaining("WhatsApp"),
    });

    const dbRascunho = criarBancoEmMemoria({
      mg_orcamentos: [orcamentoSample({ enviado_whatsapp_em: null, status: "rascunho" })],
    });
    const resRascunho = await validarTravaEtapaGrafica(dbRascunho as never, ORG_ID, LEAD_ID, {
      name: "Acompanhar Proposta",
      slug: "acompanhar_proposta",
    });
    expect(resRascunho.ok).toBe(false);
    if (!resRascunho.ok) {
      expect(resRascunho.code).toBe("mg_orcamento_nao_enviado_whatsapp");
    }
  });

  it("libera Acompanhar Proposta quando existe orçamento enviado via WhatsApp", async () => {
    const db = criarBancoEmMemoria({
      mg_orcamentos: [orcamentoSample({ enviado_whatsapp_em: "2026-11-29T11:30:00.000Z", status: "enviado" })],
    });
    const res = await validarTravaEtapaGrafica(db as never, ORG_ID, LEAD_ID, {
      name: "Acompanhar Proposta",
      slug: "acompanhar_proposta",
    });
    expect(res).toEqual({ ok: true });
  });

  it("bloqueia Em Produção com mg_os_obrigatoria_producao quando não há Ordem de Serviço", async () => {
    const db = criarBancoEmMemoria({
      mg_orcamentos: [orcamentoSample({ enviado_whatsapp_em: "2026-11-29T11:30:00.000Z", status: "enviado" })],
    });
    const res = await validarTravaEtapaGrafica(db as never, ORG_ID, LEAD_ID, {
      name: "Em Produção",
      slug: "em_producao",
    });
    expect(res).toEqual({
      ok: false,
      code: "mg_os_obrigatoria_producao",
      message: expect.stringContaining("Ordem de Serviço"),
    });
  });

  it("libera Em Produção quando existe Ordem de Serviço ativa vinculada ao lead", async () => {
    const db = criarBancoEmMemoria({
      mg_ordens_servico: [
        {
          id: "os-1",
          organization_id: ORG_ID,
          lead_id: LEAD_ID,
          orcamento_id: ORC_ID,
          codigo_exibicao: "OS-2026-0001",
          etapa_kanban: "aguardando_arte",
          ativo: true,
        },
      ],
    });
    const res = await validarTravaEtapaGrafica(db as never, ORG_ID, LEAD_ID, {
      name: "Em Produção",
      slug: "em_producao",
    });
    expect(res).toEqual({ ok: true });
  });

  it("sempre permite etapas is_lost ou etapas genéricas", async () => {
    const db = criarBancoEmMemoria();
    expect(
      await validarTravaEtapaGrafica(db as never, ORG_ID, LEAD_ID, {
        name: "Acompanhar Proposta",
        is_lost: true,
      }),
    ).toEqual({ ok: true });
    expect(
      await validarTravaEtapaGrafica(db as never, ORG_ID, LEAD_ID, {
        name: "Negociação",
      }),
    ).toEqual({ ok: true });
  });
});

describe("Task 5 — tratarPerdaNegocioGrafica", () => {
  it("marca mg_orcamentos como recusado (sem alterar convertido_os) e sinaliza alerta_negocio_perdido=true sem cancelar a O.S.", async () => {
    const db = criarBancoEmMemoria({
      mg_orcamentos: [
        orcamentoSample({ id: ORC_ID, status: "enviado" }),
        orcamentoSample({ id: "orc-convertido", status: "convertido_os" }),
      ],
      mg_ordens_servico: [
        {
          id: "os-ativa",
          organization_id: ORG_ID,
          lead_id: LEAD_ID,
          orcamento_id: "orc-convertido",
          codigo_exibicao: "OS-2026-0001",
          etapa_kanban: "impressao_corte",
          alerta_negocio_perdido: false,
          ativo: true,
        },
      ],
    });

    const result = await tratarPerdaNegocioGrafica(db as never, ORG_ID, LEAD_ID);
    expect(result).toEqual({ orcamentosRecusados: 1, osAlertadas: 1 });

    const orcEnviado = db.tables.mg_orcamentos?.find((o) => o.id === ORC_ID);
    const orcConvertido = db.tables.mg_orcamentos?.find((o) => o.id === "orc-convertido");
    expect(orcEnviado?.status).toBe("recusado");
    expect(orcConvertido?.status).toBe("convertido_os");

    const osAtiva = db.tables.mg_ordens_servico?.find((o) => o.id === "os-ativa");
    expect(osAtiva?.alerta_negocio_perdido).toBe(true);
    expect(osAtiva?.etapa_kanban).toBe("impressao_corte");
    expect(osAtiva?.ativo).toBe(true);
  });
});

describe("Task 5 — criarOsDeOrcamento e encontrarEtapaDoFunilPorTipo", () => {
  it("encontrarEtapaDoFunilPorTipo localiza acompanhar_proposta, producao e ganho no funil", async () => {
    const db = criarBancoEmMemoria();
    expect(await encontrarEtapaDoFunilPorTipo(db as never, ORG_ID, PIPELINE_ID, "acompanhar_proposta")).toBe(
      STAGE_ACOMPANHAR_ID,
    );
    expect(await encontrarEtapaDoFunilPorTipo(db as never, ORG_ID, PIPELINE_ID, "producao")).toBe(
      STAGE_PRODUCAO_ID,
    );
    expect(await encontrarEtapaDoFunilPorTipo(db as never, ORG_ID, PIPELINE_ID, "ganho")).toBe(
      STAGE_GANHO_ID,
    );
  });

  it("cria O.S. idempotente, grava snapshot técnico, marca orcamento convertido_os e move lead com origem_sincronizacao='metrikgraf_sync'", async () => {
    const db = criarBancoEmMemoria({
      mg_orcamentos: [orcamentoSample({ status: "enviado", enviado_whatsapp_em: "2026-11-29T10:30:00.000Z" })],
    });

    const primeira = await criarOsDeOrcamento(db as never, ORG_ID, USER_ID, ORC_ID);
    expect(primeira.created).toBe(true);
    expect(primeira.numeroOs).toMatch(/^OS-\d{4}-0001$/);
    expect(db.tables.mg_ordens_servico).toHaveLength(1);
    expect(db.tables.mg_ordens_servico?.[0]).toMatchObject({
      orcamento_id: ORC_ID,
      lead_id: LEAD_ID,
      etapa_kanban: "aguardando_arte",
      alerta_negocio_perdido: false,
      ativo: true,
    });
    expect(db.tables.mg_orcamentos?.[0]?.status).toBe("convertido_os");
    expect(hoisted.moveLeadSpy).toHaveBeenCalledTimes(1);
    expect(hoisted.moveLeadSpy).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ organization_id: ORG_ID }),
      LEAD_ID,
      expect.objectContaining({
        to_stage_id: STAGE_PRODUCAO_ID,
        origem_sincronizacao: "metrikgraf_sync",
      }),
    );

    const segunda = await criarOsDeOrcamento(db as never, ORG_ID, USER_ID, ORC_ID);
    expect(segunda).toEqual({
      osId: primeira.osId,
      numeroOs: primeira.numeroOs,
      created: false,
    });
    expect(db.tables.mg_ordens_servico).toHaveLength(1);
    expect(hoisted.moveLeadSpy).toHaveBeenCalledTimes(1);
  });
});

describe("Task 5 — enviarOrcamentoWhatsAppEAvancar", () => {
  it("recusa com 422 quando WhatsApp/WAHA não está conectado e simulação não está habilitada", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("MG_ALLOW_LOCAL_WHATSAPP_SIMULATION", "false");
    hoisted.getAdapter.mockReturnValue({ isConfigured: () => false });

    const db = criarBancoEmMemoria({
      mg_orcamentos: [orcamentoSample()],
      channel_sessions: [{ id: CHANNEL_SESSION_ID, organization_id: ORG_ID, provider: "waha", status: "STOPPED", archived_at: null, metadata: {} }],
    });

    await expect(
      enviarOrcamentoWhatsAppEAvancar(db as never, db as never, {
        organizationId: ORG_ID,
        userId: USER_ID,
        requestId: "req-1",
      }, ORC_ID),
    ).rejects.toMatchObject({ status: 422 });

    expect(db.tables.mg_orcamentos?.[0]?.enviado_whatsapp_em).toBeNull();
    expect(hoisted.moveLeadSpy).not.toHaveBeenCalled();
  });

  it("permite modo simulado local quando NODE_ENV !== production e MG_ALLOW_LOCAL_WHATSAPP_SIMULATION=true", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("MG_ALLOW_LOCAL_WHATSAPP_SIMULATION", "true");
    hoisted.getAdapter.mockReturnValue({ isConfigured: () => false });

    const db = criarBancoEmMemoria({
      mg_orcamentos: [orcamentoSample()],
      conversations: [],
    });

    const result = await enviarOrcamentoWhatsAppEAvancar(db as never, db as never, {
      organizationId: ORG_ID,
      userId: USER_ID,
      requestId: "req-2",
    }, ORC_ID);

    expect(result.simulado).toBe(true);
    expect(result.enviadoEm).toBeTruthy();
    expect(db.tables.mg_orcamentos?.[0]?.enviado_whatsapp_em).toBeTruthy();
    expect(db.tables.mg_orcamentos?.[0]?.status).toBe("enviado");
    expect(hoisted.moveLeadSpy).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ organization_id: ORG_ID }),
      LEAD_ID,
      expect.objectContaining({
        to_stage_id: STAGE_ACOMPANHAR_ID,
        origem_sincronizacao: "metrikgraf_sync",
      }),
    );
  });

  it("nunca permite simulação quando NODE_ENV === production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("MG_ALLOW_LOCAL_WHATSAPP_SIMULATION", "true");
    hoisted.getAdapter.mockReturnValue({ isConfigured: () => false });

    const db = criarBancoEmMemoria({
      mg_orcamentos: [orcamentoSample()],
      conversations: [],
    });

    await expect(
      enviarOrcamentoWhatsAppEAvancar(db as never, db as never, {
        organizationId: ORG_ID,
        userId: USER_ID,
        requestId: "req-prod",
      }, ORC_ID),
    ).rejects.toMatchObject({ status: 422 });
  });

  it("envia mensagem WhatsApp sem vazar custos RKW/margem quando WAHA conectado e avança card", async () => {
    const db = criarBancoEmMemoria({
      mg_orcamentos: [orcamentoSample()],
    });

    const result = await enviarOrcamentoWhatsAppEAvancar(db as never, db as never, {
      organizationId: ORG_ID,
      userId: USER_ID,
      requestId: "req-real",
    }, ORC_ID);

    expect(result.simulado).toBe(false);
    expect(hoisted.sendMessageHandler).toHaveBeenCalledTimes(1);
    const bodySent = (hoisted.sendMessageHandler.mock.calls[0]?.[2] as { body?: string })?.body ?? "";
    expect(bodySent).toContain("001001.01");
    expect(bodySent).not.toMatch(/RKW|lucro|650|373,6/i);
    expect(db.tables.mg_orcamentos?.[0]?.enviado_whatsapp_em).toBeTruthy();
    expect(hoisted.moveLeadSpy).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      LEAD_ID,
      expect.objectContaining({
        to_stage_id: STAGE_ACOMPANHAR_ID,
        origem_sincronizacao: "metrikgraf_sync",
      }),
    );
  });
});

describe("Task 5 — Rotas CRM (leads/[id]/move, proposals/[id]/send e decide)", () => {
  it("POST /leads/[id]/move recusa 422 sem enviar para Acompanhar Proposta ou sem O.S. para Em Produção", async () => {
    const db = criarBancoEmMemoria({
      mg_orcamentos: [orcamentoSample({ enviado_whatsapp_em: null })],
    });
    hoisted.createClient.mockResolvedValue(db);
    hoisted.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, idioma: "pt-BR" },
      org: { orgId: ORG_ID, name: "Org", role: "agent" },
    });

    const resAcomp = await moveLeadRoutePost(
      new NextRequest(`http://localhost/api/v1/leads/${LEAD_ID}/move`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          stage_id: STAGE_ACOMPANHAR_ID,
          position_in_stage: 1000,
          expected_updated_at: UPDATED_AT,
        }),
      }),
      { params: Promise.resolve({ id: LEAD_ID }) },
    );
    expect(resAcomp.status).toBe(422);
    const bodyAcomp = (await resAcomp.json()) as { error?: { code?: string } };
    expect(bodyAcomp.error?.code).toBe("mg_orcamento_nao_enviado_whatsapp");
    expect(db.tables.crm_leads?.[0]?.stage_id).toBe(STAGE_ORCAMENTO_ID);

    const resProd = await moveLeadRoutePost(
      new NextRequest(`http://localhost/api/v1/leads/${LEAD_ID}/move`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          stage_id: STAGE_PRODUCAO_ID,
          position_in_stage: 1000,
          expected_updated_at: UPDATED_AT,
        }),
      }),
      { params: Promise.resolve({ id: LEAD_ID }) },
    );
    expect(resProd.status).toBe(422);
    const bodyProd = (await resProd.json()) as { error?: { code?: string } };
    expect(bodyProd.error?.code).toBe("mg_os_obrigatoria_producao");
    expect(db.tables.crm_leads?.[0]?.stage_id).toBe(STAGE_ORCAMENTO_ID);
  });

  it("POST /proposals/[id]/send permite papel agent para proposta vinculada a mg_orcamentos, grava enviado_whatsapp_em e move lead", async () => {
    const db = criarBancoEmMemoria({
      crm_proposals: [
        {
          id: PROPOSAL_ID,
          organization_id: ORG_ID,
          lead_id: LEAD_ID,
          contact_id: CONTACT_ID,
          conversation_id: CONVERSATION_ID,
          status: "rascunho",
          titulo: "Proposta 001001.01",
          total_cents: 120000,
          moeda: "BRL",
          valid_until: "2027-01-30",
          template_slug: "modelo_grafica",
          briefing_json: { project: { name: "Pasta" } },
          numero: null,
          ano: null,
        },
      ],
      crm_proposal_items: [
        {
          id: "p-itm-1",
          organization_id: ORG_ID,
          proposal_id: PROPOSAL_ID,
          product_id: null,
          descricao: "Folder A4",
          quantidade: 1000,
          preco_unitario_cents: 120,
          desconto_cents: 0,
          position: 1,
        },
      ],
      mg_orcamentos: [orcamentoSample({ proposal_id: PROPOSAL_ID })],
    });
    hoisted.createAdminClient.mockReturnValue(db);
    hoisted.requireRole.mockImplementation(async (min: string) => {
      if (min === "manager") {
        return {
          ok: false,
          response: new Response(JSON.stringify({ error: { code: "forbidden_role" } }), { status: 403 }),
        };
      }
      return {
        ok: true,
        user: { id: USER_ID, idioma: "pt-BR" },
        org: { orgId: ORG_ID, name: "Org", role: "agent" },
      };
    });

    const res = await sendProposalRoutePost(
      new NextRequest(`http://localhost/api/v1/proposals/${PROPOSAL_ID}/send`, { method: "POST" }),
      { params: Promise.resolve({ id: PROPOSAL_ID }) },
    );

    expect(res.status).toBe(200);
    expect(db.tables.mg_orcamentos?.[0]?.status).toBe("enviado");
    expect(db.tables.mg_orcamentos?.[0]?.enviado_whatsapp_em).toBeTruthy();
    expect(hoisted.moveLeadSpy).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      LEAD_ID,
      expect.objectContaining({
        to_stage_id: STAGE_ACOMPANHAR_ID,
        origem_sincronizacao: "metrikgraf_sync",
      }),
    );
  });

  it("POST /proposals/[id]/decide aceita gera O.S. automaticamente e recusada marca orçamento recusado", async () => {
    const db = criarBancoEmMemoria({
      crm_proposals: [
        {
          id: PROPOSAL_ID,
          organization_id: ORG_ID,
          lead_id: LEAD_ID,
          contact_id: CONTACT_ID,
          status: "enviada",
          retorno_id: null,
        },
      ],
      mg_orcamentos: [orcamentoSample({ proposal_id: PROPOSAL_ID, status: "enviado" })],
    });
    hoisted.createClient.mockResolvedValue(db);
    hoisted.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, idioma: "pt-BR" },
      org: { orgId: ORG_ID, name: "Org", role: "agent" },
    });

    const resAceita = await decideProposalRoutePost(
      new NextRequest(`http://localhost/api/v1/proposals/${PROPOSAL_ID}/decide`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decisao: "aceita" }),
      }),
      { params: Promise.resolve({ id: PROPOSAL_ID }) },
    );
    expect(resAceita.status).toBe(200);
    expect(db.tables.mg_ordens_servico).toHaveLength(1);
    expect(db.tables.mg_orcamentos?.[0]?.status).toBe("convertido_os");
    expect(hoisted.moveLeadSpy).toHaveBeenCalledWith(
      expect.anything(),
      expect.anything(),
      LEAD_ID,
      expect.objectContaining({
        to_stage_id: STAGE_PRODUCAO_ID,
        origem_sincronizacao: "metrikgraf_sync",
      }),
    );

    const dbRecusa = criarBancoEmMemoria({
      crm_proposals: [
        {
          id: PROPOSAL_ID,
          organization_id: ORG_ID,
          lead_id: LEAD_ID,
          contact_id: CONTACT_ID,
          status: "enviada",
          retorno_id: null,
        },
      ],
      mg_orcamentos: [orcamentoSample({ proposal_id: PROPOSAL_ID, status: "enviado" })],
    });
    hoisted.createClient.mockResolvedValue(dbRecusa);
    const resRecusa = await decideProposalRoutePost(
      new NextRequest(`http://localhost/api/v1/proposals/${PROPOSAL_ID}/decide`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ decisao: "recusada", motivo: "Prazo" }),
      }),
      { params: Promise.resolve({ id: PROPOSAL_ID }) },
    );
    expect(resRecusa.status).toBe(200);
    expect(dbRecusa.tables.mg_orcamentos?.[0]?.status).toBe("recusado");
  });
});
