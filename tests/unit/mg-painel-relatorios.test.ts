import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  requireRole: vi.fn(),
  createClient: vi.fn(),
  apiGet: vi.fn(),
}));

vi.mock("@/lib/auth/require-role", () => ({
  requireRole: hoisted.requireRole,
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: hoisted.createClient,
}));
vi.mock("@/lib/api/client", () => ({
  apiClient: {
    get: hoisted.apiGet,
    post: vi.fn(),
    patch: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));
vi.mock("@/hooks/i18n/useT", () => ({
  useT: () => (s: string) => s,
}));
vi.mock("@/hooks/i18n/useLocaleDeData", () => ({
  useTagDeIdioma: () => "pt-BR",
}));

import { GET as getDashboardRoute } from "@/app/api/v1/mg/dashboard/route";
import { GET as getRelatoriosRoute } from "@/app/api/v1/mg/relatorios/route";
import { PainelGraficaCards } from "@/components/metrikgraf/dashboard/PainelGraficaCards";
import { RelatoriosGraficaView } from "@/components/metrikgraf/relatorios/RelatoriosGraficaView";

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "22222222-2222-4222-8222-222222222222";

type Row = Record<string, unknown>;

interface QueryCall {
  table: string;
  op: string;
  args: unknown[];
}

function createMockSupabase(tables: Record<string, Row[]>, queryLog: QueryCall[] = []) {
  return {
    from(table: string) {
      let rows = [...(tables[table] ?? [])];
      const builder: Record<string, unknown> = {
        select(...args: unknown[]) {
          queryLog.push({ table, op: "select", args });
          return builder;
        },
        eq(col: string, val: unknown) {
          queryLog.push({ table, op: "eq", args: [col, val] });
          rows = rows.filter((r) => r[col] === val);
          return builder;
        },
        neq(col: string, val: unknown) {
          queryLog.push({ table, op: "neq", args: [col, val] });
          rows = rows.filter((r) => r[col] !== val);
          return builder;
        },
        in(col: string, vals: unknown[]) {
          queryLog.push({ table, op: "in", args: [col, vals] });
          rows = rows.filter((r) => vals.includes(r[col]));
          return builder;
        },
        gte(col: string, val: unknown) {
          queryLog.push({ table, op: "gte", args: [col, val] });
          rows = rows.filter((r) => String(r[col] ?? "") >= String(val));
          return builder;
        },
        lte(col: string, val: unknown) {
          queryLog.push({ table, op: "lte", args: [col, val] });
          rows = rows.filter((r) => String(r[col] ?? "") <= String(val));
          return builder;
        },
        order(...args: unknown[]) {
          queryLog.push({ table, op: "order", args });
          return builder;
        },
        limit(n: number) {
          queryLog.push({ table, op: "limit", args: [n] });
          rows = rows.slice(0, n);
          return builder;
        },
        maybeSingle() {
          return Promise.resolve({ data: rows[0] ?? null, error: null });
        },
        then(resolve: (res: { data: Row[]; error: null }) => unknown) {
          return Promise.resolve(resolve({ data: rows, error: null }));
        },
      };
      return builder;
    },
  };
}

function makeSeedTables(): Record<string, Row[]> {
  const now = new Date();
  const pastDate = new Date(now.getTime() - 2 * 86_400_000).toISOString().slice(0, 10);
  const soonDate = new Date(now.getTime() + 3 * 86_400_000).toISOString().slice(0, 10);
  const currentMonthDate = `${now.toISOString().slice(0, 7)}-10`;

  return {
    mg_maquinas: [
      {
        id: "maq-1",
        organization_id: ORG_ID,
        preset_origem_codigo: "MAQ-OFFSET-01",
        nome: "Heidelberg Speedmaster",
        categoria: "Offset",
        horas_mes_referencia: 160,
        custo_hora_rkw_efetivo: 320,
        ativo: true,
      },
      {
        id: "maq-2",
        organization_id: ORG_ID,
        preset_origem_codigo: "MAQ-PLOTTER-01",
        nome: "Plotter Mimaki UV",
        categoria: "Grande Formato",
        horas_mes_referencia: 160,
        custo_hora_rkw_efetivo: 145,
        ativo: true,
      },
    ],
    mg_ordens_servico: [
      {
        id: "os-1",
        organization_id: ORG_ID,
        codigo_exibicao: "OS-0001",
        titulo_servico: "Banner Lona 440g",
        etapa_kanban: "impressao_corte",
        prazo_entrega: new Date(now.getTime() - 86_400_000).toISOString(),
        valor_total: 1200,
        ativo: true,
        created_at: `${currentMonthDate}T10:00:00.000Z`,
        snapshot_producao_json: {
          planos: [
            { maquinaNome: "Plotter Mimaki UV", tempoMin: 300 },
            { maquinaNome: "Heidelberg Speedmaster", tempoMin: 60 },
          ],
          roteiro: [],
        },
      },
      {
        id: "os-2",
        organization_id: ORG_ID,
        codigo_exibicao: "OS-0002",
        titulo_servico: "Cartões Couché 300g",
        etapa_kanban: "pre_impressao",
        prazo_entrega: new Date(now.getTime() + 5 * 86_400_000).toISOString(),
        valor_total: 800,
        ativo: true,
        created_at: `${currentMonthDate}T12:00:00.000Z`,
        snapshot_producao_json: {
          planos: [{ maquinaNome: "Plotter Mimaki UV", tempoMin: 120 }],
          roteiro: [],
        },
      },
      {
        id: "os-3",
        organization_id: ORG_ID,
        codigo_exibicao: "OS-0003",
        titulo_servico: "Folheto Entregue",
        etapa_kanban: "entregue",
        prazo_entrega: new Date(now.getTime() - 5 * 86_400_000).toISOString(),
        valor_total: 500,
        ativo: true,
        created_at: `${currentMonthDate}T09:00:00.000Z`,
        snapshot_producao_json: {
          planos: [{ maquinaNome: "Heidelberg Speedmaster", tempoMin: 600 }],
          roteiro: [],
        },
      },
    ],
    mg_orcamentos: [
      {
        id: "orc-1",
        organization_id: ORG_ID,
        codigo_exibicao: "001001.01",
        vendedor_nome: "Ana Silva",
        status: "enviado",
        custo_total: 600,
        valor_total: 1000,
        lucro_liquido: 250,
        margem_lucro_pct: 25,
        ativo: true,
        created_at: `${currentMonthDate}T08:00:00.000Z`,
        payload_json: {
          itens: [
            {
              tituloServico: "Banner Lona",
              quantidade: 10,
            },
          ],
        },
      },
      {
        id: "orc-2",
        organization_id: ORG_ID,
        codigo_exibicao: "001002.01",
        vendedor_nome: "Carlos Souza",
        status: "aprovado",
        custo_total: 1100,
        valor_total: 2000,
        lucro_liquido: 640,
        margem_lucro_pct: 32,
        ativo: true,
        created_at: `${currentMonthDate}T11:00:00.000Z`,
        payload_json: {
          itens: [
            {
              tituloServico: "Catálogo Offset",
              quantidade: 500,
            },
            {
              tituloServico: "Folder 2 Dobras",
              quantidade: 1000,
            },
          ],
        },
      },
    ],
    mg_orcamento_itens: [
      {
        id: "oi-1",
        organization_id: ORG_ID,
        orcamento_id: "orc-1",
        titulo_servico: "Banner Lona",
        quantidade: 10,
        custo_total: 600,
        valor_total: 1000,
      },
      {
        id: "oi-2",
        organization_id: ORG_ID,
        orcamento_id: "orc-2",
        titulo_servico: "Catálogo Offset",
        quantidade: 500,
        custo_total: 800,
        valor_total: 1500,
      },
      {
        id: "oi-3",
        organization_id: ORG_ID,
        orcamento_id: "orc-2",
        titulo_servico: "Folder 2 Dobras",
        quantidade: 1000,
        custo_total: 300,
        valor_total: 500,
      },
    ],
    mg_insumos_estoque: [
      {
        id: "ins-1",
        organization_id: ORG_ID,
        nome: "Tinta Magenta UV 1L",
        unidade: "L",
        estoque_atual: 1,
        estoque_minimo: 4,
        custo_unitario: 290,
        ativo: true,
      },
    ],
    mg_substratos: [
      {
        id: "sub-1",
        organization_id: ORG_ID,
        nome: "Lona 440g Brilho",
        unidade_consumo: "m2",
        estoque_atual: 50,
        estoque_minimo: 20,
        custo_unitario: 18.5,
        ativo: true,
      },
    ],
    mg_financeiro_lancamentos: [
      {
        id: "fin-1",
        organization_id: ORG_ID,
        tipo: "pagar",
        status: "pendente",
        valor_bruto: 450,
        valor_liquido: 450,
        data_emissao: pastDate,
        data_vencimento: pastDate,
        pago_em: null,
      },
      {
        id: "fin-2",
        organization_id: ORG_ID,
        tipo: "pagar",
        status: "pendente",
        valor_bruto: 700,
        valor_liquido: 700,
        data_emissao: currentMonthDate,
        data_vencimento: soonDate,
        pago_em: null,
      },
      {
        id: "fin-3",
        organization_id: ORG_ID,
        tipo: "receber",
        status: "pago",
        valor_bruto: 2500,
        valor_liquido: 2500,
        data_emissao: currentMonthDate,
        data_vencimento: currentMonthDate,
        pago_em: `${currentMonthDate}T14:00:00.000Z`,
      },
      {
        id: "fin-4",
        organization_id: ORG_ID,
        tipo: "pagar",
        status: "pago",
        valor_bruto: 900,
        valor_liquido: 900,
        data_emissao: currentMonthDate,
        data_vencimento: currentMonthDate,
        pago_em: `${currentMonthDate}T15:00:00.000Z`,
      },
    ],
    mg_estoque_movimentacoes: [
      {
        id: "mov-1",
        organization_id: ORG_ID,
        entidade_tipo: "substrato",
        entidade_id: "sub-1",
        item_nome: "Lona 440g Brilho",
        tipo: "baixa_os",
        quantidade: 18,
        custo_unitario: 18.5,
        created_at: `${currentMonthDate}T13:00:00.000Z`,
      },
    ],
    mg_rkw_centros_custo: [
      {
        id: "cc-1",
        organization_id: ORG_ID,
        codigo: "CC-GF",
        nome: "Grande Formato",
        tipo_centro: "produtivo",
        horas_produtivas_mes: 160,
        custo_direto_mensal: 8000,
        custo_indireto_rateado: 2400,
        custo_hora_rkw_calculado: 65,
        ativo: true,
      },
    ],
    mg_rkw_despesas_mensais: [
      {
        id: "desp-1",
        organization_id: ORG_ID,
        valor_mensal: 10400,
        ativo: true,
      },
    ],
    mg_documentos_fiscais: [
      {
        id: "doc-1",
        organization_id: ORG_ID,
        tipo_documento: "nfse",
        numero: 12,
        serie: "RPS",
        cliente_nome: "Empresa Alpha",
        os_codigo: "OS-0001",
        valor_total: 1200,
        status: "autorizada",
        created_at: `${currentMonthDate}T16:00:00.000Z`,
      },
    ],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Task 8 — Painel Integrado, Relatórios da Gráfica e Bootstrap Windows", () => {
  it("GET /api/v1/mg/dashboard para agent retorna O.S. ativas + máquinas ordenadas por horas alocadas e financeiro: null (Regra 4a)", async () => {
    hoisted.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, is_platform_admin: false, support: null },
      org: { orgId: ORG_ID, role: "agent" },
    });
    hoisted.createClient.mockResolvedValue(createMockSupabase(makeSeedTables()));

    const res = await getDashboardRoute();
    expect(res.status).toBe(200);
    const json = await res.json();
    const data = json.data;

    expect(data.ordensServico.ativas).toBe(2);
    expect(data.ordensServico.atrasadas).toBe(1);
    expect(data.orcamentos.emAbertoCount).toBe(1);

    // Máquinas ordenadas por horas alocadas decrescente (Plotter Mimaki UV = 7h > Heidelberg = 1h)
    expect(data.maquinasOcupacao.map((m: { nome: string }) => m.nome)).toEqual([
      "Plotter Mimaki UV",
      "Heidelberg Speedmaster",
    ]);
    expect(data.maquinasOcupacao[0].horasAlocadas).toBe(7);
    expect(data.maquinasOcupacao[1].horasAlocadas).toBe(1);

    // Zero vazamento financeiro / custos / margem para agent
    expect(data.financeiro).toBeNull();
    const rawStr = JSON.stringify(data);
    expect(rawStr).not.toContain("custo_hora_rkw");
    expect(rawStr).not.toContain("margemMediaPct");
    expect(rawStr).not.toContain("boletosVencidos");
  });

  it("GET /api/v1/mg/dashboard para manager retorna financeiro preenchido (boletos vencidos/vencendo 7d e saldo)", async () => {
    hoisted.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, is_platform_admin: false, support: null },
      org: { orgId: ORG_ID, role: "manager" },
    });
    hoisted.createClient.mockResolvedValue(createMockSupabase(makeSeedTables()));

    const res = await getDashboardRoute();
    expect(res.status).toBe(200);
    const json = await res.json();
    const data = json.data;

    expect(data.financeiro).not.toBeNull();
    expect(data.financeiro.boletosVencidosCount).toBe(1);
    expect(data.financeiro.boletosVencidosValor).toBe(450);
    expect(data.financeiro.boletosVencendo7dCount).toBe(1);
    expect(data.financeiro.boletosVencendo7dValor).toBe(700);
    expect(data.financeiro.saldoMes).toBe(1600);
    expect(data.financeiro.margemMediaPct).toBeGreaterThan(0);
  });

  it("GET /api/v1/mg/relatorios exige manager (recusa agent com 403) e agrega margem/consumo/RKW/caixa por período", async () => {
    hoisted.requireRole.mockResolvedValue({
      ok: false,
      response: NextResponse.json(
        { error: { code: "forbidden", message: "Sem permissão." } },
        { status: 403 },
      ),
    });

    const deniedRes = await getRelatoriosRoute(
      new NextRequest("http://localhost/api/v1/mg/relatorios"),
    );
    expect(deniedRes.status).toBe(403);
    expect(hoisted.requireRole).toHaveBeenCalledWith(
      "manager",
      expect.objectContaining({ resource: "mg_relatorios" }),
    );

    hoisted.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, is_platform_admin: false, support: null },
      org: { orgId: ORG_ID, role: "manager" },
    });
    const queryLog: QueryCall[] = [];
    hoisted.createClient.mockResolvedValue(createMockSupabase(makeSeedTables(), queryLog));

    const monthPrefix = new Date().toISOString().slice(0, 7);
    const okRes = await getRelatoriosRoute(
      new NextRequest(
        `http://localhost/api/v1/mg/relatorios?de=${monthPrefix}-01&ate=${monthPrefix}-28`,
      ),
    );
    expect(okRes.status).toBe(200);
    const json = await okRes.json();
    const rel = json.data;

    expect(rel.resumoComercial.totalOrcamentos).toBe(2);
    expect(rel.resumoComercial.aprovadosCount).toBe(1);
    expect(rel.resumoComercial.faturamentoAprovado).toBe(2000);

    // Margem por produto lida de mg_orcamento_itens (payload_json.itens não possui valorTotal/custoTotal)
    expect(rel.margemPorProduto).toEqual([
      {
        produto: "Catálogo Offset",
        orcamentosCount: 1,
        quantidadeTotal: 500,
        faturamento: 1500,
        custoTotal: 800,
        lucroLiquido: 700,
        margemPct: 46.7,
      },
      {
        produto: "Folder 2 Dobras",
        orcamentosCount: 1,
        quantidadeTotal: 1000,
        faturamento: 500,
        custoTotal: 300,
        lucroLiquido: 200,
        margemPct: 40,
      },
    ]);

    // Verifica que .gte/.lte e .limit(5000) foram enviados ao Supabase nas consultas
    expect(queryLog).toContainEqual({
      table: "mg_orcamentos",
      op: "gte",
      args: ["created_at", `${monthPrefix}-01T00:00:00.000Z`],
    });
    expect(queryLog).toContainEqual({
      table: "mg_orcamentos",
      op: "lte",
      args: ["created_at", `${monthPrefix}-28T23:59:59.999Z`],
    });
    expect(queryLog).toContainEqual({ table: "mg_orcamentos", op: "limit", args: [5000] });
    expect(queryLog).toContainEqual({ table: "mg_estoque_movimentacoes", op: "gte", args: ["created_at", `${monthPrefix}-01T00:00:00.000Z`] });
    expect(queryLog).toContainEqual({ table: "mg_documentos_fiscais", op: "lte", args: ["created_at", `${monthPrefix}-28T23:59:59.999Z`] });
    expect(queryLog).toContainEqual({ table: "mg_financeiro_lancamentos", op: "limit", args: [5000] });
    expect(queryLog).toContainEqual({
      table: "mg_orcamento_itens",
      op: "in",
      args: ["orcamento_id", ["orc-2"]],
    });

    expect(rel.margemPorVendedor.length).toBeGreaterThan(0);
    expect(rel.consumoEstoque.length).toBe(1);
    expect(rel.consumoEstoque[0].itemNome).toBe("Lona 440g Brilho");
    expect(rel.rkwMaquinas.totalDespesasMensais).toBe(10400);
    expect(rel.fluxoCaixa.saldoRealizado).toBe(1600);
    expect(rel.documentosFiscais.totalCount).toBe(1);
  });

  it("PainelGraficaCards desempacota res.data de apiClient.get e omite bloco financeiro quando data.financeiro === null", async () => {
    hoisted.apiGet.mockResolvedValue({
      data: {
        ordensServico: {
          ativas: 4,
          atrasadas: 1,
          porEtapa: { impressao_corte: 2, pre_impressao: 2 },
          valorEmProducao: 5400,
        },
        maquinasOcupacao: [
          {
            id: "m1",
            nome: "Plotter UV 180",
            categoria: "Grande Formato",
            horasAlocadas: 18.5,
            horasMesReferencia: 160,
            ocupacaoPct: 11.6,
            osCount: 3,
          },
        ],
        orcamentos: {
          emAbertoCount: 3,
          rascunhoCount: 1,
          enviadoCount: 2,
          valorEmAberto: 8900,
        },
        alertasEstoque: [],
        financeiro: null,
      },
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      React.createElement(
        QueryClientProvider,
        { client: qc },
        React.createElement(PainelGraficaCards),
      ),
    );

    await waitFor(() => {
      expect(screen.getByText("Plotter UV 180")).toBeInTheDocument();
    });

    expect(hoisted.apiGet).toHaveBeenCalledWith("/api/v1/mg/dashboard");
    expect(screen.getByText("O.S. Ativas")).toBeInTheDocument();
    expect(screen.getByText("Orçamentos Aguardando")).toBeInTheDocument();
    expect(screen.queryByTestId("painel-grafica-financeiro-card")).not.toBeInTheDocument();
    expect(screen.queryByText("Boletos a Vencer")).not.toBeInTheDocument();
  });

  it("PainelGraficaCards exibe bloco financeiro e link /app/financeiro quando data.financeiro !== null (manager)", async () => {
    hoisted.apiGet.mockResolvedValue({
      data: {
        ordensServico: {
          ativas: 2,
          atrasadas: 0,
          porEtapa: { pre_impressao: 2 },
          valorEmProducao: 2000,
        },
        maquinasOcupacao: [],
        orcamentos: {
          emAbertoCount: 1,
          rascunhoCount: 1,
          enviadoCount: 0,
          valorEmAberto: 1000,
        },
        alertasEstoque: [],
        financeiro: {
          boletosVencidosCount: 2,
          boletosVencidosValor: 950,
          boletosVencendo7dCount: 1,
          boletosVencendo7dValor: 400,
          aReceberAberto: 3000,
          aPagarAberto: 1350,
          saldoMes: 2100,
          margemMediaPct: 34.5,
        },
      },
    });

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      React.createElement(
        QueryClientProvider,
        { client: qc },
        React.createElement(PainelGraficaCards),
      ),
    );

    await waitFor(() => {
      expect(screen.getByTestId("painel-grafica-financeiro-card")).toBeInTheDocument();
    });
    expect(screen.getByText("Boletos a Vencer")).toBeInTheDocument();
    expect(screen.getByText(/2 vencidos/)).toBeInTheDocument();
  });

  it("RelatoriosGraficaView desempacota res.data, troca de abas e aplica filtro de período", async () => {
    hoisted.apiGet.mockResolvedValue({
      data: {
        periodo: { de: null, ate: null },
        resumoComercial: {
          totalOrcamentos: 4,
          aprovadosCount: 2,
          convertidosCount: 1,
          taxaConversaoPct: 50,
          faturamentoAprovado: 4500,
          custoTotalAprovado: 2500,
          lucroLiquidoAprovado: 1500,
          margemMediaPct: 33.3,
        },
        orcamentosLista: [
          {
            id: "o1",
            codigoExibicao: "001010.01",
            clienteNome: "Gráfica Parceira",
            vendedorNome: "Ana Silva",
            status: "aprovado",
            custoTotal: 1200,
            valorTotal: 2500,
            lucroLiquido: 900,
            margemPct: 36,
            criadoEm: "2026-11-10T10:00:00.000Z",
          },
        ],
        margemPorProduto: [
          {
            produto: "Catálogo Offset",
            orcamentosCount: 1,
            quantidadeTotal: 500,
            faturamento: 2500,
            custoTotal: 1200,
            lucroLiquido: 1300,
            margemPct: 52,
          },
        ],
        margemPorVendedor: [
          {
            vendedor: "Ana Silva",
            totalOrcamentos: 2,
            aprovadosCount: 1,
            faturamento: 2500,
            custoTotal: 1200,
            lucroLiquido: 900,
            margemPct: 36,
          },
        ],
        producaoResumo: {
          totalOs: 1,
          ativasCount: 1,
          entreguesCount: 0,
          atrasadasCount: 0,
          valorTotalOs: 2500,
          porEtapa: [{ etapa: "impressao_corte", count: 1, valorTotal: 2500 }],
          ordensLista: [
            {
              id: "os-10",
              codigoExibicao: "OS-0010",
              tituloServico: "Catálogo Offset 500un",
              clienteNome: "Gráfica Parceira",
              etapaKanban: "impressao_corte",
              prazoEntrega: "2026-12-05T12:00:00.000Z",
              valorTotal: 2500,
              atrasada: false,
            },
          ],
        },
        consumoEstoque: [
          {
            entidadeTipo: "substrato",
            itemNome: "Couché 170g",
            quantidadeConsumida: 420,
            custoTotal: 840,
            movimentacoesCount: 2,
          },
        ],
        rkwMaquinas: {
          totalDespesasMensais: 12000,
          centrosCusto: [],
          maquinas: [
            {
              id: "m1",
              nome: "Heidelberg SM 52",
              categoria: "Offset",
              custoHoraRkwEfetivo: 280,
              horasMesReferencia: 160,
              horasAlocadasAtivas: 12.5,
              ocupacaoPct: 7.8,
            },
          ],
        },
        fluxoCaixa: {
          receberRealizado: 3000,
          pagarRealizado: 1100,
          saldoRealizado: 1900,
          receberPrevisto: 1500,
          pagarPrevisto: 500,
          saldoProjetado: 2900,
          seriesMensal: [],
        },
        documentosFiscais: {
          totalCount: 1,
          valorTotal: 2500,
          porTipo: [{ tipo: "nfe", count: 1, valorTotal: 2500 }],
          recentes: [],
        },
      },
    });

    render(React.createElement(RelatoriosGraficaView));

    await waitFor(() => {
      expect(screen.getByText("Gráfica Parceira")).toBeInTheDocument();
    });
    expect(hoisted.apiGet).toHaveBeenCalledWith("/api/v1/mg/relatorios");

    fireEvent.click(screen.getByRole("tab", { name: "Produção & O.S." }));
    expect(screen.getByText("OS-0010")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Consumo de Estoque" }));
    expect(screen.getByText("Couché 170g")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Custos RKW & Máquinas" }));
    expect(screen.getByText("Heidelberg SM 52")).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Período inicial"), {
      target: { value: "2026-11-01" },
    });
    fireEvent.change(screen.getByLabelText("Período final"), {
      target: { value: "2026-11-30" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Filtrar" }));

    await waitFor(() => {
      expect(hoisted.apiGet).toHaveBeenCalledWith(
        "/api/v1/mg/relatorios?de=2026-11-01&ate=2026-11-30",
      );
    });
  });

  it("GET /api/v1/mg/relatorios valida formato de data e retorna 422 para período inválido", async () => {
    hoisted.requireRole.mockResolvedValue({
      ok: true,
      user: { id: USER_ID, is_platform_admin: false, support: null },
      org: { orgId: ORG_ID, role: "manager" },
    });

    const badRes = await getRelatoriosRoute(
      new NextRequest("http://localhost/api/v1/mg/relatorios?de=29-11-2026"),
    );
    expect(badRes.status).toBe(422);
  });

  it("scripts/windows/setup.ps1 faz parse PS 5.1 limpo e referencia baseline.sql + 20261129000* migrations + seed-mg-presets.ts", () => {
    const setupPath = join(process.cwd(), "scripts", "windows", "setup.ps1");
    const setupContent = readFileSync(setupPath, "utf8");

    // 7-bit ASCII only (PowerShell 5.1 safety)
    expect(/[^\x00-\x7F]/.test(setupContent)).toBe(false);
    expect(setupContent).toContain("supabase/baseline.sql");
    expect(setupContent).toContain("20261129000");
    expect(setupContent).toContain("seed-mg-presets.ts");
    expect(setupContent).toContain("public.organizations");

    if (process.platform === "win32") {
      const psCommand = [
        "$errors = $null;",
        "$tokens = $null;",
        `[void][System.Management.Automation.Language.Parser]::ParseFile('${setupPath.replaceAll("'", "''")}', [ref]$tokens, [ref]$errors);`,
        "if ($errors -and $errors.Count -gt 0) {",
        "  $errors | ForEach-Object { Write-Error $_.Message };",
        "  exit 1",
        "}",
      ].join(" ");

      execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", psCommand], {
        encoding: "utf8",
        stdio: "pipe",
      });
    }
  });
});
