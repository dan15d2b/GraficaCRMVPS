-- ==============================================================================
-- 1. FÓRMULAS DE CÁLCULO DE SERVIÇOS E ACABAMENTOS (AST ENGINE)
-- ==============================================================================
DELETE FROM public.mg_formulas WHERE organization_id = '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b';

INSERT INTO public.mg_formulas (
  id,
  organization_id,
  codigo,
  nome,
  escopo,
  expressao,
  variaveis_aceitas_json,
  versao,
  descricao,
  ativo
) VALUES 
(
  'a1111111-1111-4111-8111-111111111111',
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'FRM-ACAB-AREA-M2',
  'Acabamento por Área (m² + Setup)',
  'acabamento',
  '(SETUP_H * CUSTO_HORA_RKW) + ((AREA_M2 * QTD / max(VELOCIDADE, 1)) * CUSTO_HORA_RKW) + (AREA_M2 * QTD * CUSTO_INSUMO)',
  '["SETUP_H", "CUSTO_HORA_RKW", "AREA_M2", "QTD", "VELOCIDADE", "CUSTO_INSUMO"]'::jsonb,
  1,
  'Cálculo para laminação BOPP, adesivação em chapa, verniz e serviços cobrados por m².',
  true
),
(
  'a2222222-2222-4222-8222-222222222222',
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'FRM-ACAB-PERIMETRO',
  'Acabamento Linear por Perímetro (m)',
  'acabamento',
  '(SETUP_H * CUSTO_HORA_RKW) + ((PERIMETRO_M * QTD / max(VELOCIDADE, 1)) * CUSTO_HORA_RKW) + (PERIMETRO_M * QTD * CUSTO_INSUMO)',
  '["SETUP_H", "CUSTO_HORA_RKW", "PERIMETRO_M", "QTD", "VELOCIDADE", "CUSTO_INSUMO"]'::jsonb,
  1,
  'Ideal para bainha e solda de lona, fita VHB, perfil de metalon e usinagem CNC de perímetro.',
  true
),
(
  'a3333333-3333-4333-8333-333333333333',
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'FRM-ACAB-FOLHA-BRUTA',
  'Acabamento por Folha de Máquina',
  'acabamento',
  '(SETUP_H * CUSTO_HORA_RKW) + ((FOLHAS_BRUTAS / max(VELOCIDADE, 1)) * CUSTO_HORA_RKW) + (FOLHAS_BRUTAS * CUSTO_INSUMO)',
  '["SETUP_H", "CUSTO_HORA_RKW", "FOLHAS_BRUTAS", "VELOCIDADE", "CUSTO_INSUMO"]'::jsonb,
  1,
  'Usado para corte e vinco digital, refile em guilhotina, dobra e vinco.',
  true
),
(
  'a4444444-4444-4444-8444-444444444444',
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'FRM-ACAB-UNITARIO',
  'Acabamento por Unidade / Peça',
  'acabamento',
  '(SETUP_H * CUSTO_HORA_RKW) + ((QTD / max(VELOCIDADE, 1)) * CUSTO_HORA_RKW) + (QTD * CUSTO_INSUMO)',
  '["SETUP_H", "CUSTO_HORA_RKW", "QTD", "VELOCIDADE", "CUSTO_INSUMO"]'::jsonb,
  1,
  'Ideal para aplicação de ilhós, ponteiras de banner, encadernação wire-o, grampos e blocagem.',
  true
),
(
  'a5555555-5555-4555-8555-555555555555',
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'FRM-PRECO-MARKUP-DIVISOR',
  'Formação de Preço por Mark-up Divisor',
  'preco',
  'CUSTO_PRODUCAO / max(0.05, 1 - ((IMPOSTOS_PCT + MARGEM_PCT + TAXA_PGTO_PCT) / 100))',
  '["CUSTO_PRODUCAO", "IMPOSTOS_PCT", "MARGEM_PCT", "TAXA_PGTO_PCT"]'::jsonb,
  1,
  'Garante a margem de lucro líquida real sobre o preço final de venda.',
  true
);

-- ==============================================================================
-- 2. CADASTRO DE SERVIÇOS E ACABAMENTOS (GRÁFICA & COMUNICAÇÃO VISUAL)
-- ==============================================================================
DELETE FROM public.mg_acabamentos WHERE organization_id = '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b';

