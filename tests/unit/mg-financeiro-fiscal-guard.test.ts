import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const hoisted = vi.hoisted(() => ({
  requireRole: vi.fn(),
  requireSupportWrite: vi.fn(),
  createClient: vi.fn(),
  createAdminClient: vi.fn(),
  audit: vi.fn(),
}));

vi.mock("@/lib/auth/require-role", () => ({ requireRole: hoisted.requireRole }));
vi.mock("@/lib/impersonate/support", () => ({
  requireSupportWrite: hoisted.requireSupportWrite,
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: hoisted.createClient }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: hoisted.createAdminClient }));
vi.mock("@/lib/audit", () => ({ audit: hoisted.audit }));
vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() },
}));

import {
  classifyVencimentoStatus,
  parseBoletoText,
} from "@/lib/metrikgraf/financeiro/boletoParser";
import {
  emitirDocumentoFiscalOuBoleto,
  validarClienteParaEmissaoFiscal,
  vincularDadosFiscaisCliente,
} from "@/lib/metrikgraf/fiscal/repo";
import {
  darBaixaLancamentoOrg,
  estornarLancamentoOrg,
  listarFinanceiroOrg,
} from "@/lib/metrikgraf/financeiro/repo";
import {
  obterConfiguracoesGraficaOrg,
} from "@/lib/metrikgraf/configuracoes/repo";
import { registrarCompraOrg } from "@/lib/metrikgraf/estoque/repo";
import { importarLoteZeniteOrg } from "@/lib/metrikgraf/importador/repo";
import { loadOrcamentosContextoOrg } from "@/lib/metrikgraf/orcamentos/repo";
import {
  GET as getComprasRoute,
  POST as postComprasRoute,
} from "@/app/api/v1/mg/compras/route";
import {
  GET as getEstoqueRoute,
  POST as postEstoqueRoute,
} from "@/app/api/v1/mg/estoque/route";
import {
  GET as getConfiguracoesRoute,
  PUT as putConfiguracoesRoute,
} from "@/app/api/v1/mg/configuracoes/route";
import { POST as postEmitirFiscalRoute } from "@/app/api/v1/mg/fiscal/emitir/route";

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ORG_ID = "99999999-9999-4999-8999-999999999999";
const USER_ID = "22222222-2222-4222-8222-222222222222";
const CONTACT_PF_ID = "33333333-3333-4333-8333-333333333301";
const CONTACT_NO_DOC_ID = "33333333-3333-4333-8333-333333333302";
const COMPANY_PJ_ID = "44444444-4444-4444-8444-444444444401";
const OS_ID = "55555555-5555-4555-8555-555555555501";
const SUBSTRATO_ID = "66666666-6666-4666-8666-666666666601";
const FORN_ORG_A = "77777777-7777-4777-8777-777777777701";
const FORN_ORG_B = "77777777-7777-4777-8777-777777777702";

type Row = Record<string, unknown>;

