-- ==============================================================================
-- LIMPAR DADOS POLUÍDOS DO SISTEMA ANTIGO
-- ==============================================================================
DELETE FROM public.mg_substratos WHERE organization_id = '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b';
DELETE FROM public.mg_insumos_estoque WHERE organization_id = '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b';

-- ==============================================================================
-- 1. SUBSTRATOS REAIS (PAPÉIS, BOBINAS/LONAS, CHAPAS E METALON)
-- ==============================================================================
INSERT INTO public.mg_substratos (
  organization_id,
  nome,
  categoria,
  origem,
  formato_tipo,
  largura_mm,
  altura_mm,
  gramatura_g,
  espessura_mm,
  peso_kg,
  sentido_fibra,
  unidade_compra,
  unidade_consumo,
  fator_conversao,
  custo_unitario,
  perda_tecnica_pct,
  estoque_atual,
  estoque_minimo,
  aceita_retalho_util,
  retalho_min_w_mm,
  retalho_min_h_mm,
  regras_calculo_json,
  ativo
) VALUES

-- ------------------------------------------------------------------------------
-- FAMÍLIA: PAPÉIS & CARTÕES (formato_tipo = 'folha')
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Couché Brilho 115g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 115, 0.10, 0.0185, 'longa', 'folha', 'folha', 1, 0.42, 2.0, 500, 100, true, 100, 150, '{"resma_folhas": 500}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Couché Brilho 150g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 150, 0.13, 0.0242, 'longa', 'folha', 'folha', 1, 0.55, 2.0, 500, 100, true, 100, 150, '{"resma_folhas": 500}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Couché Brilho 170g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 170, 0.15, 0.0274, 'longa', 'folha', 'folha', 1, 0.62, 2.0, 500, 100, true, 100, 150, '{"resma_folhas": 500}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Couché Brilho 250g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 250, 0.22, 0.0403, 'longa', 'folha', 'folha', 1, 0.85, 2.0, 500, 100, true, 100, 150, '{"resma_folhas": 500}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Couché Brilho 300g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 300, 0.28, 0.0483, 'longa', 'folha', 'folha', 1, 1.05, 2.0, 500, 100, true, 100, 150, '{"resma_folhas": 500}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Couché Fosco 115g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 115, 0.10, 0.0185, 'longa', 'folha', 'folha', 1, 0.44, 2.0, 500, 100, true, 100, 150, '{"resma_folhas": 500}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Couché Fosco 150g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 150, 0.13, 0.0242, 'longa', 'folha', 'folha', 1, 0.58, 2.0, 500, 100, true, 100, 150, '{"resma_folhas": 500}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Couché Fosco 170g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 170, 0.15, 0.0274, 'longa', 'folha', 'folha', 1, 0.65, 2.0, 500, 100, true, 100, 150, '{"resma_folhas": 500}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Couché Fosco 250g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 250, 0.22, 0.0403, 'longa', 'folha', 'folha', 1, 0.88, 2.0, 500, 100, true, 100, 150, '{"resma_folhas": 500}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Couché Fosco 300g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 300, 0.28, 0.0483, 'longa', 'folha', 'folha', 1, 1.10, 2.0, 500, 100, true, 100, 150, '{"resma_folhas": 500}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Offset / Sulfite 75g (A4 210×297mm)',
  'papeis',
  'Nacional',
  'folha',
  210, 297, 75, 0.08, 0.0047, 'longa', 'resma', 'folha', 500, 0.06, 1.0, 2500, 500, false, 0, 0, '{"resma_folhas": 500}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Offset / Sulfite 90g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 90, 0.10, 0.0145, 'longa', 'folha', 'folha', 1, 0.28, 1.5, 1000, 200, true, 100, 150, '{"resma_folhas": 500}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Offset / Sulfite 120g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 120, 0.14, 0.0193, 'longa', 'folha', 'folha', 1, 0.38, 1.5, 1000, 200, true, 100, 150, '{"resma_folhas": 500}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Offset / Sulfite 180g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 180, 0.20, 0.0290, 'longa', 'folha', 'folha', 1, 0.55, 1.5, 500, 100, true, 100, 150, '{"resma_folhas": 500}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Cartão Supremo 250g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 250, 0.28, 0.0403, 'longa', 'folha', 'folha', 1, 1.15, 2.0, 500, 100, true, 100, 150, '{"triplex": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Cartão Supremo 300g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 300, 0.35, 0.0483, 'longa', 'folha', 'folha', 1, 1.35, 2.0, 500, 100, true, 100, 150, '{"triplex": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Kraft Natural 110g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 110, 0.14, 0.0177, 'longa', 'folha', 'folha', 1, 0.35, 2.0, 500, 100, true, 100, 150, '{"kraft": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Kraft Natural 200g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 200, 0.25, 0.0322, 'longa', 'folha', 'folha', 1, 0.60, 2.0, 500, 100, true, 100, 150, '{"kraft": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Adesivo Glossy Fotográfico 130g (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 130, 0.16, 0.0210, 'longa', 'folha', 'folha', 1, 1.20, 2.0, 300, 50, true, 100, 150, '{"adesivo_folha": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Adesivo Fosco Colacril / Fascoat (SRA3 330×488mm)',
  'papeis',
  'Nacional',
  'folha',
  330, 488, 160, 0.15, 0.0258, 'longa', 'folha', 'folha', 1, 0.95, 2.0, 300, 50, true, 100, 150, '{"adesivo_folha": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Papel Autocopiativo CB / CFB / CF 54g (A4 210×297mm)',
  'papeis',
  'Nacional',
  'folha',
  210, 297, 54, 0.07, 0.0034, 'longa', 'resma', 'folha', 500, 0.12, 1.0, 1500, 300, false, 0, 0, '{"talao": true}'::jsonb, true
),

-- ------------------------------------------------------------------------------
-- FAMÍLIA: BOBINAS, VINIS & LONAS (formato_tipo = 'bobina')
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Lona Frontlight 440g Brilho (Bobina 3.20m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  3200, 50000, 440, 0.38, 70.4, 'livre', 'm2', 'm2', 1, 8.50, 4.0, 160, 50, true, 300, 300, '{"largura_rolo_m": 3.20, "comprimento_rolo_m": 50}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Lona Frontlight 440g Brilho (Bobina 1.52m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  1520, 50000, 440, 0.38, 33.4, 'livre', 'm2', 'm2', 1, 9.20, 4.0, 76, 25, true, 300, 300, '{"largura_rolo_m": 1.52, "comprimento_rolo_m": 50}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Lona Frontlight 440g Fosca (Bobina 3.20m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  3200, 50000, 440, 0.38, 70.4, 'livre', 'm2', 'm2', 1, 8.80, 4.0, 160, 50, true, 300, 300, '{"largura_rolo_m": 3.20, "comprimento_rolo_m": 50}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Lona Frontlight 440g Fosca (Bobina 1.52m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  1520, 50000, 440, 0.38, 33.4, 'livre', 'm2', 'm2', 1, 9.50, 4.0, 76, 25, true, 300, 300, '{"largura_rolo_m": 1.52, "comprimento_rolo_m": 50}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Lona Backlight 440g Translúcida (Bobina 1.52m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  1520, 50000, 440, 0.40, 33.4, 'livre', 'm2', 'm2', 1, 14.50, 5.0, 76, 20, true, 300, 300, '{"luminoso": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Lona Mesh / Perfurada 260g com Liner (Bobina 1.52m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  1520, 50000, 260, 0.32, 19.8, 'livre', 'm2', 'm2', 1, 16.00, 5.0, 76, 20, true, 300, 300, '{"perfurada": true, "vento": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Lona Promocional 280g / 380g (Bobina 1.52m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  1520, 50000, 280, 0.28, 21.3, 'livre', 'm2', 'm2', 1, 6.80, 4.0, 76, 20, true, 300, 300, '{"promocional": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Vinil Adesivo Branco Brilho Monomérico (Bobina 1.52m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  1520, 50000, 140, 0.10, 10.6, 'livre', 'm2', 'm2', 1, 8.90, 3.0, 76, 25, true, 200, 200, '{"largura_rolo_m": 1.52, "espessura_micras": 100}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Vinil Adesivo Branco Brilho Monomérico (Bobina 1.22m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  1220, 50000, 140, 0.10, 8.5, 'livre', 'm2', 'm2', 1, 9.10, 3.0, 61, 20, true, 200, 200, '{"largura_rolo_m": 1.22, "espessura_micras": 100}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Vinil Adesivo Branco Brilho Monomérico (Bobina 1.06m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  1060, 50000, 140, 0.10, 7.4, 'livre', 'm2', 'm2', 1, 9.30, 3.0, 53, 20, true, 200, 200, '{"largura_rolo_m": 1.06, "espessura_micras": 100}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Vinil Adesivo Branco Fosco Monomérico (Bobina 1.22m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  1220, 50000, 140, 0.10, 8.5, 'livre', 'm2', 'm2', 1, 9.30, 3.0, 61, 20, true, 200, 200, '{"largura_rolo_m": 1.22, "fosco": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Vinil Adesivo Transparente Brilho (Bobina 1.22m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  1220, 50000, 140, 0.10, 8.5, 'livre', 'm2', 'm2', 1, 9.80, 3.0, 61, 20, true, 200, 200, '{"transparente": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Vinil Adesivo Blackout / Fundo Cinza Blockout (Bobina 1.22m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  1220, 50000, 145, 0.10, 8.8, 'livre', 'm2', 'm2', 1, 11.50, 3.0, 61, 20, true, 200, 200, '{"blockout": true, "fundo_cinza": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Vinil Adesivo Perfurado One Way Vision (Bobina 1.37m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  1370, 50000, 160, 0.14, 11.0, 'livre', 'm2', 'm2', 1, 16.80, 4.0, 68, 20, true, 200, 200, '{"perfurado_vidro": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Vinil Adesivo Jateado para Vidro (Bobina 1.22m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  1220, 50000, 120, 0.08, 7.3, 'livre', 'm2', 'm2', 1, 14.00, 3.0, 61, 20, true, 200, 200, '{"jateado": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Vinil de Recorte Colorido Imprimax / Alltak (Bobina 1.22m × 50m)',
  'bobinas_vinis',
  'Nacional',
  'bobina',
  1220, 50000, 120, 0.08, 7.3, 'livre', 'm2', 'm2', 1, 12.50, 3.0, 61, 20, true, 200, 200, '{"cores_diversas": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Tecido Canvas 100% Algodão Semi-Brilho (Bobina 1.52m × 30m)',
  'tecidos_outros',
  'Nacional',
  'bobina',
  1520, 30000, 360, 0.45, 16.4, 'livre', 'm2', 'm2', 1, 38.00, 5.0, 45, 15, true, 300, 300, '{"canvas_fineart": true}'::jsonb, true
),

-- ------------------------------------------------------------------------------
-- FAMÍLIA: CHAPAS RÍGIDAS (formato_tipo = 'chapa')
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de ACM 3mm - Cores Básicas (1.22 × 5.00m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1220, 5000, 0, 3.0, 23.2, 'livre', 'm2', 'm2', 1, 58.00, 3.0, 30.5, 12.2, true, 300, 300, '{"compativel_router": true, "espessura_aluminio_mm": 0.21, "largura_chapa_m": 1.22, "altura_chapa_m": 5.00}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de ACM 3mm - Prata Escovado / Especial (1.22 × 5.00m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1220, 5000, 0, 3.0, 23.2, 'livre', 'm2', 'm2', 1, 74.00, 3.0, 30.5, 12.2, true, 300, 300, '{"compativel_router": true, "escovado": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de Acrílico Cast Cristal 2mm (1.00 × 2.00m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1000, 2000, 0, 2.0, 4.8, 'livre', 'm2', 'm2', 1, 68.00, 3.0, 10, 4, true, 200, 200, '{"compativel_router": true, "compativel_laser": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de Acrílico Cast Cristal 3mm (1.00 × 2.00m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1000, 2000, 0, 3.0, 7.2, 'livre', 'm2', 'm2', 1, 98.00, 3.0, 10, 4, true, 200, 200, '{"compativel_router": true, "compativel_laser": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de Acrílico Cast Cristal 5mm (1.00 × 2.00m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1000, 2000, 0, 5.0, 12.0, 'livre', 'm2', 'm2', 1, 165.00, 3.0, 10, 4, true, 200, 200, '{"compativel_router": true, "compativel_laser": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de Acrílico Branco Leitoso 3mm (1.00 × 2.00m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1000, 2000, 0, 3.0, 7.2, 'livre', 'm2', 'm2', 1, 105.00, 3.0, 10, 4, true, 200, 200, '{"leitoso": true, "luminoso": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de PVC Expandido 2mm Branco (1.22 × 2.44m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1220, 2440, 0, 2.0, 3.3, 'livre', 'm2', 'm2', 1, 26.00, 3.0, 14.8, 5.9, true, 200, 200, '{"compativel_router": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de PVC Expandido 3mm Branco (1.22 × 2.44m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1220, 2440, 0, 3.0, 5.0, 'livre', 'm2', 'm2', 1, 38.00, 3.0, 14.8, 5.9, true, 200, 200, '{"compativel_router": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de PVC Expandido 5mm Branco (1.22 × 2.44m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1220, 2440, 0, 5.0, 8.3, 'livre', 'm2', 'm2', 1, 62.00, 3.0, 14.8, 5.9, true, 200, 200, '{"compativel_router": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de PVC Expandido 10mm Branco (1.22 × 2.44m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1220, 2440, 0, 10.0, 16.6, 'livre', 'm2', 'm2', 1, 118.00, 3.0, 14.8, 5.9, true, 200, 200, '{"compativel_router": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de Poliestireno (PS) 1mm Branco (1.00 × 2.00m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1000, 2000, 0, 1.0, 2.1, 'livre', 'm2', 'm2', 1, 16.00, 3.0, 10, 4, true, 200, 200, '{"placas_sinalizacao": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de Poliestireno (PS) 2mm Branco (1.00 × 2.00m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1000, 2000, 0, 2.0, 4.2, 'livre', 'm2', 'm2', 1, 31.00, 3.0, 10, 4, true, 200, 200, '{"placas_sinalizacao": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de Poliestireno (PS) 3mm Branco (1.00 × 2.00m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1000, 2000, 0, 3.0, 6.3, 'livre', 'm2', 'm2', 1, 46.00, 3.0, 10, 4, true, 200, 200, '{"placas_sinalizacao": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de Polionda Alveolar 3mm (1.00 × 1.30m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1000, 1300, 0, 3.0, 0.6, 'livre', 'm2', 'm2', 1, 9.50, 3.0, 13, 5, true, 200, 200, '{"imobiliaria": true, "eleitoral": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de XPS 25mm Poliestireno Extrudado (0.60 × 1.20m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  600, 1200, 0, 25.0, 0.6, 'livre', 'm2', 'm2', 1, 48.00, 3.0, 7.2, 2.8, true, 200, 200, '{"compativel_router": true, "letra_caixa_leve": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de XPS 50mm Poliestireno Extrudado (0.60 × 1.20m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  600, 1200, 0, 50.0, 1.2, 'livre', 'm2', 'm2', 1, 85.00, 3.0, 7.2, 2.8, true, 200, 200, '{"compativel_router": true, "letra_caixa_leve": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de MDF Cru 3mm (1.85 × 2.75m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1850, 2750, 0, 3.0, 11.5, 'livre', 'm2', 'm2', 1, 12.00, 3.0, 25.4, 10, true, 300, 300, '{"compativel_router": true, "compativel_laser": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de MDF Cru 6mm (1.85 × 2.75m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1850, 2750, 0, 6.0, 23.0, 'livre', 'm2', 'm2', 1, 19.00, 3.0, 25.4, 10, true, 300, 300, '{"compativel_router": true}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Chapa de MDF Cru 15mm (1.85 × 2.75m)',
  'chapas_rigidas',
  'Nacional',
  'chapa',
  1850, 2750, 0, 15.0, 57.5, 'livre', 'm2', 'm2', 1, 38.00, 3.0, 25.4, 10, true, 300, 300, '{"compativel_router": true}'::jsonb, true
),

-- ------------------------------------------------------------------------------
-- FAMÍLIA: FACHADAS & METALON (formato_tipo = 'barra')
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Tubo Metalon Galvanizado 20×20mm Chapa 18 (Barra 6m)',
  'fachadas_metalon',
  'Nacional',
  'barra',
  20, 6000, 0, 1.2, 4.2, 'livre', 'barra', 'metro_linear', 6, 4.50, 2.0, 60, 12, true, 500, 500, '{"comprimento_barra_m": 6.0, "espessura_parede_mm": 1.2}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Tubo Metalon Galvanizado 30×20mm Chapa 18 (Barra 6m)',
  'fachadas_metalon',
  'Nacional',
  'barra',
  30, 6000, 0, 1.2, 5.4, 'livre', 'barra', 'metro_linear', 6, 5.80, 2.0, 60, 12, true, 500, 500, '{"comprimento_barra_m": 6.0, "espessura_parede_mm": 1.2}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Tubo Metalon Galvanizado 50×30mm Chapa 16 (Barra 6m)',
  'fachadas_metalon',
  'Nacional',
  'barra',
  50, 6000, 0, 1.5, 10.8, 'livre', 'barra', 'metro_linear', 6, 11.50, 2.0, 30, 6, true, 500, 500, '{"comprimento_barra_m": 6.0, "espessura_parede_mm": 1.5}'::jsonb, true
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'Cantoneira de Alumínio 1" × 1/8" (Barra 6m)',
  'fachadas_metalon',
  'Nacional',
  'barra',
  25, 6000, 0, 3.17, 2.5, 'livre', 'barra', 'metro_linear', 6, 6.20, 2.0, 30, 6, true, 500, 500, '{"comprimento_barra_m": 6.0}'::jsonb, true
);

-- ==============================================================================
-- 2. INSUMOS E ACESSÓRIOS DE ESTOQUE (ABRAÇADEIRAS, ILHÓS, FITAS, PARAFUSOS, ETC.)
-- ==============================================================================
INSERT INTO public.mg_insumos_estoque (
  organization_id,
  codigo,
  nome,
  categoria,
  unidade,
  estoque_atual,
  estoque_minimo,
  custo_unitario,
  ativo
) VALUES
-- Abraçadeiras (por UNIDADE conforme pedido do Daniel!)
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-ABR-15',
  'Abraçadeira de Nylon 15cm (Enforca-gato)',
  'acessorios_fixacao',
  'un',
  1000,
  200,
  0.06,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-ABR-20',
  'Abraçadeira de Nylon 20cm (Enforca-gato)',
  'acessorios_fixacao',
  'un',
  1000,
  200,
  0.10,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-ABR-28',
  'Abraçadeira de Nylon 28cm (Enforca-gato)',
  'acessorios_fixacao',
  'un',
  500,
  100,
  0.16,
  false
),

-- Ilhós (por UNIDADE conforme pedido do Daniel!)
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-ILH-54',
  'Ilhós N° 54 Niquelado com Arruela',
  'acessorios_lona',
  'un',
  2000,
  500,
  0.08,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-ILH-05',
  'Ilhós N° 5 Niquelado Reforçado com Arruela',
  'acessorios_lona',
  'un',
  2000,
  500,
  0.14,
  false
),

-- Acessórios de Banners e Fachadas
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-PONT-PAR',
  'Ponteiras Plásticas para Banner (Par)',
  'acessorios_banner',
  'par',
  200,
  50,
  0.85,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-CORD-NYL',
  'Cordão de Nylon Trançado para Banner',
  'acessorios_banner',
  'm',
  300,
  50,
  0.15,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-TUB-MAD',
  'Tubete de Madeira Redondo 5/8" para Banner',
  'acessorios_banner',
  'm',
  150,
  30,
  1.20,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-VHB-12',
  'Fita Dupla Face VHB 3M 12mm × 20m',
  'fitas_adesivas',
  'm',
  100,
  20,
  1.40,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-VHB-19',
  'Fita Dupla Face VHB 3M 19mm × 20m',
  'fitas_adesivas',
  'm',
  100,
  20,
  2.20,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-SIL-PU40',
  'Silicone PU 40 Construção / Fachada (Cinza/Preto 400g)',
  'quimicos_adesivos',
  'un',
  12,
  3,
  18.50,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-PAR-BROC',
  'Parafuso Autobrocante com Arruela EPDM',
  'parafusos_fixacao',
  'un',
  500,
  100,
  0.22,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-PAR-BUCH',
  'Bucha N° 8 com Parafuso Cabeça Chata',
  'parafusos_fixacao',
  'un',
  500,
  100,
  0.16,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-DIST-INOX',
  'Prolongador / Distanciador Inox 19×25mm para Placa',
  'acessorios_placas',
  'un',
  40,
  10,
  6.00,
  false
),

-- Insumos Gráficos e de Encadernação
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-BOPP-BR',
  'Bobina BOPP Brilho Térmica 35cm × 1000m',
  'filmes_laminacao',
  'un',
  4,
  1,
  125.00,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-BOPP-FO',
  'Bobina BOPP Fosco Térmica 35cm × 1000m',
  'filmes_laminacao',
  'un',
  4,
  1,
  145.00,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-BOPP-ST',
  'Bobina BOPP Soft Touch 35cm × 1000m',
  'filmes_laminacao',
  'un',
  2,
  1,
  380.00,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-WIREO-31',
  'Garra Metálica Wire-o 3:1 (A4 Diversas Cores)',
  'encadernacao',
  'un',
  300,
  50,
  1.30,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-WIREO-21',
  'Garra Metálica Wire-o 2:1 (A4 Diversas Cores)',
  'encadernacao',
  'un',
  200,
  50,
  1.95,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-ESP-PLAST',
  'Espiral Plástico para Encadernação 09mm a 25mm',
  'encadernacao',
  'un',
  500,
  100,
  0.40,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-CAP-PVC',
  'Capa Cristal / Preto Couro para Encadernação (Par)',
  'encadernacao',
  'par',
  250,
  50,
  0.80,
  false
),
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'INS-COLA-BLOC',
  'Cola PVA Especial com Gaze para Blocagem de Talões',
  'quimicos_adesivos',
  'kg',
  5,
  1,
  24.00,
  false
);