INSERT INTO public.mg_acabamentos (
  organization_id,
  maquina_id,
  formula_id,
  nome,
  categoria,
  tipo_aplicacao,
  escala_tiragem,
  unidade_calculo,
  custo_insumo_unitario,
  tempo_setup_min,
  velocidade_hora,
  custo_hora_rkw,
  quebra_variavel_pct,
  parametros_json,
  ativo
) VALUES

-- ------------------------------------------------------------------------------
-- SEÇÃO A: COMUNICAÇÃO VISUAL (LONAS, ADESIVOS, PLACAS, FACHADAS E INSTALAÇÃO)
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a2222222-2222-4222-8222-222222222222', -- linear
  'Bainha e Solda Térmica de Lona',
  'acabamento_lona',
  'comunicacao_visual',
  'ambas',
  'metro_linear',
  0.80, -- fita/solda
  5,
  60,
  35.00,
  1.0,
  '{"tipo_solda": "Ar Quente / Eletrônica", "largura_bainha_cm": 3.0, "reforco_interno": true}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a4444444-4444-4444-8444-444444444444', -- unitario
  'Aplicação de Ilhós com Arruela (N° 5 / N° 54)',
  'ilhos',
  'comunicacao_visual',
  'ambas',
  'unidade',
  0.25, -- ilhós niquelado
  3,
  180,
  35.00,
  0.5,
  '{"material_ilhos": "Aço Niquelado Antiferrugem", "espacamento_padrao_cm": 50}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a4444444-4444-4444-8444-444444444444', -- unitario
  'Montagem de Banner (Tubete + Ponteiras + Cordão)',
  'ponteira',
  'comunicacao_visual',
  'ambas',
  'unidade',
  4.50, -- kit madeira, ponteiras plásticas e nylon
  5,
  25,
  35.00,
  1.0,
  '{"kit": "Tubete madeira redondo + Ponteiras plasticas brancas/pretas + Cordao de nylon"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a2222222-2222-4222-8222-222222222222', -- linear
  'Bainha com Bolsão para Tubo / Barra de Ferro',
  'acabamento_lona',
  'comunicacao_visual',
  'ambas',
  'metro_linear',
  1.20,
  5,
  50,
  35.00,
  1.0,
  '{"diametro_bolsao_polegadas": 1.5, "aplicacao": "Passagem de ferro ou madeira em paineis"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a1111111-1111-4111-8111-111111111111', -- m2
  'Depilação Manual de Vinil Recortado (Weeding)',
  'acabamento_adesivo',
  'comunicacao_visual',
  'ambas',
  'm2',
  0.50,
  5,
  8,
  35.00,
  2.0,
  '{"complexidade": "Media", "ferramentas": ["Estilete de precisao", "Pinca anatomica"]}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a1111111-1111-4111-8111-111111111111', -- m2
  'Aplicação de Máscara de Transferência',
  'acabamento_adesivo',
  'comunicacao_visual',
  'ambas',
  'm2',
  3.80, -- papel/filme de transferencia
  5,
  20,
  35.00,
  1.0,
  '{"tipo_mascara": "Papel Crepado / Plastica Transparente Media Aderencia"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a1111111-1111-4111-8111-111111111111', -- m2
  'Laminação Fria de Vinil / Lona (Brilho / Fosco)',
  'laminacao_cv',
  'comunicacao_visual',
  'ambas',
  'm2',
  6.50, -- filme calandrado transparente
  10,
  30,
  35.00,
  2.0,
  '{"espessura_micras": 80, "protecao_uv": true, "anti_risco": true}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a1111111-1111-4111-8111-111111111111', -- m2
  'Aplicação / Empastamento de Adesivo em Chapa Rígida',
  'acabamento_adesivo',
  'comunicacao_visual',
  'ambas',
  'm2',
  1.00, -- insumos de limpeza e fixação
  8,
  12,
  35.00,
  1.5,
  '{"substratos_compativeis": ["ACM", "Acrilico", "PVC Expandido", "PS", "Polionda"]}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a2222222-2222-4222-8222-222222222222', -- linear
  'Aplicação de Fita Dupla Face VHB Estrutural',
  'fita_dupla_face',
  'comunicacao_visual',
  'ambas',
  'metro_linear',
  2.50, -- fita VHB 3M original
  3,
  60,
  35.00,
  1.0,
  '{"tipo_fita": "VHB Espuma Acrilica Alta Fixacao 12mm / 19mm"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a4444444-4444-4444-8444-444444444444', -- unitario
  'Prolongadores de Aço Inox (Distanciadores de Placa)',
  'parafuso',
  'comunicacao_visual',
  'ambas',
  'unidade',
  6.00, -- parafuso inox + bucha
  5,
  30,
  35.00,
  0.0,
  '{"acabamento": "Inox Escovado", "distancia_parede_mm": 25, "diametro_mm": 19}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  '7c3ff944-66e8-41d9-970d-bf96c0fc283f', -- Router CNC Rhino 3000
  'a2222222-2222-4222-8222-222222222222', -- linear
  'Usinagem CNC de Letra-Caixa em ACM / Acrílico',
  'fachada_letra',
  'comunicacao_visual',
  'ambas',
  'metro_linear',
  1.50, -- desgaste fresa metal duro
  15,
  45,
  115.00,
  2.0,
  '{"maquina": "Router CNC Rhino 3000", "ferramenta": "Fresa 1 corte / 2 cortes helicoidal"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  '7c3ff944-66e8-41d9-970d-bf96c0fc283f', -- Router CNC Rhino 3000
  'a2222222-2222-4222-8222-222222222222', -- linear
  'Vinco em V (V-Groove 90°) para Dobra de ACM',
  'fachada_letra',
  'comunicacao_visual',
  'ambas',
  'metro_linear',
  1.80,
  12,
  60,
  115.00,
  1.5,
  '{"maquina": "Router CNC Rhino 3000", "angulo_graus": 90, "foco": "Bandejas e revestimento de fachadas"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a2222222-2222-4222-8222-222222222222', -- linear
  'Estrutura em Metalon Galvanizado (Serralheria)',
  'fachada_letra',
  'comunicacao_visual',
  'ambas',
  'metro_linear',
  18.00, -- tubo metalon 20x20/30x20 + solda + zarcao
  20,
  8,
  55.00,
  2.0,
  '{"perfil": "Metalon 20x20mm ou 30x20mm chapa 18", "solda": "MIG / Eletrodo Revestido"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a4444444-4444-4444-8444-444444444444', -- por hora
  'Instalação em Campo (Fachada, Placa ou Banner)',
  'instalacao_cv',
  'comunicacao_visual',
  'ambas',
  'hora',
  15.00, -- parafusos, buchas, silicone PU, fita
  15,
  1,
  65.00,
  0.0,
  '{"equipe": "2 instaladores tecnicos", "equipamento": "Escadas, furadeiras, nivel laser e EPIs"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a1111111-1111-4111-8111-111111111111', -- m2
  'Adesivação / Envelopamento de Veículos e Frotas',
  'instalacao_cv',
  'comunicacao_visual',
  'ambas',
  'm2',
  3.00, -- primer 3M, alcool isopropilico e desengraxante
  30,
  4,
  50.00,
  2.0,
  '{"ferramentas": ["Soprador termico", "Espatula teflon", "Imas de posicionamento"]}'::jsonb,
  true
),