function criarBancoEmMemoria(
  seed?: Partial<Record<string, Row[]>>,
  hooks?: {
    failTables?: Record<string, { code?: string; message: string }>;
    onSelect?: (table: string, columns: string) => void;
  },
) {
  let seqId = 1;
  const genUuid = (n: number) =>
    `aaaaaaaa-bbbb-4ccc-8ddd-${String(n).padStart(12, "0")}`;

  const tables: Record<string, Row[]> = {
    organizations: [
      {
        id: ORG_ID,
        display_name: "MetrikGraf Teste",
        legal_name: "MetrikGraf Indústria Gráfica Ltda",
        cnpj: "11.222.333/0001-81",
      },
    ],
    mg_integracoes: [
      {
        organization_id: ORG_ID,
        regime_tributario: "simples_nacional",
        cnae: "1813001",
        inscricao_municipal: "1029481",
        cep: "70843510",
        cidade: "Brasília",
        uf: "DF",
        email_comercial: "fiscal@grafica.com",
        fiscal_provedor: "sefaz_a1_direto",
        fiscal_ambiente: "homologacao",
        fiscal_api_token: "sk_live_fiscal_SECRET_123456",
        sefaz_uf: "DF",
        sefaz_serie_nfe: 1,
        sefaz_proximo_numero_nfe: 21,
        nfse_serie: "RPS",
        nfse_proximo_numero: 8,
        nfse_codigo_servico_padrao: "13.05",
        nfse_aliquota_iss_pct: 2,
        certificado_a1_nome: "a1.pfx",
        certificado_a1_validade: "2027-05-01",
        certificado_a1_base64: "BASE64_PFX_SUPER_SECRET",
        certificado_a1_senha_enc: "SENHA_PFX_SECRETA_999",
        boleto_provedor: "boleto_homologacao_local",
        boleto_ambiente: "homologacao",
        boleto_api_token: "tok_boleto_SECRET_789",
        boleto_client_id: "cid_inter_01",
        boleto_client_secret_enc: "csec_SECRET_000",
        boleto_mtls_cert_b64: "MTLS_CERT_SECRET",
        boleto_mtls_key_b64: "MTLS_KEY_SECRET",
        boleto_chave_pix: "11222333000181",
        boleto_multa_pct: 2,
        boleto_juros_mes_pct: 1,
        mapa_etapas_os: {},
      },
    ],
    mg_config_financeira: [
      {
        organization_id: ORG_ID,
        alerta_vencimento_dias: 3,
      },
    ],
    contacts: [
      {
        id: CONTACT_PF_ID,
        organization_id: ORG_ID,
        name: "João da Silva",
        display_name: "João da Silva",
        cpf_cnpj: "529.982.247-25",
        inscricao_estadual: null,
        inscricao_municipal: null,
        street: "Rua das Flores",
        number: "120",
        district: "Centro",
        city: "Brasília",
        state: "DF",
        zip_code: "70000000",
        is_merged_into: null,
      },
      {
        id: CONTACT_NO_DOC_ID,
        organization_id: ORG_ID,
        name: "Maria Sem Documento",
        display_name: "Maria Sem Documento",
        cpf_cnpj: null,
        inscricao_estadual: null,
        inscricao_municipal: null,
        is_merged_into: null,
      },
    ],
    companies: [
      {
        id: COMPANY_PJ_ID,
        organization_id: ORG_ID,
        legal_name: "Construtora Horizonte Ltda",
        trade_name: "Horizonte Engenharia",
        cnpj: "22.333.444/0001-81",
        normalized_cnpj: "22333444000181",
        cpf_cnpj: "22.333.444/0001-81",
        inscricao_estadual: "0738190200155",
        inscricao_municipal: "998877",
        street: "SIA Trecho 3",
        number: "1240",
        city: "Brasília",
        state: "DF",
        zip_code: "71200030",
      },
    ],
    company_people: [],
    crm_pipelines: [],
    crm_stages: [],
    mg_ordens_servico: [
      {
        id: OS_ID,
        organization_id: ORG_ID,
        numero_sequencial: 1090,
        codigo_exibicao: "OS-1090",
        contact_id: null,
        orcamento_id: null,
        cliente_snapshot_json: {
          clienteId: null,
          tipoPessoa: "PJ",
          grupoCliente: "empresa",
          nomeRazao: "Cliente Avulso Balcão",
          telefoneSolicitante: "(61) 98888-1111",
        },
        titulo_servico: "1.000 Folders A4",
        quantidade: 1000,
        unidade_comercial: "Un",
        valor_total: 1250,
        ativo: true,
      },
    ],
    mg_substratos: [
      {
        id: SUBSTRATO_ID,
        organization_id: ORG_ID,
        nome: "Papel Couché 170g (66x96)",
        categoria: "papeis",
        unidade_consumo: "folha",
        custo_unitario: 1.4,
        estoque_atual: 100,
        estoque_minimo: 20,
        regras_calculo_json: {},
        ativo: true,
      },
    ],
    mg_insumos_estoque: [],
    mg_retalhos_estoque: [],
    mg_fornecedores: [
      {
        id: FORN_ORG_A,
        organization_id: ORG_ID,
        nome_razao: "Distribuidora Papel DF",
        cpf_cnpj: "16.404.287/0001-55",
        ativo: true,
      },
      {
        id: FORN_ORG_B,
        organization_id: OTHER_ORG_ID,
        nome_razao: "Fornecedor Outro Tenant",
        cpf_cnpj: "33.444.555/0001-81",
        ativo: true,
      },
    ],
    mg_compras_pedidos: [],
    mg_compras_itens: [],
    mg_estoque_movimentacoes: [],
    mg_financeiro_lancamentos: [],
    mg_documentos_fiscais: [],
    mg_rkw_despesas_mensais: [],
    mg_rkw_centros_custo: [],
    mg_maquinas: [],
    mg_acabamentos: [],
    mg_formulas: [],
    mg_os_pagamentos: [],
    catalog_products: [],
    ...(seed ?? {}),
  };

  function makeChain(tableName: string) {
    const filters: Array<(row: Row) => boolean> = [];
    let op: "select" | "insert" | "update" | "upsert" | "delete" = "select";
    let payload: Row | Row[] | null = null;
    let conflictCol = "id";
    let singleMode: "none" | "single" | "maybeSingle" = "none";
    let limitCount: number | null = null;

    const matchRows = () =>
      (tables[tableName] ?? []).filter((r) => filters.every((fn) => fn(r)));

    const execute = async () => {
      const injectedErr = hooks?.failTables?.[tableName];
      if (injectedErr) {
        return { data: null, error: injectedErr };
      }
      const list = (tables[tableName] ??= []);

      if (op === "insert" && payload) {
        const items = Array.isArray(payload) ? payload : [payload];
        const inserted: Row[] = items.map((item) => {
          const row = {
            id: item.id ?? genUuid(seqId++),
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            ...item,
          };
          list.push(row);
          return row;
        });
        if (singleMode === "single" || singleMode === "maybeSingle") {
          return { data: inserted[0] ?? null, error: null };
        }
        return { data: inserted, error: null };
      }

      if (op === "upsert" && payload) {
        const items = Array.isArray(payload) ? payload : [payload];
        const result: Row[] = [];
        for (const item of items) {
          const idx = list.findIndex((r) => r[conflictCol] === item[conflictCol]);
          if (idx >= 0) {
            list[idx] = { ...list[idx], ...item, updated_at: new Date().toISOString() };
            result.push(list[idx]!);
          } else {
            const row = {
              id: item.id ?? genUuid(seqId++),
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              ...item,
            };
            list.push(row);
            result.push(row);
          }
        }
        if (singleMode === "single" || singleMode === "maybeSingle") {
          return { data: result[0] ?? null, error: null };
        }
        return { data: result, error: null };
      }

      if (op === "update" && payload && !Array.isArray(payload)) {
        const matched = matchRows();
        const updated = matched.map((row) => {
          Object.assign(row, payload);
          return row;
        });
        if (singleMode === "single" || singleMode === "maybeSingle") {
          return { data: updated[0] ?? null, error: null };
        }
        return { data: updated, error: null };
      }

      if (op === "delete") {
        const matched = new Set(matchRows());
        tables[tableName] = list.filter((r) => !matched.has(r));
        return { data: [...matched], error: null };
      }

      let res = matchRows();
      if (limitCount !== null) res = res.slice(0, limitCount);
      if (singleMode === "maybeSingle") return { data: res[0] ?? null, error: null };
      if (singleMode === "single") {
        return res[0]
          ? { data: res[0], error: null }
          : { data: null, error: { code: "PGRST116", message: "Not found" } };
      }
      return { data: res, error: null };
    };

    const chain: Record<string, unknown> = {
      select(columns = "*") {
        hooks?.onSelect?.(tableName, columns);
        return chain;
      },
      insert(data: Row | Row[]) {
        op = "insert";
        payload = data;
        return chain;
      },
      update(data: Row) {
        op = "update";
        payload = data;
        return chain;
      },
      upsert(data: Row | Row[], opts?: { onConflict?: string }) {
        op = "upsert";
        payload = data;
        conflictCol = opts?.onConflict ?? "id";
        return chain;
      },
      delete() {
        op = "delete";
        return chain;
      },
      eq(col: string, val: unknown) {
        filters.push((r) => r[col] === val);
        return chain;
      },
      is(col: string, val: unknown) {
        filters.push((r) => (r[col] ?? null) === val);
        return chain;
      },
      in(col: string, vals: unknown[]) {
        filters.push((r) => vals.includes(r[col]));
        return chain;
      },
      not(col: string, _op: string, val: unknown) {
        filters.push((r) => r[col] !== val && r[col] !== undefined);
        return chain;
      },
      order() {
        return chain;
      },
      limit(n: number) {
        limitCount = n;
        return chain;
      },
      maybeSingle() {
        singleMode = "maybeSingle";
        return execute();
      },
      single() {
        singleMode = "single";
        return execute();
      },
      then(resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) {
        return execute().then(resolve, reject);
      },
    };
    return chain;
  }

  return {
    tables,
    from: (table: string) => makeChain(table),
    rpc: async () => ({ data: null, error: null }),
  };
}

