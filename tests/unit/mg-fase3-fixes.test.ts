import fs from "node:fs";
import path from "node:path";
import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import ts from "typescript";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireRole } from "@/lib/auth/require-role";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  createFinishDefaults,
  createMachineDefaultsForFamily,
  type MachineRecord,
} from "@/lib/metrikgraf/cadastros/defaults";
import {
  RepoError,
  salvarAcabamentoOrg,
  salvarMaquinaOrg,
} from "@/lib/metrikgraf/cadastros/repo";
import { salvarDespesaRkwOrg, vincularMaquinaRkwOrg } from "@/lib/metrikgraf/rkw/repo";
import { GET as onboardingGet } from "@/app/api/v1/mg/onboarding/route";
import { FichaMaquina } from "@/components/metrikgraf/cadastros/FichaMaquina";

vi.mock("@/lib/auth/require-role", () => ({ requireRole: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/impersonate/support", () => ({ requireSupportWrite: vi.fn(async () => null) }));
vi.mock("@/hooks/i18n/useT", () => ({ useT: () => (key: string) => key }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";
const USER_ID = "33333333-3333-4333-8333-333333333333";
const MAQ_ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const MAQ_ORG_B = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";
const CENTRO_ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2";
const FORMULA_ORG_B = "cccccccc-cccc-4ccc-8ccc-ccccccccccc2";

type FakeDbTable = Array<Record<string, unknown>>;

function createMockSupabase(
  tables: Record<string, FakeDbTable>,
  tableErrors: Record<string, { message: string; code?: string }> = {},
) {
  const writes: Array<{ table: string; op: "insert" | "update"; payload: unknown }> = [];

  const makeBuilder = (table: string) => {
    const filters: Array<{ op: "eq"; col: string; val: unknown }> = [];
    let pendingWrite: { op: "insert" | "update"; payload: unknown } | null = null;
    let isHead = false;
    let singleMode: "none" | "single" | "maybeSingle" = "none";

    const execute = async (): Promise<{
      data: unknown;
      count: number | null;
      error: { message: string; code?: string } | null;
    }> => {
      const injectedErr = tableErrors[table];
      if (injectedErr) {
        return { data: null, count: null, error: injectedErr };
      }
      if (pendingWrite) {
        writes.push({ table, op: pendingWrite.op, payload: pendingWrite.payload });
        const insertedRow = {
          id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
          ...(pendingWrite.payload as Record<string, unknown>),
        };
        return { data: insertedRow, count: null, error: null };
      }
      const rows = (tables[table] ?? []).filter((row) =>
        filters.every((f) => row[f.col] === f.val),
      );
      if (isHead) {
        return { data: null, count: rows.length, error: null };
      }
      if (singleMode === "maybeSingle") {
        return { data: rows[0] ?? null, count: null, error: null };
      }
      if (singleMode === "single") {
        return rows[0]
          ? { data: rows[0], count: null, error: null }
          : { data: null, count: null, error: { message: "Row not found", code: "PGRST116" } };
      }
      return { data: rows, count: rows.length, error: null };
    };

    const chain: Record<string, unknown> = {
      select(_cols?: string, opts?: { count?: string; head?: boolean }) {
        if (opts?.head) isHead = true;
        return chain;
      },
      insert(payload: unknown) {
        pendingWrite = { op: "insert", payload };
        return chain;
      },
      update(payload: unknown) {
        pendingWrite = { op: "update", payload };
        return chain;
      },
      eq(col: string, val: unknown) {
        filters.push({ op: "eq", col, val });
        return chain;
      },
      not() {
        return chain;
      },
      order() {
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
      then(onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) {
        return execute().then(onFulfilled, onRejected);
      },
    };
    return chain;
  };

  return {
    writes,
    client: {
      from(table: string) {
        return makeBuilder(table);
      },
    } as unknown as SupabaseClient,
  };
}

function makeBaseTables(): Record<string, FakeDbTable> {
  return {
    mg_rkw_centros_custo: [
      {
        id: CENTRO_ORG_B,
        organization_id: ORG_B,
        codigo: "CC-B",
        nome: "Centro Estrangeiro B",
        custo_hora_rkw_calculado: 150,
      },
    ],
    mg_maquinas: [
      {
        ...createMachineDefaultsForFamily("digital_folha"),
        id: MAQ_ORG_A,
        organization_id: ORG_A,
        nome: "Máquina Org A",
        rkw_centro_custo_id: null,
        custo_hora_rkw_manual: null,
        custo_hora_rkw_efetivo: 45,
        custo_insumo_json: {},
        parametros_especificos_json: {},
        ativo: true,
      },
      {
        ...createMachineDefaultsForFamily("digital_folha"),
        id: MAQ_ORG_B,
        organization_id: ORG_B,
        nome: "Máquina Estrangeira B",
        rkw_centro_custo_id: null,
        custo_hora_rkw_manual: null,
        custo_hora_rkw_efetivo: 80,
        custo_insumo_json: {},
        parametros_especificos_json: {},
        ativo: true,
      },
    ],
    mg_formulas: [
      {
        id: FORMULA_ORG_B,
        organization_id: ORG_B,
        codigo: "FRM-B",
        nome: "Fórmula Estrangeira B",
      },
    ],
  };
}

describe("Fix Round 1 — Segurança multi-tenant, envelope apiClient e RKW", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  describe("Isolamento de FKs cross-tenant nos repositórios mg_*", () => {
    it("salvarMaquinaOrg recusa rkw_centro_custo_id pertencente a outra organização", async () => {
      const { client, writes } = createMockSupabase(makeBaseTables());
      const maq = createMachineDefaultsForFamily("digital_folha");

      await expect(
        salvarMaquinaOrg(client, ORG_A, {
          ...maq,
          rkw_centro_custo_id: CENTRO_ORG_B,
        }),
      ).rejects.toMatchObject({ name: "RepoError", status: 404 });

      expect(writes).toHaveLength(0);
    });

    it("salvarAcabamentoOrg recusa maquina_id e formula_id pertencentes a outra organização", async () => {
      const baseAcab = createFinishDefaults("corte_dobra_vinco");

      const { client: clientMaq, writes: writesMaq } = createMockSupabase(makeBaseTables());
      await expect(
        salvarAcabamentoOrg(clientMaq, ORG_A, {
          ...baseAcab,
          maquina_id: MAQ_ORG_B,
          formula_id: null,
        }),
      ).rejects.toBeInstanceOf(RepoError);
      expect(writesMaq).toHaveLength(0);

      const { client: clientFrm, writes: writesFrm } = createMockSupabase(makeBaseTables());
      await expect(
        salvarAcabamentoOrg(clientFrm, ORG_A, {
          ...baseAcab,
          maquina_id: null,
          formula_id: FORMULA_ORG_B,
        }),
      ).rejects.toBeInstanceOf(RepoError);
      expect(writesFrm).toHaveLength(0);
    });

    it("salvarDespesaRkwOrg recusa centro_custo_id pertencente a outra organização", async () => {
      const { client, writes } = createMockSupabase(makeBaseTables());

      await expect(
        salvarDespesaRkwOrg(client, ORG_A, {
          centro_custo_id: CENTRO_ORG_B,
          categoria: "Energia Elétrica",
          descricao: "Energia",
          valor_mensal: 1200,
          criterio_rateio: "kwh",
          ratear_entre_produtivos: false,
          ativo: true,
        }),
      ).rejects.toMatchObject({ name: "RepoError", status: 404 });

      expect(writes).toHaveLength(0);
    });

    it("vincularMaquinaRkwOrg recusa rkw_centro_custo_id de outra organização (ccRow nulo)", async () => {
      const { client, writes } = createMockSupabase(makeBaseTables());

      await expect(
        vincularMaquinaRkwOrg(client, ORG_A, MAQ_ORG_A, {
          rkw_centro_custo_id: CENTRO_ORG_B,
        }),
      ).rejects.toMatchObject({ name: "RepoError", status: 404 });

      expect(writes).toHaveLength(0);
    });
  });

  describe("GET /api/v1/mg/onboarding trata erros Supabase", () => {
    it("retorna HTTP 500 quando qualquer consulta Supabase do onboarding devolve error", async () => {
      vi.mocked(requireRole).mockResolvedValue({
        ok: true,
        user: { id: USER_ID } as never,
        org: { orgId: ORG_A, name: "Gráfica A", role: "manager" } as never,
      } as never);

      const { client } = createMockSupabase(
        {
          mg_integracoes: [],
          organizations: [],
          mg_config_financeira: [],
          mg_maquinas: [],
          mg_substratos: [],
          mg_acabamentos: [],
          catalog_products: [],
        },
        { mg_maquinas: { message: "permission denied for mg_maquinas" } },
      );
      vi.mocked(createClient).mockResolvedValue(client as never);
      vi.mocked(createAdminClient).mockReturnValue(client as never);

      const res = await onboardingGet();
      expect(res.status).toBe(500);
      const body = (await res.json()) as { error?: { code?: string; message?: string } };
      expect(body.error?.code).toBe("internal_error");
      expect(body.error?.message).toContain("permission denied");
    });
  });

  describe("Componentes client usam apiClient ({ data }) com tratamento catch", () => {
    const ROOT = process.cwd();
    const VIEW_FILES = [
      "components/metrikgraf/cadastros/CadastrosWorkspaceView.tsx",
      "components/metrikgraf/rkw/RkwWorkspaceView.tsx",
      "components/metrikgraf/onboarding/OnboardingGraficaView.tsx",
      "components/metrikgraf/importador/ZeniteImporterPanel.tsx",
    ];

    it("nenhum dos 4 componentes usa json.ok nem fetch() cru, e todos importam apiClient", () => {
      for (const rel of VIEW_FILES) {
        const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
        expect(src, `${rel} não deve usar json.ok`).not.toMatch(/\bjson\.ok\b/);
        expect(src, `${rel} não deve chamar fetch() cru`).not.toMatch(/\bfetch\s*\(/);
        expect(src, `${rel} deve importar apiClient`).toMatch(/@\/lib\/api\/client/);
      }
    });

    it("todo bloco try com chamada apiClient.* possui bloco catch explícito", () => {
      for (const rel of VIEW_FILES) {
        const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
        const sf = ts.createSourceFile(rel, src, ts.ScriptTarget.Latest, true);
        let checked = 0;
        const visit = (node: ts.Node) => {
          if (ts.isTryStatement(node)) {
            const tryText = node.tryBlock.getText(sf);
            if (tryText.includes("apiClient.")) {
              checked += 1;
              expect(
                Boolean(node.catchClause),
                `${rel}:${sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1} tem try com apiClient sem catch`,
              ).toBe(true);
            }
          }
          ts.forEachChild(node, visit);
        };
        visit(sf);
        expect(checked, `${rel} deve ter chamadas mutantes apiClient em try/catch`).toBeGreaterThan(0);
      }
    });
  });

  describe("FichaMaquina limpa override manual ao vincular centro RKW", () => {
    it("ao selecionar centro RKW não vazio, limpa custo_hora_rkw_manual para null", () => {
      const defaults = createMachineDefaultsForFamily("digital_folha");
      const machine: MachineRecord = {
        ...defaults,
        id: MAQ_ORG_A,
        rkw_centro_custo_id: null,
        custo_hora_rkw_manual: 120,
        custo_hora_rkw_efetivo: 120,
      };
      const onChange = vi.fn();

      render(
        React.createElement(FichaMaquina, {
          machine,
          presets: [],
          centrosRkw: [
            {
              id: "cccccccc-1111-4111-8111-111111111111",
              codigo: "CC-DIG",
              nome: "Impressão Digital",
              custo_hora_rkw_calculado: 75,
            },
          ],
          saving: false,
          onChange,
          onSave: vi.fn(),
          onDuplicate: vi.fn(),
          onDelete: vi.fn(),
          onImportPreset: vi.fn(),
          onOpenPresetModal: vi.fn(),
        }),
      );

      const trigger = screen.getByRole("button", { name: /Selecionar centro de custo/i });
      fireEvent.click(trigger);

      const option = screen.getByRole("button", { name: /CC-DIG/i });
      fireEvent.click(option);

      expect(onChange).toHaveBeenCalledTimes(1);
      const nextMachine = onChange.mock.calls[0]?.[0] as MachineRecord;
      expect(nextMachine.rkw_centro_custo_id).toBe("cccccccc-1111-4111-8111-111111111111");
      expect(nextMachine.custo_hora_rkw_manual).toBeNull();
    });
  });
});