-- ------------------------------------------------------------------------------
-- SEÇÃO B: GRÁFICA RÁPIDA, EDITORIAL E PROMOCIONAL (PAPELARIA & EMBALAGENS)
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a3333333-3333-4333-8333-333333333333', -- folha
  'Refile e Esquadrejamento em Guilhotina',
  'corte_dobra_vinco',
  'grafico',
  'ambas',
  'milheiro',
  0.00,
  5,
  3000,
  45.00,
  0.5,
  '{"tolerancia_corte_mm": 0.5, "operacao": "Corte de sangrias e formato final"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'ec25299f-ad45-4e04-a57d-760c22cc7686', -- Laminadora BOPP PSG 35cm
  'a3333333-3333-4333-8333-333333333333', -- folha
  'Laminação Térmica BOPP Brilho (Só Frente)',
  'bopp',
  'grafico',
  'ambas',
  'folha',
  0.35, -- bobina BOPP brilho por folha SRA3
  10,
  600,
  42.00,
  1.5,
  '{"maquina": "Laminadora BOPP PSG 35cm", "temperatura_c": 115, "acabamento": "Brilho Intenso"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'ec25299f-ad45-4e04-a57d-760c22cc7686', -- Laminadora BOPP PSG 35cm
  'a3333333-3333-4333-8333-333333333333', -- folha
  'Laminação Térmica BOPP Brilho (Frente e Verso)',
  'bopp',
  'grafico',
  'ambas',
  'folha',
  0.70,
  12,
  450,
  42.00,
  2.0,
  '{"maquina": "Laminadora BOPP PSG 35cm", "temperatura_c": 115, "acabamento": "Brilho 2 Lados Simultaneo"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'ec25299f-ad45-4e04-a57d-760c22cc7686', -- Laminadora BOPP PSG 35cm
  'a3333333-3333-4333-8333-333333333333', -- folha
  'Laminação Térmica BOPP Fosco (Só Frente)',
  'bopp',
  'grafico',
  'ambas',
  'folha',
  0.42,
  10,
  600,
  42.00,
  1.5,
  '{"maquina": "Laminadora BOPP PSG 35cm", "temperatura_c": 115, "acabamento": "Fosco Toque Aveludado"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'ec25299f-ad45-4e04-a57d-760c22cc7686', -- Laminadora BOPP PSG 35cm
  'a3333333-3333-4333-8333-333333333333', -- folha
  'Laminação Térmica BOPP Fosco (Frente e Verso)',
  'bopp',
  'grafico',
  'ambas',
  'folha',
  0.84,
  12,
  450,
  42.00,
  2.0,
  '{"maquina": "Laminadora BOPP PSG 35cm", "temperatura_c": 115, "acabamento": "Fosco 2 Lados Simultaneo"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'ec25299f-ad45-4e04-a57d-760c22cc7686', -- Laminadora BOPP PSG 35cm
  'a3333333-3333-4333-8333-333333333333', -- folha
  'Laminação Térmica BOPP Soft Touch (Emborrachado)',
  'bopp',
  'grafico',
  'ambas',
  'folha',
  1.20,
  12,
  400,
  42.00,
  2.0,
  '{"maquina": "Laminadora BOPP PSG 35cm", "acabamento": "Soft Touch Sensorial Premium"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  '12d3d826-7ab0-42b1-bc29-688aead4b55e', -- Corte e Vinco Digital Exoprint
  'a3333333-3333-4333-8333-333333333333', -- folha
  'Corte e Vinco Digital para Embalagens / Caixas',
  'embalagem_montagem',
  'grafico',
  'ambas',
  'folha',
  0.20, -- desgaste de lamina oscilante
  6,
  120,
  68.00,
  1.0,
  '{"maquina": "Corte e Vinco Digital Exoprint", "camera_ccd": true, "sem_faca_fisica": true}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  '12d3d826-7ab0-42b1-bc29-688aead4b55e', -- Corte e Vinco Digital Exoprint
  'a3333333-3333-4333-8333-333333333333', -- folha
  'Meio-Corte Digital de Adesivos em Cartela',
  'corte_dobra_vinco',
  'grafico',
  'ambas',
  'folha',
  0.15,
  5,
  180,
  68.00,
  1.0,
  '{"maquina": "Corte e Vinco Digital Exoprint", "formato_folha": "A4 / SRA3", "meio_corte_precisao": true}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a3333333-3333-4333-8333-333333333333', -- folha
  'Dobra de Folders (1 Dobra / 2 Dobras / Sanfona / Carteira)',
  'corte_dobra_vinco',
  'grafico',
  'ambas',
  'cento',
  0.00,
  5,
  1200,
  35.00,
  1.0,
  '{"modos_dobra": ["1 Dobra Central (4 paginas)", "2 Dobras Sanfona (6 paginas)", "2 Dobras Carteira (6 paginas)"]}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a3333333-3333-4333-8333-333333333333', -- folha
  'Vinco Mecânico para Capas e Convites (> 200g)',
  'corte_dobra_vinco',
  'grafico',
  'ambas',
  'cento',
  0.05,
  4,
  800,
  35.00,
  0.5,
  '{"canaleta": "Mecanica", "foco": "Evitar quebra de fibra e craquelamento de toner"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  '3afacaf4-5623-4cfc-b7bb-82a191896a0e', -- Furadora de Wire-o Lassane
  'a4444444-4444-4444-8444-444444444444', -- unitario
  'Encadernação Wire-o Metálico com Capas PVC',
  'encadernacao',
  'grafico',
  'ambas',
  'unidade',
  2.80, -- garra de wire-o metalica + par de capas PVC
  5,
  35,
  35.00,
  1.0,
  '{"maquina": "Furadora de Wire-o Lassane", "passo": "3:1 ou 2:1", "capas": "Cristal na frente e Preto fosco no verso"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a4444444-4444-4444-8444-444444444444', -- unitario
  'Encadernação Espiral Plástico com Capas PP',
  'encadernacao',
  'grafico',
  'ambas',
  'unidade',
  1.50, -- espiral plastico + par de capas
  3,
  50,
  35.00,
  1.0,
  '{"furo": "Redondo", "aplicacao": "Apostilas, manuais e catalogos simples"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a4444444-4444-4444-8444-444444444444', -- unitario
  'Grampo Canoa / Revista (2 Grampos a Cavalo)',
  'encadernacao',
  'grafico',
  'ambas',
  'unidade',
  0.10, -- 2 grampos
  5,
  150,
  35.00,
  0.5,
  '{"grampeador": "Braco Longo de Mesa", "foco": "Revistas, folhetos de igreja e cartilhas"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a4444444-4444-4444-8444-444444444444', -- unitario
  'Blocagem com Cola Especial (Talões e Blocos de Pedido)',
  'embalagem_montagem',
  'grafico',
  'ambas',
  'unidade',
  0.40, -- cola vermelha/branca PVA + papelão de fundo
  10,
  60,
  35.00,
  1.0,
  '{"tipo_cola": "PVA Elastica com Gaze", "fundo": "Papelao Cinza 1.2mm", "folhas_bloco": 50}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a3333333-3333-4333-8333-333333333333', -- folha
  'Serrilha / Picote para Canhoto Destacável',
  'corte_dobra_vinco',
  'grafico',
  'ambas',
  'cento',
  0.02,
  5,
  600,
  35.00,
  1.0,
  '{"foco": "Ingressos com canhoto, rifas, receituarios e recibos com canhoto"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a4444444-4444-4444-8444-444444444444', -- unitario
  'Cantos Arredondados (Raio 3mm / 4mm / 6mm)',
  'corte_dobra_vinco',
  'grafico',
  'ambas',
  'cento',
  0.00,
  3,
  1000,
  35.00,
  0.5,
  '{"equipamento": "Cantoneira Manual / Pneumatica", "foco": "Crachas, cartoes de visita e menus"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a3333333-3333-4333-8333-333333333333', -- folha
  'Furação para Pastas (2 Furos / 4 Furos Arquivo)',
  'corte_dobra_vinco',
  'grafico',
  'ambas',
  'cento',
  0.00,
  2,
  1500,
  35.00,
  0.0,
  '{"furador": "Industrial de Mesa", "distancia_furos_mm": 80}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a4444444-4444-4444-8444-444444444444', -- unitario
  'Verniz UV Localizado com Reserva (Alto Brilho)',
  'verniz_enobrecimento',
  'grafico',
  'ambas',
  'cento',
  35.00, -- custo do parceiro serigráfico / reserva
  0,
  100,
  0.00,
  1.0,
  '{"tipo": "Terceirizado / Serigrafico UV", "brilho": "Alto Relevo Localizado"}'::jsonb,
  true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  NULL,
  'a4444444-4444-4444-8444-444444444444', -- unitario
  'Hot Stamping Metalizado (Dourado / Prateado / Cobre)',
  'foil_hotstamping',
  'grafico',
  'ambas',
  'cento',
  45.00, -- fita foil + clichê
  15,
  200,
  40.00,
  2.0,
  '{"gravação": "Cliché Termico com Fita Foil", "cores": ["Ouro Brilho", "Prata Brilho", "Rose Gold", "Holografico"]}'::jsonb,
  true
);
