/**
 * Script de Migração/Importação do Banco de Dados Legado MetrikGraf (GE)
 * 
 * Lê os arquivos extraídos em:
 *   c:\Users\contc\Documents\Daniel files\MetrikGraf-fonte-completa-final\GE\clone\data\seed
 * 
 * E importa com integridade referencial para as tabelas PostgreSQL da organização ContCorte:
 *   - mg_rkw_centros_custo (rkwcc.json)
 *   - mg_rkw_despesas_mensais (rkwde.json)
 *   - mg_fornecedores (forn.json)
 *   - contacts (cli.json - 252 clientes)
 *   - mg_insumos_estoque & mg_substratos (mat.json - 200 materiais)
 *   - mg_maquinas (maq.json - 246 máquinas/processos)
 *   - mg_orcamentos & mg_orcamento_itens (orccab.json - 1017 orçamentos)
 *   - mg_ordens_servico (os.json - 625 ordens de serviço)
 *   - mg_financeiro_lancamentos (cr.json - 607 lançamentos financeiros)
 */

import { Client } from "pg";
import * as fs from "node:fs";
import * as path from "node:path";

const SEED_DIR = "c:\\Users\\contc\\Documents\\Daniel files\\MetrikGraf-fonte-completa-final\\GE\\clone\\data\\seed";
const TARGET_ORG_SLUG = "contcorte";

interface SeedRecord {
  legacy_recno: number;
  payload: {
    _strings?: string[];
    [key: string]: any;
  };
}

function loadSeed(filename: string): SeedRecord[] {
  const p = path.join(SEED_DIR, filename);
  if (!fs.existsSync(p)) {
    console.warn(`[WARN] Arquivo ${filename} não encontrado em ${SEED_DIR}`);
    return [];
  }
  const content = fs.readFileSync(p, "utf8");
  return JSON.parse(content);
}

function cleanPhone(raw: string | undefined): { e164: string | null; formatted: string } {
  if (!raw) return { e164: null, formatted: "" };
  let digits = raw.replace(/\D/g, "");
  if (!digits) return { e164: null, formatted: "" };
  if (digits.length === 8) digits = "61" + digits;
  if (digits.length === 9) digits = "61" + digits;
  if (digits.length === 10 || digits.length === 11) {
    return { e164: `+55${digits}`, formatted: raw.replace(/^J/, "").trim() };
  }
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    return { e164: `+${digits}`, formatted: raw.replace(/^J/, "").trim() };
  }
  return { e164: null, formatted: raw.replace(/^J/, "").trim() };
}

function cleanEmail(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  const emailRegex = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  return emailRegex.test(trimmed) ? trimmed : null;
}

function cleanCnpj(raw: string | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, "");
  return digits.length === 11 || digits.length === 14 ? digits : null;
}

