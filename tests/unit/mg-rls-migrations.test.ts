import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  MG_CATALOGO_PRESETS_ROWS,
  MG_PRESETS_ACABAMENTOS,
  MG_PRESETS_MAQUINAS,
  MG_PRESETS_PRODUTOS,
  MG_PRESETS_SUBSTRATOS,
} from "@/lib/metrikgraf/presets/catalogData";

const ROOT = process.cwd();
const MIGRATIONS_DIR = join(ROOT, "supabase", "migrations");

const MIGRATIONS = {
  m9261: "20261129000100_9261_mg_catalogo_rkw_cadastros.sql",
  m9262: "20261129000200_9262_mg_orcamentos_os_producao.sql",
  m9263: "20261129000300_9263_mg_estoque_compras_financeiro_fiscal.sql",
} as const;
const HARDENING_9265 = "20261129000500_9265_mg_integracoes_service_role_hardening.sql";

const MULTI_TENANT_TABLES_BY_FILE: Record<keyof typeof MIGRATIONS, readonly string[]> = {
  m9261: [
    "mg_rkw_centros_custo",
    "mg_rkw_despesas_mensais",
    "mg_rkw_historico_versoes",
    "mg_formulas",
    "mg_maquinas",
    "mg_substratos",
    "mg_acabamentos",
    "mg_config_financeira",
    "mg_integracoes",
  ],
  m9262: [
    "mg_orcamentos",
    "mg_orcamento_itens",
    "mg_orcamento_planos",
    "mg_orcamento_overrides",
    "mg_ordens_servico",
    "mg_os_pagamentos",
  ],
  m9263: [
    "mg_fornecedores",
    "mg_insumos_estoque",
    "mg_retalhos_estoque",
    "mg_compras_pedidos",
    "mg_compras_itens",
    "mg_estoque_movimentacoes",
    "mg_financeiro_lancamentos",
    "mg_documentos_fiscais",
  ],
};

function readMigration(filename: string): string {
  const fullPath = join(MIGRATIONS_DIR, filename);
  expect(existsSync(fullPath), `Migration ausente: ${filename}`).toBe(true);
  return readFileSync(fullPath, "utf8");
}

function stripSqlCommentsAndStrings(sql: string): string {
  return sql
    .replace(/--[^\n]*/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/'(?:''|[^'])*'/g, "''");
}

function hasBalancedParentheses(sql: string): boolean {
  const cleaned = stripSqlCommentsAndStrings(sql);
  let depth = 0;
  for (const ch of cleaned) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
    if (depth < 0) return false;
  }
  return depth === 0;
}

function extractCreateTableBlock(sql: string, tableName: string): string {
  const re = new RegExp(
    `create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?public\\.${tableName}\\s*\\(([\\s\\S]*?)\\);`,
    "i",
  );
  const match = re.exec(sql);
  expect(match, `CREATE TABLE public.${tableName} nao encontrado`).not.toBeNull();
  return match![1]!;
}

