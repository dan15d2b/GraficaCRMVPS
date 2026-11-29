import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as OrcamentosRepo from "@/lib/metrikgraf/orcamentos/repo";

vi.mock("@/lib/auth/require-role", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/impersonate/support", () => ({
  requireSupportWrite: vi.fn(async () => null),
}));
vi.mock("@/lib/audit", () => ({ audit: vi.fn(async () => undefined) }));
vi.mock("@/lib/metrikgraf/orcamentos/repo", async (importOriginal) => {
  const actual = await importOriginal<typeof OrcamentosRepo>();
  return {
    ...actual,
    listarOrcamentosOrg: vi.fn(),
    loadOrcamentosContextoOrg: vi.fn(),
    inativarOrcamentoOrg: vi.fn(),
  };
});

import { requireRole } from "@/lib/auth/require-role";
import { createClient } from "@/lib/supabase/server";
import {
  inativarOrcamentoOrg,
  listarOrcamentosOrg,
  loadOrcamentosContextoOrg,
} from "@/lib/metrikgraf/orcamentos/repo";
import { GET } from "./route";
import { DELETE } from "./[id]/route";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const ORG_ID = "22222222-2222-4222-8222-222222222222";
const ORC_ID = "33333333-3333-4333-8333-333333333333";

function buildMockQuote() {
  return {
    id: ORC_ID,
    numeroSequencial: 1001,
    revisao: 1,
    codigoExibicao: "001001.01",
    contactId: null,
    leadId: null,
    conversationId: null,
    proposalId: null,
    status: "rascunho",
    validadeDias: 15,
    vendedorNome: "Atendimento Comercial",
    cliente: {
      clienteId: null,
      tipoPessoa: "PF",
      grupoCliente: "avulso",
      nomeRazao: "João da Padaria",
      telefoneSolicitante: "",
    },
    formaPagamento: "Pix",
    condicaoPagamento: "a_vista",
    entradaPct: 0,
    prazoFaturamentoDias: 0,
    parcelasCredito: 1,
    condicaoPagamentoTexto: "PIX — À Vista",
    margemOverridePct: 40,
    impostosOverridePct: 14.7,
    totalManualOverride: null,
    custoTotalCalculado: 320.5,
    valorTotalCalculado: 680.0,
    lucroLiquidoCalculado: 255.0,
    semaforoMargem: "indigo_saudavel",
    enviadoWhatsappEm: null,
    observacoesComerciais: "",
    instrucoesTecnicasInternas: "",
    itens: [],
    overridesDetectados: [
      { escopo: "Fechamento", campo: "margem", valorAutomatico: "35", valorManual: "40" },
    ],
    criadoEm: "2026-11-29T10:00:00.000Z",
    atualizadoEm: "2026-11-29T10:00:00.000Z",
    ativo: true,
  };
}

function buildMockContext() {
  return {
    tenantEmpresa: {
      nomeFantasia: "Gráfica Teste",
      razaoSocial: "Gráfica Teste Ltda",
      cnpj: "00.000.000/0001-00",
      enderecoCompleto: "Rua Teste, 100",
      telefoneWhatsapp: "+55 11 99999-0000",
    },
    configFinanceira: {
      margem_lucro_padrao_pct: 35,
      margem_minima_alerta_pct: 20,
      impostos_padrao_pct: 14.7,
      taxa_pix_pct: 0,
      taxa_dinheiro_pct: 0,
      taxa_debito_pct: 1.5,
      taxas_credito_parcelas_json: { "1": 3.5 },
    },
    clientes: [],
    tiposOrcamento: [
      { id: "p-1", nome: "Cartão", margem_padrao_pct: 45, impostos_padrao_pct: 14.7 },
    ],
    machines: [
      {
        id: "m-1",
        nome: "Versant 180",
        margem_lateral_mm: 5,
        custo_hora_rkw_efetivo: 120,
      },
    ],
    substrates: [
      {
        id: "s-1",
        nome: "Couché 300g",
        custo_unitario: 1.2,
      },
    ],
    finishes: [],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(createClient).mockResolvedValue({} as never);
  vi.mocked(loadOrcamentosContextoOrg).mockResolvedValue(buildMockContext() as never);
  vi.mocked(listarOrcamentosOrg).mockResolvedValue([buildMockQuote()] as never);
  vi.mocked(inativarOrcamentoOrg).mockResolvedValue({ id: ORC_ID, inactivated: true });
});

describe("API /api/v1/mg/orcamentos — Regra 4a e permissões", () => {
  it("GET omite custos, RKW e margens para agent mantendo venda e semáforo", async () => {
    vi.mocked(requireRole).mockResolvedValue({
      ok: true,
      user: { id: USER_ID, is_platform_admin: false, support: false },
      org: { orgId: ORG_ID, role: "agent" },
    } as never);

    const res = await GET(new NextRequest("http://localhost/api/v1/mg/orcamentos"));
    expect(res.status).toBe(200);
    const json = (await res.json()) as { data: Record<string, unknown> };
    expect(json.data.podeVerCustos).toBe(false);

    const orc = (json.data.orcamentos as Array<Record<string, unknown>>)[0]!;
    expect(orc.valorTotalCalculado).toBe(680.0);
    expect(orc.semaforoMargem).toBe("indigo_saudavel");
    expect(orc).not.toHaveProperty("custoTotalCalculado");
    expect(orc).not.toHaveProperty("lucroLiquidoCalculado");
    expect(orc).not.toHaveProperty("margemOverridePct");
    expect(orc).not.toHaveProperty("impostosOverridePct");
    expect(orc).not.toHaveProperty("overridesDetectados");

    const cfg = json.data.configFinanceira as Record<string, unknown>;
    expect(cfg).not.toHaveProperty("margem_lucro_padrao_pct");
    expect(cfg).not.toHaveProperty("taxas_credito_parcelas_json");

    const maq = (json.data.machines as Array<Record<string, unknown>>)[0]!;
    expect(maq.margem_lateral_mm).toBe(5);
    expect(maq).not.toHaveProperty("custo_hora_rkw_efetivo");
  });

  it("GET mantém todos os custos e margens para manager", async () => {
    vi.mocked(requireRole).mockResolvedValue({
      ok: true,
      user: { id: USER_ID, is_platform_admin: false, support: false },
      org: { orgId: ORG_ID, role: "manager" },
    } as never);

    const res = await GET(new NextRequest("http://localhost/api/v1/mg/orcamentos"));
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; data: Record<string, unknown> };
    expect(json.data.podeVerCustos).toBe(true);

    const orc = (json.data.orcamentos as Array<Record<string, unknown>>)[0]!;
    expect(orc.custoTotalCalculado).toBe(320.5);
    expect(orc.lucroLiquidoCalculado).toBe(255.0);
    expect(orc.margemOverridePct).toBe(40);
  });

  it("DELETE recusa agent com 403 via requireRole('manager')", async () => {
    vi.mocked(requireRole).mockResolvedValue({
      ok: false,
      response: new Response(JSON.stringify({ ok: false, error: { code: "forbidden" } }), {
        status: 403,
        headers: { "content-type": "application/json" },
      }),
    } as never);

    const res = await DELETE(new NextRequest(`http://localhost/api/v1/mg/orcamentos/${ORC_ID}`), {
      params: Promise.resolve({ id: ORC_ID }),
    });
    expect(requireRole).toHaveBeenCalledWith("manager", expect.anything());
    expect(res.status).toBe(403);
    expect(inativarOrcamentoOrg).not.toHaveBeenCalled();
  });
});