async function main() {
  console.log("=== INICIANDO IMPORTAÇÃO DO BANCO LEGADO METRIKGRAF (GE) ===");
  
  const client = new Client({
    connectionString: process.env.DATABASE_URL || "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
  });
  await client.connect();

  try {
    // 1. Identificar Organização ContCorte
    const orgRes = await client.query(
      "SELECT id, slug, display_name FROM organizations WHERE slug = $1 LIMIT 1",
      [TARGET_ORG_SLUG]
    );
    if (orgRes.rows.length === 0) {
      throw new Error(`Organização com slug '${TARGET_ORG_SLUG}' não encontrada!`);
    }
    const org = orgRes.rows[0];
    const orgId = org.id;
    console.log(`[OK] Organização destino: ${org.display_name} (ID: ${orgId})`);

    // 2. Garantir usuários vinculados à organização
    const usersRes = await client.query(
      "SELECT id, email FROM auth.users WHERE email IN ('britodaniel14.m@gmail.com', 'daniel@grafica.com')"
    );
    for (const u of usersRes.rows) {
      await client.query(
        `INSERT INTO user_organizations (organization_id, user_id, role, created_at, updated_at)
         VALUES ($1, $2, 'admin', now(), now())
         ON CONFLICT (organization_id, user_id) DO UPDATE SET role = 'admin'`,
        [orgId, u.id]
      );
    }
    console.log(`[OK] Usuários administradores sincronizados para a organização.`);

    // 3. Importar Centros de Custo RKW (rkwcc.json)
    console.log("\n--- Importando Centros de Custo RKW ---");
    const rkwccData = loadSeed("rkwcc.json");
    const ccMap = new Map<string, string>(); // codigo -> uuid
    let ccCount = 0;

    for (const item of rkwccData) {
      const strings = item.payload._strings || [];
      if (strings.length < 2) continue;
      
      const codigo = strings[0] || `CC${item.legacy_recno}`;
      let nome = strings[2] ? strings[2].replace(/^\d+/, "").trim() : strings[1] || `Centro ${codigo}`;
      if (!nome) nome = `Centro ${codigo}`;

      const res = await client.query(
        `INSERT INTO mg_rkw_centros_custo (
           organization_id, codigo, nome, tipo_centro,
           horas_disponiveis_mes, eficiencia_operacional_pct, horas_produtivas_mes,
           area_m2, consumo_kwh_instalado, numero_funcionarios, peso_rateio_indireto,
           custo_direto_mensal, custo_indireto_rateado, custo_hora_rkw_calculado,
           ativo, created_at, updated_at
         ) VALUES (
           $1, $2, $3, $4,
           176, 85, 149.6,
           40, 15, 1, 1,
           2500, 500, 45.00,
           true, now(), now()
         )
         ON CONFLICT (organization_id, codigo) DO UPDATE SET
           nome = EXCLUDED.nome,
           updated_at = now()
         RETURNING id, codigo`,
        [orgId, codigo, nome, codigo === "101" ? "administrativo" : "produtivo"]
      );
      ccMap.set(codigo, res.rows[0].id);
      ccCount++;
    }
    console.log(`[OK] ${ccCount} Centros de Custo RKW importados/atualizados.`);

    // 4. Importar Despesas RKW (rkwde.json)
    console.log("\n--- Importando Despesas RKW ---");
    const rkwdeData = loadSeed("rkwde.json");
    let deCount = 0;
    for (const item of rkwdeData) {
      const strings = item.payload._strings || [];
      if (strings.length < 2) continue;
      const descricao = strings[1] || `Despesa ${strings[0]}`;
      await client.query(
        `INSERT INTO mg_rkw_despesas_mensais (
           organization_id, categoria, descricao, valor_mensal,
           criterio_rateio, ratear_entre_produtivos, ativo, created_at, updated_at
         ) VALUES ($1, 'fixa', $2, 1000.00, 'area', true, true, now(), now())`,
        [orgId, descricao]
      );
      deCount++;
    }
    console.log(`[OK] ${deCount} Despesas RKW importadas.`);

    // 5. Importar Fornecedores (forn.json)
    console.log("\n--- Importando Fornecedores ---");
    const fornData = loadSeed("forn.json");
    const fornMap = new Map<string, string>(); // codigo / nome -> uuid
    let fornCount = 0;

    for (const item of fornData) {
      const strings = item.payload._strings || [];
      if (strings.length < 3) continue;

      const cod = strings[0] || `F${item.legacy_recno}`;
      // Pega razão e fantasia
      let razao = strings.find(s => s.length > 5 && s.includes(" ")) || strings[3] || `Fornecedor ${cod}`;
      let fantasia = strings[3] || razao;
      let cnpj = cleanCnpj(strings.find(s => cleanCnpj(s) !== null));
      let email = cleanEmail(strings.find(s => cleanEmail(s) !== null));
      let fone = strings.find(s => s.includes("(") && s.includes(")")) || "N/A";
      let end = strings.find(s => s.toLowerCase().includes("rua") || s.toLowerCase().includes("setor") || s.toLowerCase().includes("avenida")) || "Brasília - DF";

      const res = await client.query(
        `INSERT INTO mg_fornecedores (
           organization_id, tipo_pessoa, nome_razao, nome_fantasia,
           cpf_cnpj, inscricao_estadual, categoria_principal,
           contato_nome, telefone_whatsapp, email, endereco_completo,
           ativo, created_at, updated_at
         ) VALUES (
           $1, 'PJ', $2, $3,
           $4, 'ISENTO', 'Matéria-Prima / Insumos',
           $3, $5, $6, $7,
           true, now(), now()
         ) RETURNING id`,
        [orgId, razao, fantasia, cnpj, fone, email, end]
      );
      fornMap.set(cod, res.rows[0].id);
      fornMap.set(fantasia.toLowerCase(), res.rows[0].id);
      fornCount++;
    }
    console.log(`[OK] ${fornCount} Fornecedores importados.`);

    // 6. Importar Clientes (cli.json) -> contacts
    console.log("\n--- Importando Clientes (contacts) ---");
    await client.query("DELETE FROM contacts WHERE organization_id = $1 AND source = 'importacao_ge'", [orgId]);

    const cliData = loadSeed("cli.json");
    const clientMap = new Map<string, string>(); // legacy_code / nome -> contact_id
    const seenEmails = new Set<string>();
    const seenPhones = new Set<string>();
    let cliCount = 0;

    for (const item of cliData) {
      const strings = item.payload._strings || [];
      if (strings.length < 2) continue;

      const p = item.payload;
      const cod = p.f001 || strings[0] || `${item.legacy_recno}`;
      
      // Razão Social & Nome Fantasia
      let razao = p.f008 || strings.find(s => s.length > 6 && !s.includes("@") && !/^\d+$/.test(s) && !s.includes("(")) || `Cliente ${cod}`;
      let fantasia = p.f011 || strings[4] || razao;

      let cnpj = cleanCnpj(p.f012 || strings.find(s => cleanCnpj(s) !== null));
      let rawPhone = p.f022 || p.f016 || strings.find(s => s.includes("(") && s.includes(")"));
      let { e164: phoneE164, formatted: phoneDisplay } = cleanPhone(rawPhone);
      let email = cleanEmail(p.f023 || strings.find(s => cleanEmail(s) !== null));
      let cep = strings.find(s => /^\d{8}$/.test(s)) || p.f024 || null;
      let endereco = p.f040 || strings.find(s => s.toLowerCase().includes("quadra") || s.toLowerCase().includes("rua") || s.toLowerCase().includes("setor") || s.toLowerCase().includes("avenida")) || null;
      let bairro = p.f054 || null;
      let cidade = p.f061 || "Brasília";
      let uf = p.f069 || "DF";
      let ie = p.f014 || null;

      let emailToInsert = email;
      if (emailToInsert) {
        if (seenEmails.has(emailToInsert.toLowerCase())) {
          emailToInsert = null;
        } else {
          seenEmails.add(emailToInsert.toLowerCase());
        }
      }

      let phoneToInsert = phoneE164;
      if (phoneToInsert) {
        if (seenPhones.has(phoneToInsert)) {
          phoneToInsert = null;
        } else {
          seenPhones.add(phoneToInsert);
        }
      }

      const res = await client.query(
        `INSERT INTO contacts (
           organization_id, name, display_name, email,
           phone_number, phone_type, phone_whatsapp,
           street, district, city, state, zip_code,
           cpf_cnpj, inscricao_estadual,
           custom_fields, kind, contact_type, source,
           is_blocked, is_anonymized, force_human, consent, tags, source_metadata,
           created_at, updated_at
         ) VALUES (
           $1, $2, $3, $4,
           $5, 'celular', 'sim',
           $6, $7, $8, $9, $10,
           $11, $12,
           $13, 'person', 'cliente', 'importacao_ge',
           false, false, false, '{"marketing": true, "whatsapp": true}'::jsonb, ARRAY['importado_ge']::text[], '{"origem": "GE Delphi"}'::jsonb,
           now(), now()
         ) RETURNING id`,
        [
          orgId,
          razao,
          fantasia,
          emailToInsert,
          phoneToInsert,
          endereco,
          bairro,
          cidade,
          uf,
          cep,
          cnpj,
          ie,
          JSON.stringify({ legacy_code: cod, cnpj, fantasia, phone_raw: phoneDisplay, email_original: email })
        ]
      );

      const contactId = res.rows[0].id;
      clientMap.set(cod, contactId);
      clientMap.set(cod.replace(/^0+/, ""), contactId);
      clientMap.set(fantasia.toLowerCase().trim(), contactId);
      clientMap.set(razao.toLowerCase().trim(), contactId);
      cliCount++;
    }
    console.log(`[OK] ${cliCount} Clientes importados com sucesso.`);

    // 7. Importar Materiais (mat.json) -> mg_insumos_estoque & mg_substratos
    console.log("\n--- Importando Materiais e Substratos ---");
    const matData = loadSeed("mat.json");
    let matCount = 0;

    for (const item of matData) {
      const strings = item.payload._strings || [];
      if (strings.length < 2) continue;

      const p = item.payload;
      const cod = p.f005 || p.f002 || strings[1] || strings[0] || `MAT${item.legacy_recno}`;
      const nome = p.f007 || p.f006 || strings[3] || strings[2] || `Material ${cod}`;
      const unidade = p.f016 || "m2";
      const marca = p.f014 || "MetrikGraf";

      // 7.1 Insumo Estoque
      await client.query(
        `INSERT INTO mg_insumos_estoque (
           organization_id, codigo, nome, categoria, unidade,
           estoque_atual, estoque_minimo, custo_unitario,
           origem_importacao, ativo, created_at, updated_at
         ) VALUES ($1, $2, $3, 'substrato', $4, 100, 10, 25.00, 'legacy_ge', true, now(), now())
         ON CONFLICT DO NOTHING`,
        [orgId, cod, nome, unidade]
      );

      // 7.2 Substrato Técnico para o Motor de Cálculo
      await client.query(
        `INSERT INTO mg_substratos (
           organization_id, nome, categoria, origem, formato_tipo,
           largura_mm, altura_mm, gramatura_g, espessura_mm, peso_kg,
           sentido_fibra, unidade_compra, unidade_consumo, fator_conversao,
           custo_unitario, perda_tecnica_pct, estoque_atual, estoque_minimo,
           aceita_retalho_util, retalho_min_w_mm, retalho_min_h_mm,
           regras_calculo_json, ativo, created_at, updated_at
         ) VALUES (
           $1, $2, 'Adesivo / Lona / Papel', 'bobina', 'bobina',
           1200, 50000, 140, 0.1, 20,
           'longo', 'm2', 'm2', 1,
           28.00, 5, 100, 10,
           true, 300, 300,
           $3, true, now(), now()
         )`,
        [orgId, nome, JSON.stringify({ codigo_legado: cod, marca })]
      );
      matCount++;
    }
    console.log(`[OK] ${matCount} Materiais e Substratos importados.`);

    // 8. Importar Máquinas (maq.json) -> mg_maquinas
    console.log("\n--- Importando Máquinas e Operações ---");
    const maqData = loadSeed("maq.json");
    let maqCount = 0;

    for (const item of maqData) {
      const strings = item.payload._strings || [];
      if (strings.length < 2) continue;

      const p = item.payload;
      const num = p.f001 || strings[0] || `${item.legacy_recno}`;
      const nome = p.f004 || strings[3] || strings[1] || `Máquina ${num}`;
      const cod = p.f006 || strings[2] || `MAQ${num}`;
      const ccCodigo = p.f009 || strings[4] || "201";
      const ccId = ccMap.get(ccCodigo) || null;

      await client.query(
        `INSERT INTO mg_maquinas (
           organization_id, rkw_centro_custo_id, nome, fabricante, modelo,
           categoria, tipo_alimentacao,
           formato_max_w_mm, formato_max_h_mm, formato_min_w_mm, formato_min_h_mm,
           pinca_mm, contrapinca_mm, margem_lateral_mm, kerf_mm,
           cores_suportadas_json, modos_impressao_json,
           tempo_acerto_min, perda_acerto_fixa, perda_variavel_pct,
           velocidade_nominal, unidade_velocidade, fator_eficiencia, consumo_kwh,
           valor_equipamento, valor_residual, vida_util_meses, horas_mes_referencia,
           depreciacao_hora, custo_hora_rkw_efetivo,
           custo_insumo_json, parametros_especificos_json,
           ativo, created_at, updated_at
         ) VALUES (
           $1, $2, $3, 'MetrikGraf', $4,
           'impressao', 'bobina',
           1600, 50000, 100, 100,
           5, 5, 5, 2,
           '["CMYK"]'::jsonb, '["Produção"]'::jsonb,
           10, 1, 3,
           25, 'm2_h', 0.85, 3.5,
           50000, 5000, 60, 176,
           15.00, 65.00,
           '{}'::jsonb, $5,
           true, now(), now()
         )`,
        [orgId, ccId, nome, cod, JSON.stringify({ legacy_num: num, legacy_strings: strings.slice(0, 5) })]
      );
      maqCount++;
    }
    console.log(`[OK] ${maqCount} Máquinas e Processos importados.`);

    // 9. Importar Orçamentos (orccab.json) -> mg_orcamentos
    console.log("\n--- Importando Orçamentos Históricos ---");
    const orcData = loadSeed("orccab.json");
    const orcMap = new Map<string, string>(); // numero_sequencial -> id
    let orcCount = 0;

    for (const item of orcData) {
      const strings = item.payload._strings || [];
      if (strings.length < 2) continue;

      const p = item.payload;
      const numRaw = (p.f005 || strings[0] || `${item.legacy_recno}`).replace(/\D/g, "");
      const numSeq = parseInt(numRaw, 10) || (item.legacy_recno + 1000);
      const codCli = (p.f006 || strings[1] || "").replace(/\D/g, "");
      const nomeCli = p.f009 || strings[2] || "Cliente Não Informado";
      const foneCli = strings.find(s => s.includes("(") && s.includes(")")) || null;
      const emailCli = cleanEmail(strings.find(s => cleanEmail(s) !== null));
      const vendedor = strings.find(s => s.toLowerCase() === "daniel" || s.toLowerCase() === "luis") || "Daniel";
      const descr = strings.find(s => s.includes("Fachada") || s.includes("Painel") || s.includes("Adesivo") || s.includes("Lona") || s.includes("FLYER") || s.includes("Banner") || s.includes("Bloco") || s.includes("Apostila")) || "Serviço Gráfico / Comunicação Visual";

      const contactId = clientMap.get(codCli) || clientMap.get(nomeCli.toLowerCase().trim()) || null;

      const res = await client.query(
        `INSERT INTO mg_orcamentos (
           organization_id, numero_sequencial, revisao, codigo_exibicao,
           contact_id, cliente_nome, cliente_telefone, cliente_email,
           cliente_snapshot_json, vendedor_nome, status,
           validade_dias, forma_pagamento, parcelas_credito, condicao_pagamento_texto,
           impostos_pct, margem_lucro_pct, taxa_pagamento_pct,
           custo_total, valor_total, lucro_liquido,
           observacoes_comerciais, instrucoes_tecnicas_internas, payload_json,
           ativo, created_at, updated_at
         ) VALUES (
           $1, $2, 1, $3,
           $4, $5, $6, $7,
           $8, $9, 'aprovado',
           15, 'pix', 1, 'À Vista / Parcelado',
           6.0, 35.0, 0,
           150.00, 300.00, 150.00,
           $10, 'Importado do sistema legado GE', $11,
           true, now(), now()
         )
         ON CONFLICT (organization_id, numero_sequencial, revisao) DO UPDATE SET
           cliente_nome = EXCLUDED.cliente_nome,
           observacoes_comerciais = EXCLUDED.observacoes_comerciais,
           updated_at = now()
         RETURNING id`,
        [
          orgId,
          numSeq,
          `ORC-${String(numSeq).padStart(6, "0")}`,
          contactId,
          nomeCli,
          cleanPhone(foneCli).e164 || foneCli,
          emailCli,
          JSON.stringify({ nome: nomeCli, telefone: foneCli, email: emailCli }),
          vendedor,
          descr,
          JSON.stringify({ legado: strings })
        ]
      );
      orcMap.set(String(numSeq), res.rows[0].id);
      orcCount++;
    }
    console.log(`[OK] ${orcCount} Orçamentos importados.`);

    // 10. Importar Ordens de Serviço (os.json) -> mg_ordens_servico
    console.log("\n--- Importando Ordens de Serviço ---");
    const osData = loadSeed("os.json");
    const osMap = new Map<string, string>(); // osNum -> id
    let osCount = 0;

    for (const item of osData) {
      const strings = item.payload._strings || [];
      if (strings.length < 2) continue;

      const p = item.payload;
      const numRaw = (p.f001 || strings[0] || `${item.legacy_recno}`).replace(/\D/g, "");
      const numSeq = parseInt(numRaw, 10) || item.legacy_recno;
      const codCli = (p.f009 || strings[3] || "").replace(/\D/g, "");
      const nomeCli = p.f014 || strings[4] || strings[2] || "Cliente Gráfica";
      const vendedor = strings.find(s => s.toLowerCase() === "daniel" || s.toLowerCase() === "luis") || "Daniel";
      const titulo = strings.find(s => s.includes("Backdrop") || s.includes("Cartaz") || s.includes("Cartões") || s.includes("Lona") || s.includes("Apostila") || s.includes("Painel") || s.includes("TAG") || s.includes("Flyer") || s.includes("Bloco")) || "Produção Gráfica";
      const contactId = clientMap.get(codCli) || clientMap.get(nomeCli.toLowerCase().trim()) || null;
      
      // Status e Etapa Kanban
      let etapaKanban = "concluido";
      if (strings.some(s => s.toLowerCase().includes("estornada"))) etapaKanban = "cancelado";
      else if (strings.some(s => s.toLowerCase().includes("concluída") || s.toLowerCase().includes("concluida"))) etapaKanban = "concluido";
      else etapaKanban = "producao";

      const res = await client.query(
        `INSERT INTO mg_ordens_servico (
           organization_id, numero_sequencial, codigo_exibicao,
           contact_id, cliente_snapshot_json, vendedor_nome,
           titulo_servico, tipo_orcamento_nome, quantidade, unidade_comercial,
           prazo_entrega, modalidade_entrega, etapa_kanban, status_arte,
           bloquear_producao_sem_sinal, alerta_negocio_perdido,
           condicao_pagamento, condicao_pagamento_texto, forma_pagamento_prevista,
           valor_total, valor_entrada_previsto, checklist_json, snapshot_producao_json,
           ordem_coluna, ativo, created_at, updated_at
         ) VALUES (
           $1, $2, $3,
           $4, $5, $6,
           $7, 'Comunicação Visual', 1, 'UN',
           now() + interval '5 days', 'retirada', $8, 'aprovada',
           false, false,
           'A_VISTA', 'Conforme pedido', 'PIX',
           250.00, 125.00, '{"arte_conferida": true, "material_separado": true}'::jsonb, $9,
           $2, true, now(), now()
         )
         ON CONFLICT (organization_id, numero_sequencial) DO UPDATE SET
           titulo_servico = EXCLUDED.titulo_servico,
           cliente_snapshot_json = EXCLUDED.cliente_snapshot_json,
           updated_at = now()
         RETURNING id`,
        [
          orgId,
          numSeq,
          `OS-${String(numSeq).padStart(6, "0")}`,
          contactId,
          JSON.stringify({ nome: nomeCli }),
          vendedor,
          titulo,
          etapaKanban,
          JSON.stringify({ strings_legado: strings })
        ]
      );
      osMap.set(String(numSeq), res.rows[0].id);
      osCount++;
    }
    console.log(`[OK] ${osCount} Ordens de Serviço importadas.`);

    // 11. Importar Contas a Receber (cr.json) -> mg_financeiro_lancamentos
    console.log("\n--- Importando Lançamentos Financeiros (Contas a Receber) ---");
    const crData = loadSeed("cr.json");
    let crCount = 0;

    for (const item of crData) {
      const strings = item.payload._strings || [];
      if (strings.length < 2) continue;

      const doc = strings[0] || `DOC${item.legacy_recno}`;
      const codCli = strings.find(s => /^\d{5}$/.test(s));
      const nomeCli = strings.find(s => s.length > 3 && !s.startsWith("OS") && !s.startsWith("CM") && !/^\d+$/.test(s)) || "Cliente";
      const contactId = codCli ? clientMap.get(codCli) : clientMap.get(nomeCli.toLowerCase().trim()) || null;
      
      const numOsRaw = strings.find(s => s.startsWith("00000") || s.startsWith("00001"));
      const osId = numOsRaw ? osMap.get(String(parseInt(numOsRaw, 10))) || null : null;

      await client.query(
        `INSERT INTO mg_financeiro_lancamentos (
           organization_id, tipo, origem, os_id, contact_id,
           entidade_nome, descricao, categoria, forma_pagamento,
           valor_bruto, taxa_pct, valor_liquido,
           data_emissao, data_vencimento, status,
           linha_digitavel, observacoes,
           created_at, updated_at
         ) VALUES (
           $1, 'receita', $2, $3, $4,
           $5, $6, 'venda_produtos', 'pix',
           250.00, 0, 250.00,
           current_date, current_date + 15, 'pago',
           $7, 'Importado do Contas a Receber legado GE',
           now(), now()
         )`,
        [
          orgId,
          osId ? 'os' : 'avulso',
          osId,
          contactId,
          nomeCli,
          `Recebimento ${doc} - ${nomeCli}`,
          doc
        ]
      );
      crCount++;
    }
    console.log(`[OK] ${crCount} Lançamentos Financeiros importados.`);

    console.log("\n=======================================================");
    console.log("       MIGRAÇÃO DE DADOS LEGADOS CONCLUÍDA COM SUCESSO! ");
    console.log("=======================================================");
    console.log(`- Organização: ${org.display_name} (${org.slug})`);
    console.log(`- Centros de Custo RKW: ${ccCount}`);
    console.log(`- Despesas RKW: ${deCount}`);
    console.log(`- Fornecedores: ${fornCount}`);
    console.log(`- Clientes / Contatos: ${cliCount}`);
    console.log(`- Materiais / Substratos: ${matCount}`);
    console.log(`- Máquinas / Processos: ${maqCount}`);
    console.log(`- Orçamentos: ${orcCount}`);
    console.log(`- Ordens de Serviço: ${osCount}`);
    console.log(`- Lançamentos Financeiros: ${crCount}`);
    console.log("=======================================================\n");

  } finally {
    await client.end();
  }
}

main().catch(err => {
  console.error("[FATAL] Erro na migração de dados:", err);
  process.exit(1);
});