describe("Task 2 — Migrations mg_* (9261, 9262, 9263), RLS e Seed de Presets", () => {
  it("todas as 3 migrations existem, tem timestamp posterior a 9260 e cabecalho -- manifest:", () => {
    for (const filename of Object.values(MIGRATIONS)) {
      const ts = /^(\d{14})_/.exec(filename)?.[1];
      expect(ts).toBeDefined();
      expect(Number(ts)).toBeGreaterThan(20261118020000);

      const content = readMigration(filename);
      expect(content).toMatch(/^-- manifest:\s+\S.+/m);
      expect(hasBalancedParentheses(content), `Parenteses desbalanceados em ${filename}`).toBe(
        true,
      );
      expect(
        content,
        `Referencia proibida a tenant_id em ${filename}`,
      ).not.toMatch(/\btenant_id\b/i);
    }
  });

  it("NAO recria tabelas legadas do ERP (tenants, usuarios, audit_logs, clientes)", () => {
    const allSql = Object.values(MIGRATIONS).map(readMigration).join("\n");
    for (const forbidden of ["tenants", "usuarios", "audit_logs", "clientes"]) {
      const re = new RegExp(
        `create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?(?:public\\.)?${forbidden}\\b`,
        "i",
      );
      expect(allSql, `Tabela proibida ${forbidden} encontrada`).not.toMatch(re);
    }
  });

  it("mg_catalogo_presets e global read-only para authenticated, sem organization_id e com RLS", () => {
    const sql9261 = readMigration(MIGRATIONS.m9261);
    const block = extractCreateTableBlock(sql9261, "mg_catalogo_presets");

    expect(block).not.toMatch(/\borganization_id\b/i);
    expect(block).toMatch(/\bcodigo\s+text\s+not\s+null\s+unique\b|\bcodigo\s+text\s+unique\s+not\s+null\b/i);

    expect(sql9261).toMatch(/alter\s+table\s+public\.mg_catalogo_presets\s+enable\s+row\s+level\s+security\s*;/i);
    expect(sql9261).toMatch(
      /create\s+policy\s+mg_catalogo_presets_read_authenticated\s+on\s+public\.mg_catalogo_presets\s+for\s+select\s+to\s+authenticated\s+using\s*\(\s*true\s*\)\s*;/i,
    );
    expect(sql9261).toMatch(/revoke\s+all\s+on\s+table\s+public\.mg_catalogo_presets\s+from\s+public,\s*anon\s*;/i);
    expect(sql9261).toMatch(/grant\s+select\s+on\s+table\s+public\.mg_catalogo_presets\s+to\s+authenticated\s*;/i);
    expect(sql9261).toMatch(/grant\s+all\s+on\s+table\s+public\.mg_catalogo_presets\s+to\s+service_role\s*;/i);
    expect(sql9261).not.toMatch(
      /grant\s+[^;]*\b(insert|update|delete)\b[^;]*on\s+table\s+public\.mg_catalogo_presets\s+to\s+authenticated\b/i,
    );
  });

  it("todas as 23 tabelas multi-tenant mg_* possuem organization_id, RLS, fn_user_org_ids() e grants explicitos", () => {
    const allTables = Object.values(MULTI_TENANT_TABLES_BY_FILE).flat();
    expect(allTables).toHaveLength(23);

    for (const [key, tables] of Object.entries(MULTI_TENANT_TABLES_BY_FILE) as Array<
      [keyof typeof MIGRATIONS, readonly string[]]
    >) {
      const sql = readMigration(MIGRATIONS[key]);
      for (const tbl of tables) {
        const block = extractCreateTableBlock(sql, tbl);
        expect(
          block,
          `${tbl}: organization_id com FK para public.organizations(id) on delete cascade obrigatorio`,
        ).toMatch(
          /\borganization_id\s+uuid\s+(?:primary\s+key\s+)?references\s+public\.organizations\(id\)\s+on\s+delete\s+cascade|\borganization_id\s+uuid\s+not\s+null\s+references\s+public\.organizations\(id\)\s+on\s+delete\s+cascade/i,
        );

        expect(sql, `${tbl}: enable row level security ausente`).toMatch(
          new RegExp(`alter\\s+table\\s+public\\.${tbl}\\s+enable\\s+row\\s+level\\s+security\\s*;`, "i"),
        );

        expect(sql, `${tbl}: drop policy tenant_isolation_${tbl}_all ausente`).toMatch(
          new RegExp(`drop\\s+policy\\s+if\\s+exists\\s+tenant_isolation_${tbl}_all\\s+on\\s+public\\.${tbl}\\s*;`, "i"),
        );

        expect(sql, `${tbl}: create policy tenant_isolation_${tbl}_all com fn_user_org_ids() ausente`).toMatch(
          new RegExp(
            `create\\s+policy\\s+tenant_isolation_${tbl}_all\\s+on\\s+public\\.${tbl}\\s+for\\s+all\\s+to\\s+authenticated\\s+using\\s*\\(\\s*organization_id\\s+in\\s*\\(\\s*select\\s+public\\.fn_user_org_ids\\(\\)\\s*\\)\\s*\\)\\s+with\\s+check\\s*\\(\\s*organization_id\\s+in\\s*\\(\\s*select\\s+public\\.fn_user_org_ids\\(\\)\\s*\\)\\s*\\)\\s*;`,
            "i",
          ),
        );

        expect(sql, `${tbl}: revoke public, anon ausente`).toMatch(
          new RegExp(`revoke\\s+all\\s+on\\s+table\\s+public\\.${tbl}\\s+from\\s+public,\\s*anon\\s*;`, "i"),
        );
        expect(sql, `${tbl}: grant authenticated ausente`).toMatch(
          new RegExp(
            `grant\\s+select,\\s*insert,\\s*update,\\s*delete\\s+on\\s+table\\s+public\\.${tbl}\\s+to\\s+authenticated\\s*;`,
            "i",
          ),
        );
        expect(sql, `${tbl}: grant service_role ausente`).toMatch(
          new RegExp(`grant\\s+all\\s+on\\s+table\\s+public\\.${tbl}\\s+to\\s+service_role\\s*;`, "i"),
        );
      }
    }
  });

  it("colunas de integracao obrigatorias estao presentes em catalog_products, contacts, companies, mg_integracoes, mg_orcamentos e mg_ordens_servico", () => {
    const sql9261 = readMigration(MIGRATIONS.m9261);
    const sql9262 = readMigration(MIGRATIONS.m9262);

    expect(sql9261).toMatch(
      /alter\s+table\s+public\.catalog_products\s+add\s+column\s+if\s+not\s+exists\s+config_tecnica_grafica\s+jsonb\s*;/i,
    );

    for (const crmTable of ["contacts", "companies"]) {
      for (const col of ["cpf_cnpj", "inscricao_estadual", "inscricao_municipal", "endereco_fiscal_json"]) {
        expect(sql9261, `${crmTable}.${col} ausente`).toMatch(
          new RegExp(
            `alter\\s+table\\s+public\\.${crmTable}[\\s\\S]*?add\\s+column\\s+if\\s+not\\s+exists\\s+${col}\\b`,
            "i",
          ),
        );
      }
    }

    const intBlock = extractCreateTableBlock(sql9261, "mg_integracoes");
    expect(intBlock).toMatch(/\bmapa_etapas_os\s+jsonb\b/i);
    expect(intBlock).toMatch(/\bonboarding_concluido_em\s+timestamptz\b/i);

    const orcBlock = extractCreateTableBlock(sql9262, "mg_orcamentos");
    expect(orcBlock).toMatch(/\bcontact_id\s+uuid\s+references\s+public\.contacts\(id\)\s+on\s+delete\s+set\s+null\b/i);
    expect(orcBlock).toMatch(/\blead_id\s+uuid\s+references\s+public\.crm_leads\(id\)\s+on\s+delete\s+set\s+null\b/i);
    expect(orcBlock).toMatch(/\bconversation_id\s+uuid\s+references\s+public\.conversations\(id\)\s+on\s+delete\s+set\s+null\b/i);
    expect(orcBlock).toMatch(/\bproposal_id\s+uuid\s+references\s+public\.crm_proposals\(id\)\s+on\s+delete\s+set\s+null\b/i);
    expect(orcBlock).toMatch(/\bcliente_nome\s+text\s+not\s+null\b/i);
    expect(orcBlock).toMatch(/\bcliente_telefone\s+text\b/i);
    expect(orcBlock).toMatch(/\bcliente_documento\s+text\b/i);
    expect(orcBlock).toMatch(/\bcliente_email\s+text\b/i);
    expect(orcBlock).toMatch(/\benviado_whatsapp_em\s+timestamptz\b/i);

    const osBlock = extractCreateTableBlock(sql9262, "mg_ordens_servico");
    expect(osBlock).toMatch(/\borcamento_id\s+uuid\s+references\s+public\.mg_orcamentos\(id\)\s+on\s+delete\s+set\s+null\b/i);
    expect(osBlock).toMatch(/\blead_id\s+uuid\s+references\s+public\.crm_leads\(id\)\s+on\s+delete\s+set\s+null\b/i);
    expect(osBlock).toMatch(/\bcontact_id\s+uuid\s+references\s+public\.contacts\(id\)\s+on\s+delete\s+set\s+null\b/i);
    expect(osBlock).toMatch(/\balerta_negocio_perdido\s+boolean\s+not\s+null\s+default\s+false\b/i);
    expect(osBlock).toMatch(/\bestoque_baixado_em\s+timestamptz\b/i);
  });

  it("catalogData.ts exporta exatamente 58 maquinas, 99 substratos, 72 acabamentos e 15 produtos (244 codigos unicos)", () => {
    expect(MG_PRESETS_MAQUINAS).toHaveLength(58);
    expect(MG_PRESETS_SUBSTRATOS).toHaveLength(99);
    expect(MG_PRESETS_ACABAMENTOS).toHaveLength(72);
    expect(MG_PRESETS_PRODUTOS).toHaveLength(15);
    expect(MG_CATALOGO_PRESETS_ROWS).toHaveLength(244);

    const codigos = MG_CATALOGO_PRESETS_ROWS.map((r) => r.codigo);
    expect(new Set(codigos).size).toBe(244);

    for (const row of MG_CATALOGO_PRESETS_ROWS) {
      expect(row.codigo.trim().length).toBeGreaterThan(0);
      expect(["maquina", "substrato", "acabamento", "produto"]).toContain(row.entidade);
      expect(row.categoria.trim().length).toBeGreaterThan(0);
      expect(row.nome.trim().length).toBeGreaterThan(0);
      expect(row.tags_busca.trim().length).toBeGreaterThan(0);
      expect(typeof row.payload_json).toBe("object");
      expect(row.payload_json).not.toBeNull();
    }
  });

  it("scripts/seed-mg-presets.ts e idempotente, exige service role e popula apenas mg_catalogo_presets", () => {
    const seedPath = join(ROOT, "scripts", "seed-mg-presets.ts");
    expect(existsSync(seedPath)).toBe(true);
    const seedContent = readFileSync(seedPath, "utf8");

    expect(seedContent).toContain("NEXT_PUBLIC_SUPABASE_URL");
    expect(seedContent).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(seedContent).toContain("mg_catalogo_presets");
    expect(seedContent).toContain('onConflict: "codigo"');
    expect(seedContent).toContain("MG_CATALOGO_PRESETS_ROWS");
    expect(seedContent).not.toMatch(/mg_orcamentos|mg_ordens_servico|mg_rkw_despesas_mensais/);
  });

  it("migration 9265 endurece mg_integracoes revogando acesso direto de authenticated", () => {
    const sql9265 = readMigration(HARDENING_9265);
    expect(sql9265).toMatch(/^-- manifest:\s+\S.+/m);
    expect(sql9265).toMatch(
      /drop\s+policy\s+if\s+exists\s+tenant_isolation_mg_integracoes_all\s+on\s+public\.mg_integracoes\s*;/i,
    );
    expect(sql9265).toMatch(/revoke\s+all\s+on\s+table\s+public\.mg_integracoes\s+from\s+[^;]*\bauthenticated\b[^;]*;/i);
    expect(sql9265).toMatch(/grant\s+all\s+on\s+table\s+public\.mg_integracoes\s+to\s+service_role\s*;/i);
  });
});