describe("Task 7 Guard — Trava Fiscal Cliente Avulso, Boleto PDF, Estoque/Compras & Hardening", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    hoisted.requireSupportWrite.mockResolvedValue(null);
    hoisted.requireRole.mockResolvedValue({
      ok: true,
      user: {
        id: USER_ID,
        email: "gerente@grafica.com",
        full_name: "Gerente Teste",
        idioma: "pt-BR",
        is_platform_admin: false,
        support: false,
      },
      org: { orgId: ORG_ID, name: "MetrikGraf Teste", role: "manager" },
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("1. validarClienteParaEmissaoFiscal recusa com 422 mg_cliente_fiscal_obrigatorio quando contactId é null ou falta CPF/CNPJ válido", async () => {
    const db = criarBancoEmMemoria();
    hoisted.createClient.mockResolvedValue(db);
    hoisted.createAdminClient.mockReturnValue(db);

    const avulsoRes = await validarClienteParaEmissaoFiscal(db as never, ORG_ID, {
      contactId: null,
    });
    expect(avulsoRes).toMatchObject({
      ok: false,
      code: "mg_cliente_fiscal_obrigatorio",
      missingContact: true,
      missingDocument: true,
    });

    const semDocRes = await validarClienteParaEmissaoFiscal(db as never, ORG_ID, {
      contactId: CONTACT_NO_DOC_ID,
    });
    expect(semDocRes).toMatchObject({
      ok: false,
      code: "mg_cliente_fiscal_obrigatorio",
      missingContact: false,
      missingDocument: true,
    });

    // POST /api/v1/mg/fiscal/emitir retorna 422 com code mg_cliente_fiscal_obrigatorio para O.S. com cliente avulso
    const routeRes = await postEmitirFiscalRoute(
      new NextRequest("http://localhost/api/v1/mg/fiscal/emitir", {
        method: "POST",
        body: JSON.stringify({
          tipo_documento: "nfe",
          os_id: OS_ID,
          valor_total: 1250,
          descricao_itens: "1.000 Folders A4",
        }),
      }),
    );
    expect(routeRes.status).toBe(422);
    const body = (await routeRes.json()) as {
      error: { code: string; details?: { missingContact?: boolean; missingDocument?: boolean } };
    };
    expect(body.error.code).toBe("mg_cliente_fiscal_obrigatorio");
    expect(body.error.details?.missingContact).toBe(true);
    expect(body.error.details?.missingDocument).toBe(true);
  });

  it("2. Autoriza emissão PF (contacts) e PJ (companies) válidos: gera chave NF-e 44 dígitos + XML v4.00 e Boleto 47 dígitos + Pix + conta a receber", async () => {
    const db = criarBancoEmMemoria();
    hoisted.createClient.mockResolvedValue(db);
    hoisted.createAdminClient.mockReturnValue(db);

    const pfCheck = await validarClienteParaEmissaoFiscal(db as never, ORG_ID, {
      contactId: CONTACT_PF_ID,
    });
    expect(pfCheck).toMatchObject({
      ok: true,
      tipoPessoa: "PF",
      documento: "529.982.247-25",
    });

    const pfEmit = await emitirDocumentoFiscalOuBoleto(db as never, db as never, ORG_ID, USER_ID, {
      tipo_documento: "nfe",
      contact_id: CONTACT_PF_ID,
      valor_total: 890,
      descricao_itens: "Cartões de Visita PF",
      emitido_por: "Gerente Teste",
    });
    expect(pfEmit.documento.chave_acesso).toMatch(/^\d{44}$/);
    expect(pfEmit.documento.xml_conteudo).toContain("<CPF>52998224725</CPF>");
    expect(pfEmit.documento.xml_conteudo).toContain('versao="4.00"');
    expect(db.tables.mg_documentos_fiscais).toHaveLength(1);
    expect(db.tables.mg_integracoes?.[0]?.sefaz_proximo_numero_nfe).toBe(22);

    const pjCheck = await validarClienteParaEmissaoFiscal(db as never, ORG_ID, {
      contactId: null,
      companyId: COMPANY_PJ_ID,
    });
    expect(pjCheck).toMatchObject({
      ok: true,
      tipoPessoa: "PJ",
      documento: "22.333.444/0001-81",
    });

    const pjBoleto = await emitirDocumentoFiscalOuBoleto(
      db as never,
      db as never,
      ORG_ID,
      USER_ID,
      {
        tipo_documento: "boleto",
        company_id: COMPANY_PJ_ID,
        os_id: OS_ID,
        os_codigo: "OS-1090",
        valor_total: 1250,
        data_vencimento: "2026-12-20",
        descricao_itens: "Saldo OS-1090",
        emitido_por: "Gerente Teste",
      },
    );
    expect(pjBoleto.documento.linha_digitavel?.replace(/\D/g, "")).toMatch(/^\d{47}$/);
    expect(pjBoleto.documento.pix_copia_cola).toContain("11222333000181");
    expect(db.tables.mg_financeiro_lancamentos).toHaveLength(1);
    expect(db.tables.mg_financeiro_lancamentos?.[0]?.tipo).toBe("receber");
    expect(pjBoleto.documento.financeiro_lancamento_id).toBe(
      db.tables.mg_financeiro_lancamentos?.[0]?.id,
    );
  });

  it("3. parseBoletoText extrai valor + vencimento pós-22/02/2025 e classifyVencimentoStatus usa data local do calendário", () => {
    const raw = `
      BANCO INTER S.A. 077-9
      07791.23454 00001.234566 00000.000018 1 16540000148950
      Beneficiário: Papelaria Atacado Ltda
      CNPJ: 16.404.287/0001-55
      Vencimento: 08/12/2026
      Valor do Documento: R$ 1.489,50
    `;
    const parsed = parseBoletoText(raw, new Date("2026-11-28T12:00:00Z"));
    expect(parsed.confianca).toBe("alta");
    expect(parsed.valor).toBe(1489.5);
    expect(parsed.dataVencimento).toBe("2026-12-08");

    // 23:30 no calendário local de 08/12/2026 ainda é "vence_hoje"
    const lateLocal = new Date(2026, 11, 8, 23, 30, 0);
    expect(classifyVencimentoStatus("2026-12-08", "pendente", 3, lateLocal).nivel).toBe(
      "vence_hoje",
    );
  });

  it("4. Entrada de compra (registrarCompraOrg) atualiza saldo e custo do substrato + gera conta a pagar em mg_financeiro_lancamentos", async () => {
    const db = criarBancoEmMemoria();

    const compra = await registrarCompraOrg(db as never, ORG_ID, USER_ID, {
      fornecedor_id: FORN_ORG_A,
      fornecedor_nome: "Distribuidora Papel DF",
      numero_nf: "NF-9871",
      atualizar_custo: true,
      gerar_conta_pagar: true,
      data_vencimento: "2026-12-28",
      itens: [
        {
          entidade_tipo: "substrato",
          entidade_id: SUBSTRATO_ID,
          descricao: "Papel Couché 170g (66x96)",
          unidade: "folha",
          quantidade: 500,
          custo_unitario: 1.65,
        },
      ],
    });

    expect(compra.valor_total).toBe(825);
    expect(db.tables.mg_substratos?.[0]?.estoque_atual).toBe(600);
    expect(db.tables.mg_substratos?.[0]?.custo_unitario).toBe(1.65);
    expect(db.tables.mg_estoque_movimentacoes).toHaveLength(1);
    expect(db.tables.mg_estoque_movimentacoes?.[0]?.tipo).toBe("entrada_compra");
    expect(db.tables.mg_financeiro_lancamentos).toHaveLength(1);
    expect(db.tables.mg_financeiro_lancamentos?.[0]).toMatchObject({
      tipo: "pagar",
      origem: "compra",
      valor_bruto: 825,
      fornecedor_id: FORN_ORG_A,
    });
  });

  it("5. mg_integracoes hardening: GET /api/v1/mg/configuracoes nunca retorna tokens em texto puro e migration 9265 revoga authenticated", async () => {
    const db = criarBancoEmMemoria();
    hoisted.createClient.mockResolvedValue(db);
    hoisted.createAdminClient.mockReturnValue(db);

    const res = await getConfiguracoesRoute();
    expect(res.status).toBe(200);
    const jsonText = JSON.stringify(await res.json());

    expect(jsonText).not.toContain("sk_live_fiscal_SECRET_123456");
    expect(jsonText).not.toContain("SENHA_PFX_SECRETA_999");
    expect(jsonText).not.toContain("tok_boleto_SECRET_789");
    expect(jsonText).not.toContain("csec_SECRET_000");
    expect(jsonText).not.toContain("MTLS_KEY_SECRET");
    expect(jsonText).not.toContain("MTLS_CERT_SECRET");
    expect(jsonText).not.toContain("BASE64_PFX_SUPER_SECRET");
    expect(jsonText).toContain('"hasFiscalApiToken":true');
    expect(jsonText).toContain('"hasBoletoApiToken":true');
    expect(jsonText).toContain('"hasBoletoClientSecret":true');
    expect(jsonText).toContain('"hasCertificadoA1Senha":true');

    const sql9265Path = join(
      process.cwd(),
      "supabase",
      "migrations",
      "20261129000500_9265_mg_integracoes_service_role_hardening.sql",
    );
    expect(existsSync(sql9265Path)).toBe(true);
    const sql9265 = readFileSync(sql9265Path, "utf8");
    expect(sql9265).toMatch(/^-- manifest:\s+\S.+/m);
    expect(sql9265).toMatch(/revoke\s+all\s+on\s+table\s+public\.mg_integracoes\s+from\s+authenticated/i);
    expect(sql9265).toMatch(/drop\s+policy\s+if\s+exists\s+tenant_isolation_mg_integracoes_all\s+on\s+public\.mg_integracoes/i);
  });

  it("6. importarLoteZeniteOrg rejeita fornecedor_padrao_id de outra organização (404)", async () => {
    const db = criarBancoEmMemoria();
    await expect(
      importarLoteZeniteOrg(db as never, ORG_ID, {
        machines: [],
        substrates: [],
        finishes: [],
        insumos: [
          {
            codigo: "INS-EXT",
            nome: "Insumo Invasor",
            categoria: "almoxarifado",
            unidade: "un",
            estoque_atual: 10,
            estoque_minimo: 2,
            custo_unitario: 5,
            fornecedor_padrao_id: FORN_ORG_B,
            origem_importacao: "zenite_csv",
            ativo: true,
          },
        ],
      }),
    ).rejects.toMatchObject({
      status: 404,
      code: "not_found",
    });
    expect(db.tables.mg_insumos_estoque).toHaveLength(0);
  });

  it("7. Telas Task 7 usam apiClient sem raw fetch/json.ok/pt-BR fixo e conectam FiscalClienteLinkModal + guard manager+", () => {
    const uiFiles = [
      "components/metrikgraf/estoque/EstoqueWorkspaceView.tsx",
      "components/metrikgraf/compras/ComprasWorkspaceView.tsx",
      "components/metrikgraf/financeiro/FinanceiroWorkspaceView.tsx",
      "components/metrikgraf/configuracoes/FiscalSettingsView.tsx",
      "components/metrikgraf/fiscal/FiscalClienteLinkModal.tsx",
      "components/metrikgraf/fiscal/FiscalDocumentoA4Modal.tsx",
      "components/metrikgraf/ordens-servico/OsWorkspaceView.tsx",
      "app/app/producao/_client.tsx",
    ];

    for (const relPath of uiFiles) {
      const code = readFileSync(join(process.cwd(), relPath), "utf8");
      expect(code, `${relPath} não pode usar fetch() cru`).not.toMatch(/\bfetch\s*\(/);
      expect(code, `${relPath} não pode checar json.ok`).not.toContain("json.ok");
      expect(code, `${relPath} não pode fixar toLocaleDateString("pt-BR")`).not.toMatch(
        /toLocaleDateString\(["']pt-BR["']/,
      );
      expect(code, `${relPath} deve usar useT/useTagDeIdioma/apiClient`).toMatch(
        /useT|apiClient/,
      );
    }

    const finView = readFileSync(
      join(process.cwd(), "components/metrikgraf/financeiro/FinanceiroWorkspaceView.tsx"),
      "utf8",
    );
    expect(finView).toContain("mg_cliente_fiscal_obrigatorio");
    expect(finView).toContain("FiscalClienteLinkModal");
    expect(finView).toContain("FiscalDocumentoA4Modal");
    expect(finView).toContain("calcularMetricasFinanceiras");

    const prodClient = readFileSync(join(process.cwd(), "app/app/producao/_client.tsx"), "utf8");
    expect(prodClient).toContain("mg_cliente_fiscal_obrigatorio");
    expect(prodClient).toContain("FiscalClienteLinkModal");
    expect(prodClient).toContain("FiscalDocumentoA4Modal");

    const finPage = readFileSync(join(process.cwd(), "app/app/financeiro/page.tsx"), "utf8");
    expect(finPage).toMatch(/roleAtLeast\(activeOrg\.role,\s*["']manager["']\)/);

    const fiscalSettingsPage = readFileSync(
      join(process.cwd(), "app/app/settings/fiscal/page.tsx"),
      "utf8",
    );
    expect(fiscalSettingsPage).toMatch(/roleAtLeast\(activeOrg\.role,\s*["']manager["']\)/);
  });

  it("8. [Finding 1 - Regra 4a] Compras e Estoque ocultam custos (incluindo variacoes_extras[].custoUnitario) e bloqueiam escrita de custos/NF por agent", async () => {
    const compraId = "88888888-8888-4888-8888-888888888801";
    const db = criarBancoEmMemoria({
      mg_substratos: [
        {
          id: SUBSTRATO_ID,
          organization_id: ORG_ID,
          nome: "Couché 170g",
          categoria: "papeis",
          unidade_consumo: "folha",
          custo_unitario: 2.75,
          estoque_atual: 100,
          estoque_minimo: 10,
          regras_calculo_json: {
            variacoes_extras: [
              { id: "var-1", nome: "Fosco", custoUnitario: 3.9, estoqueAtual: 40 },
            ],
          },
          ativo: true,
        },
      ],
      mg_insumos_estoque: [
        {
          id: "88888888-8888-4888-8888-888888888802",
          organization_id: ORG_ID,
          codigo: "INS-01",
          nome: "Ilhós",
          categoria: "almoxarifado",
          unidade: "un",
          estoque_atual: 50,
          estoque_minimo: 10,
          custo_unitario: 12.5,
          ativo: true,
        },
      ],
      mg_compras_pedidos: [
        {
          id: compraId,
          organization_id: ORG_ID,
          numero_pedido: "CP-100",
          fornecedor_id: FORN_ORG_A,
          fornecedor_nome: "Distribuidora Papel DF",
          numero_nf: "NF-100",
          data_emissao: "2026-11-20",
          valor_total: 950,
          status: "recebido",
          atualizou_custo_substrato: true,
          gerou_conta_pagar: true,
        },
      ],
      mg_compras_itens: [
        {
          id: "88888888-8888-4888-8888-888888888803",
          organization_id: ORG_ID,
          compra_id: compraId,
          entidade_tipo: "substrato",
          entidade_id: SUBSTRATO_ID,
          descricao: "Couché 170g",
          unidade: "folha",
          quantidade: 100,
          custo_unitario: 9.5,
          subtotal: 950,
        },
      ],
      mg_estoque_movimentacoes: [
        {
          id: "88888888-8888-4888-8888-888888888804",
          organization_id: ORG_ID,
          entidade_tipo: "substrato",
          entidade_id: SUBSTRATO_ID,
          item_nome: "Couché 170g",
          tipo: "ajuste_manual",
          quantidade: 10,
          custo_unitario: 2.75,
          usuario_nome: "Operador",
        },
      ],
    });
    hoisted.createClient.mockResolvedValue(db);
    hoisted.createAdminClient.mockReturnValue(db);

    hoisted.requireRole.mockImplementation(async (minRole: string) => {
      if (minRole === "manager" || minRole === "admin") {
        return {
          ok: false,
          response: NextResponse.json({ error: { code: "forbidden" } }, { status: 403 }),
        };
      }
      return {
        ok: true,
        user: {
          id: USER_ID,
          email: "operador@grafica.com",
          full_name: "Operador Teste",
          idioma: "pt-BR",
          is_platform_admin: false,
          support: false,
        },
        org: { orgId: ORG_ID, name: "MetrikGraf Teste", role: "agent" },
      };
    });

    // GET /api/v1/mg/compras zera custos de compras, itens, insumos e variacoes_extras
    const comprasRes = await getComprasRoute();
    expect(comprasRes.status).toBe(200);
    const comprasBody = (await comprasRes.json()) as {
      data: {
        podeVerCustos: boolean;
        compras: Array<{ valor_total: number; itens: Array<{ custo_unitario: number; subtotal: number }> }>;
        insumos: Array<{ custo_unitario: number }>;
        substrates: Array<{ custo_unitario: number; regras_calculo_json: { variacoes_extras: Array<{ custoUnitario: number }> } }>;
      };
    };
    expect(comprasBody.data.podeVerCustos).toBe(false);
    expect(comprasBody.data.compras[0]?.valor_total).toBe(0);
    expect(comprasBody.data.compras[0]?.itens[0]?.custo_unitario).toBe(0);
    expect(comprasBody.data.compras[0]?.itens[0]?.subtotal).toBe(0);
    expect(comprasBody.data.insumos[0]?.custo_unitario).toBe(0);
    expect(comprasBody.data.substrates[0]?.custo_unitario).toBe(0);
    expect(comprasBody.data.substrates[0]?.regras_calculo_json.variacoes_extras[0]?.custoUnitario).toBe(0);

    // POST /api/v1/mg/compras registrar_compra bloqueado para agent (403)
    const denyCompraRes = await postComprasRoute(
      new NextRequest("http://localhost/api/v1/mg/compras", {
        method: "POST",
        body: JSON.stringify({
          action: "registrar_compra",
          data: {
            itens: [{ entidade_tipo: "substrato", entidade_id: SUBSTRATO_ID, descricao: "X", quantidade: 10, custo_unitario: 9 }],
          },
        }),
      }),
    );
    expect(denyCompraRes.status).toBe(403);

    // GET /api/v1/mg/estoque zera custos de insumos, movimentacoes e variacoes_extras
    const estRes = await getEstoqueRoute();
    expect(estRes.status).toBe(200);
    const estBody = (await estRes.json()) as {
      data: {
        podeVerCustos: boolean;
        insumos: Array<{ custo_unitario: number }>;
        movimentacoes: Array<{ custo_unitario: number }>;
        substrates: Array<{ custo_unitario: number; regras_calculo_json: { variacoes_extras: Array<{ custoUnitario: number }> } }>;
      };
    };
    expect(estBody.data.podeVerCustos).toBe(false);
    expect(estBody.data.insumos[0]?.custo_unitario).toBe(0);
    expect(estBody.data.movimentacoes[0]?.custo_unitario).toBe(0);
    expect(estBody.data.substrates[0]?.regras_calculo_json.variacoes_extras[0]?.custoUnitario).toBe(0);

    // POST /api/v1/mg/estoque create_insumo por agent sanitiza custo_unitario para 0 no banco e resposta
    const createInsRes = await postEstoqueRoute(
      new NextRequest("http://localhost/api/v1/mg/estoque", {
        method: "POST",
        body: JSON.stringify({
          action: "create_insumo",
          data: {
            codigo: "INS-AGENT",
            nome: "Cola Fria",
            categoria: "almoxarifado",
            unidade: "un",
            estoque_atual: 5,
            estoque_minimo: 1,
            custo_unitario: 99.9,
          },
        }),
      }),
    );
    expect(createInsRes.status).toBe(201);
    const createdIns = (await createInsRes.json()) as { data: { custo_unitario: number } };
    expect(createdIns.data.custo_unitario).toBe(0);
    const savedAgentIns = db.tables.mg_insumos_estoque?.find((r) => r.codigo === "INS-AGENT");
    expect(savedAgentIns?.custo_unitario).toBe(0);

    // POST /api/v1/mg/estoque adjust_stock por agent zera movimentacao.custo_unitario na resposta sem alterar custo no banco
    const adjRes = await postEstoqueRoute(
      new NextRequest("http://localhost/api/v1/mg/estoque", {
        method: "POST",
        body: JSON.stringify({
          action: "adjust_stock",
          data: { entidade_tipo: "substrato", entidade_id: SUBSTRATO_ID, delta: 5, custo_unitario: 999 },
        }),
      }),
    );
    expect(adjRes.status).toBe(200);
    const adjBody = (await adjRes.json()) as { data: { estoque_atual: number; movimentacao: { custo_unitario: number } } };
    expect(adjBody.data.estoque_atual).toBe(105);
    expect(adjBody.data.movimentacao.custo_unitario).toBe(0);
    expect(db.tables.mg_substratos?.[0]?.custo_unitario).toBe(2.75);

    const comprasViewCode = readFileSync(
      join(process.cwd(), "components/metrikgraf/compras/ComprasWorkspaceView.tsx"),
      "utf8",
    );
    expect(comprasViewCode).not.toContain("custo_unitario: 1.5");
    expect(comprasViewCode).toContain("Entrada de Nota Fiscal & Custos Restrita");
  });

  it("9. [Finding 2 - Ruling 4] Erros Supabase são propagados em company_people, companies, mg_fornecedores e orcamentos", async () => {
    const contactPersonId = "33333333-3333-4333-8333-333333333399";
    const dbCpErr = criarBancoEmMemoria(
      {
        contacts: [
          {
            id: CONTACT_NO_DOC_ID,
            organization_id: ORG_ID,
            person_id: contactPersonId,
            name: "Contato Empresa",
            cpf_cnpj: null,
            is_merged_into: null,
          },
        ],
      },
      { failTables: { company_people: { message: "db timeout company_people" } } },
    );
    await expect(
      validarClienteParaEmissaoFiscal(dbCpErr as never, ORG_ID, { contactId: CONTACT_NO_DOC_ID }),
    ).rejects.toMatchObject({ status: 500 });

    const dbCompErr = criarBancoEmMemoria(
      {},
      { failTables: { companies: { message: "db error companies" } } },
    );
    await expect(
      vincularDadosFiscaisCliente(dbCompErr as never, ORG_ID, USER_ID, {
        tipoPessoa: "PJ",
        nomeRazao: "Gráfica Alfa Ltda",
        cpfCnpj: "12.ABC.345/01DE-35",
      }),
    ).rejects.toMatchObject({ status: 500 });

    const dbFornErr = criarBancoEmMemoria(
      {},
      { failTables: { mg_fornecedores: { message: "db error mg_fornecedores" } } },
    );
    await expect(
      registrarCompraOrg(dbFornErr as never, ORG_ID, USER_ID, {
        fornecedor_id: FORN_ORG_A,
        itens: [{ entidade_tipo: "substrato", descricao: "Papel", quantidade: 10, custo_unitario: 1 }],
      }),
    ).rejects.toMatchObject({ status: 500 });

    const dbOrcErr = criarBancoEmMemoria(
      {},
      { failTables: { mg_integracoes: { message: "db error mg_integracoes" } } },
    );
    hoisted.createAdminClient.mockReturnValue(dbOrcErr);
    await expect(loadOrcamentosContextoOrg(dbOrcErr as never, ORG_ID)).rejects.toMatchObject({
      status: 500,
    });
  });

  it("10. [Finding 3] vincularDadosFiscaisCliente e FiscalClienteLinkModal validam CNPJ alfanumérico consistentemente", async () => {
    const db = criarBancoEmMemoria();
    const res = await vincularDadosFiscaisCliente(db as never, ORG_ID, USER_ID, {
      tipoPessoa: "PJ",
      osId: OS_ID,
      nomeRazao: "Empresa Alfanumérica S/A",
      cpfCnpj: "12.abc.345/01de-35",
    });
    expect(res.tipoPessoa).toBe("PJ");
    expect(res.cpfCnpj).toBe("12.ABC.345/01DE-35");
    expect(db.tables.companies?.find((c) => c.normalized_cnpj === "12ABC34501DE35")).toBeTruthy();

    await expect(
      vincularDadosFiscaisCliente(db as never, ORG_ID, USER_ID, {
        tipoPessoa: "PJ",
        nomeRazao: "Empresa Inválida",
        cpfCnpj: "12.ABC.345/01DE-99",
      }),
    ).rejects.toMatchObject({ status: 422, code: "validation_failed" });

    const modalCode = readFileSync(
      join(process.cwd(), "components/metrikgraf/fiscal/FiscalClienteLinkModal.tsx"),
      "utf8",
    );
    expect(modalCode).toContain("normalizeCnpj");
    expect(modalCode).toContain("isValidCpfDigits");
  });

  it("11. [Finding 4] Contato excluído/stale ou fundido (is_merged_into) retorna 422 mg_cliente_fiscal_obrigatorio com contactId: null e bloqueia update em fundido", async () => {
    const deletedContactId = "33333333-3333-4333-8333-333333333377";
    const mergedContactId = "33333333-3333-4333-8333-333333333388";
    const db = criarBancoEmMemoria({
      contacts: [
        {
          id: mergedContactId,
          organization_id: ORG_ID,
          name: "Contato Fundido",
          cpf_cnpj: "529.982.247-25",
          is_merged_into: CONTACT_PF_ID,
        },
        {
          id: CONTACT_PF_ID,
          organization_id: ORG_ID,
          name: "João da Silva",
          cpf_cnpj: "529.982.247-25",
          is_merged_into: null,
        },
      ],
    });
    hoisted.createClient.mockResolvedValue(db);
    hoisted.createAdminClient.mockReturnValue(db);

    // Contato excluído/stale não pode dar 404 — deve retornar 422 mg_cliente_fiscal_obrigatorio com contactId: null
    const staleRes = await postEmitirFiscalRoute(
      new NextRequest("http://localhost/api/v1/mg/fiscal/emitir", {
        method: "POST",
        body: JSON.stringify({
          tipo_documento: "nfe",
          contact_id: deletedContactId,
          valor_total: 250,
          descricao_itens: "Folders",
        }),
      }),
    );
    expect(staleRes.status).toBe(422);
    const staleBody = (await staleRes.json()) as {
      error: { code: string; details?: { missingContact?: boolean; contactId?: string | null } };
    };
    expect(staleBody.error.code).toBe("mg_cliente_fiscal_obrigatorio");
    expect(staleBody.error.details?.missingContact).toBe(true);
    expect(staleBody.error.details?.contactId).toBeNull();

    // Contato fundido (is_merged_into != null) também retorna 422 com missingContact: true e contactId: null
    const mergedRes = await postEmitirFiscalRoute(
      new NextRequest("http://localhost/api/v1/mg/fiscal/emitir", {
        method: "POST",
        body: JSON.stringify({
          tipo_documento: "nfe",
          contact_id: mergedContactId,
          valor_total: 250,
          descricao_itens: "Folders",
        }),
      }),
    );
    expect(mergedRes.status).toBe(422);
    const mergedBody = (await mergedRes.json()) as {
      error: { code: string; details?: { missingContact?: boolean; contactId?: string | null } };
    };
    expect(mergedBody.error.code).toBe("mg_cliente_fiscal_obrigatorio");
    expect(mergedBody.error.details?.missingContact).toBe(true);
    expect(mergedBody.error.details?.contactId).toBeNull();

    // vincularDadosFiscaisCliente recusa atualizar um contato fundido (is_merged_into != null)
    await expect(
      vincularDadosFiscaisCliente(db as never, ORG_ID, USER_ID, {
        tipoPessoa: "PF",
        contactId: mergedContactId,
        nomeRazao: "Tentativa Fundido",
        cpfCnpj: "529.982.247-25",
      }),
    ).rejects.toMatchObject({ status: 404, code: "not_found" });
  });

  it("12. [Finding 5] inscricaoEstadual e enderecoCompleto são persistidos em mg_integracoes, exibidos na UI e usados na emissão fiscal", async () => {
    const db = criarBancoEmMemoria();
    hoisted.createClient.mockResolvedValue(db);
    hoisted.createAdminClient.mockReturnValue(db);

    const putRes = await putConfiguracoesRoute(
      new NextRequest("http://localhost/api/v1/mg/configuracoes", {
        method: "PUT",
        body: JSON.stringify({
          empresa: {
            inscricaoEstadual: "0738190200999",
            enderecoCompleto: "SIG Quadra 4 Lote 120 — Brasília/DF",
          },
        }),
      }),
    );
    expect(putRes.status).toBe(200);
    const putBody = (await putRes.json()) as {
      data: { empresa: { inscricaoEstadual: string; enderecoCompleto: string } };
    };
    expect(putBody.data.empresa.inscricaoEstadual).toBe("0738190200999");
    expect(putBody.data.empresa.enderecoCompleto).toBe("SIG Quadra 4 Lote 120 — Brasília/DF");

    const loaded = await obterConfiguracoesGraficaOrg(db as never, ORG_ID);
    expect(loaded.empresa.inscricaoEstadual).toBe("0738190200999");
    expect(loaded.empresa.enderecoCompleto).toBe("SIG Quadra 4 Lote 120 — Brasília/DF");

    const emitRes = await emitirDocumentoFiscalOuBoleto(db as never, db as never, ORG_ID, USER_ID, {
      tipo_documento: "nfe",
      contact_id: CONTACT_PF_ID,
      valor_total: 400,
      descricao_itens: "Impressos Gerais",
    });
    expect(emitRes.documento.xml_conteudo).toContain("<IE>0738190200999</IE>");

    const settingsCode = readFileSync(
      join(process.cwd(), "components/metrikgraf/configuracoes/FiscalSettingsView.tsx"),
      "utf8",
    );
    expect(settingsCode).toContain("empresa.inscricaoEstadual");
    expect(settingsCode).toContain("empresa.enderecoCompleto");

    const sql9265 = readFileSync(
      join(
        process.cwd(),
        "supabase/migrations/20261129000500_9265_mg_integracoes_service_role_hardening.sql",
      ),
      "utf8",
    );
    expect(sql9265).toMatch(/add\s+column\s+if\s+not\s+exists\s+inscricao_estadual\s+text/i);
    expect(sql9265).toMatch(/add\s+column\s+if\s+not\s+exists\s+endereco_completo\s+text/i);
  });

  it("13. [Finding 6] listarFinanceiroOrg exclui pdf_base64 e baixa/estorno rejeitam status === 'cancelado' com 422", async () => {
    const canceladoId = "99999999-9999-4999-8999-999999999901";
    const selectColsByTable: Record<string, string[]> = {};
    const db = criarBancoEmMemoria(
      {
        mg_financeiro_lancamentos: [
          {
            id: canceladoId,
            organization_id: ORG_ID,
            tipo: "receber",
            origem: "manual",
            descricao: "Título Cancelado",
            valor_bruto: 200,
            taxa_pct: 0,
            valor_liquido: 200,
            data_emissao: "2026-11-01",
            data_vencimento: "2026-11-15",
            status: "cancelado",
            pdf_base64: "JVBERi0xLjQK...",
          },
        ],
      },
      {
        onSelect(table, columns) {
          (selectColsByTable[table] ??= []).push(columns);
        },
      },
    );

    const listRes = await listarFinanceiroOrg(db as never, ORG_ID);
    expect(listRes.lancamentos).toHaveLength(1);
    const finSelects = selectColsByTable.mg_financeiro_lancamentos ?? [];
    expect(finSelects.length).toBeGreaterThan(0);
    for (const cols of finSelects) {
      expect(cols).not.toBe("*");
      expect(cols).not.toContain("pdf_base64");
    }

    await expect(
      darBaixaLancamentoOrg(db as never, ORG_ID, USER_ID, canceladoId),
    ).rejects.toMatchObject({ status: 422, code: "validation_failed" });

    await expect(
      estornarLancamentoOrg(db as never, ORG_ID, USER_ID, canceladoId),
    ).rejects.toMatchObject({ status: 422, code: "validation_failed" });
  });
});
