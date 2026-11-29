/**
 * Script para Zerar Orçamentos, Ordens de Serviço, Contas Financeiras e Contatos,
 * mantendo APENAS as Máquinas e a Estrutura de Custos (RKW) com os nomes limpos e calibrados.
 */

import { Client } from "pg";

async function main() {
  console.log("=== INICIANDO LIMPEZA: ZERANDO ORÇAMENTOS E OS, MANTENDO MÁQUINAS E CUSTOS ===");

  const client = new Client({
    connectionString: process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
  });
  await client.connect();

  try {
    await client.query("BEGIN");

    // 1. Zerar Documentos Fiscais
    console.log("1. Zerando documentos fiscais...");
    await client.query("DELETE FROM mg_documentos_fiscais");

    // 2. Zerar Lançamentos Financeiros
    console.log("2. Zerando lançamentos financeiros...");
    await client.query("DELETE FROM mg_financeiro_lancamentos");

    // 3. Zerar Movimentações e Retalhos de Estoque
    console.log("3. Zerando movimentações de estoque...");
    await client.query("DELETE FROM mg_retalhos_estoque");
    await client.query("DELETE FROM mg_estoque_movimentacoes");

    // 4. Zerar Ordens de Serviço e Pagamentos de OS
    console.log("4. Zerando Ordens de Serviço (OSs)...");
    await client.query("DELETE FROM mg_os_pagamentos");
    await client.query("DELETE FROM mg_ordens_servico");

    // 5. Zerar Orçamentos e seus Itens/Overrides/Planos
    console.log("5. Zerando Orçamentos históricos...");
    await client.query("DELETE FROM mg_orcamento_overrides");
    await client.query("DELETE FROM mg_orcamento_itens");
    await client.query("DELETE FROM mg_orcamento_planos");
    await client.query("DELETE FROM mg_orcamentos");

    // 6. Zerar Contatos importados
    console.log("6. Zerando contatos importados...");
    await client.query("DELETE FROM contacts WHERE source = 'importacao_ge'");

    // 7. Limpar artefatos dos Centros de Custo RKW
    console.log("7. Higienizando Centros de Custo RKW...");
    await client.query("DELETE FROM mg_rkw_centros_custo WHERE codigo = 'C' OR nome LIKE '%òrŸ%'");

    // 8. Higienizar e calibrar Máquinas (mg_maquinas)
    console.log("8. Higienizando nomes e calibrando Máquinas...");
    
    // Deleta registros corrompidos/binários
    await client.query(`
      DELETE FROM mg_maquinas 
      WHERE nome !~ '^[a-zA-ZÀ-ÿ0-9\\s\\/\\-\\.\\(\\)\\,\\:\\+]+$'
         OR length(trim(nome)) < 2
    `);

    // Busca todas as máquinas para limpar prefixos do Delphi ('A', 'I')
    const maqRes = await client.query("SELECT id, nome FROM mg_maquinas");
    for (const m of maqRes.rows) {
      let clean = m.nome.trim();
      // Se começa com 'A' ou 'I' seguido de letra maiúscula (ex: ARoland -> Roland, IPlastificação -> Plastificação)
      if (/^[AI][A-ZÀ-Ú]/.test(clean)) {
        clean = clean.substring(1).trim();
      }
      if (clean !== m.nome) {
        await client.query("UPDATE mg_maquinas SET nome = $1 WHERE id = $2", [clean, m.id]);
      }
    }

    // Vincula máquinas aos centros de custo correspondentes
    await client.query(`
      UPDATE mg_maquinas m
      SET rkw_centro_custo_id = cc.id
      FROM mg_rkw_centros_custo cc
      WHERE (m.nome ILIKE '%mimaki%' AND cc.codigo IN ('301', '302'))
         OR (m.nome ILIKE '%roland%' AND cc.codigo = '301')
         OR (m.nome ILIKE '%offset%' AND cc.codigo = '301')
         OR (m.nome ILIKE '%xerox%' AND cc.codigo = '303')
         OR (m.nome ILIKE '%copiad%' AND cc.codigo = '303')
         OR (m.nome ILIKE '%guilhotina%' AND cc.codigo = '403')
         OR (m.nome ILIKE '%arte final%' AND cc.codigo = '201')
         OR (m.nome ILIKE '%serralh%' AND cc.codigo = '402')
         OR (m.nome ILIKE '%dobradeira%' AND cc.codigo = '401')
         OR (m.nome ILIKE '%acabamento%' AND cc.codigo = '401')
    `);

    await client.query("COMMIT");

    // 9. Relatório final de conferência
    console.log("\n================ CONFERÊNCIA DOS DADOS ATUAIS ================");
    const counts = await client.query(`
      SELECT 'mg_orcamentos' as tabela, count(*) FROM mg_orcamentos
      UNION ALL SELECT 'mg_ordens_servico', count(*) FROM mg_ordens_servico
      UNION ALL SELECT 'mg_financeiro_lancamentos', count(*) FROM mg_financeiro_lancamentos
      UNION ALL SELECT 'contacts (legado)', count(*) FROM contacts WHERE source = 'importacao_ge'
      UNION ALL SELECT 'mg_maquinas', count(*) FROM mg_maquinas
      UNION ALL SELECT 'mg_rkw_centros_custo', count(*) FROM mg_rkw_centros_custo
      UNION ALL SELECT 'mg_rkw_despesas_mensais', count(*) FROM mg_rkw_despesas_mensais
    `);
    console.table(counts.rows);
    console.log("==============================================================");
    console.log("[SUCESSO] Orçamentos e OS zerados! Apenas Máquinas e Custos RKW ativos.");

  } catch (error) {
    await client.query("ROLLBACK");
    console.error("[FATAL] Erro ao limpar e manter máquinas/custos:", error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();
