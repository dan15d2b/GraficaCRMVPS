-- Limpar máquinas antigas importadas do GE
DELETE FROM public.mg_maquinas WHERE organization_id = '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b';

-- Inserir as 11 máquinas reais da ContCorte
INSERT INTO public.mg_maquinas (
  organization_id,
  rkw_centro_custo_id,
  nome,
  fabricante,
  modelo,
  categoria,
  tipo_alimentacao,
  formato_max_w_mm,
  formato_max_h_mm,
  formato_min_w_mm,
  formato_min_h_mm,
  pinca_mm,
  contrapinca_mm,
  margem_lateral_mm,
  kerf_mm,
  cores_suportadas_json,
  modos_impressao_json,
  tempo_acerto_min,
  perda_acerto_fixa,
  perda_variavel_pct,
  velocidade_nominal,
  unidade_velocidade,
  fator_eficiencia,
  consumo_kwh,
  valor_equipamento,
  valor_residual,
  vida_util_meses,
  horas_mes_referencia,
  depreciacao_hora,
  custo_hora_rkw_efetivo,
  custo_insumo_json,
  parametros_especificos_json,
  ativo
) VALUES 
-- 1. Mimaki SWJ 320
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  '7d4792b9-5715-4b8f-a925-078bbfee86ae', -- CC 301 Mimaki SWJ S4
  'Mimaki SWJ 320',
  'Mimaki',
  'SWJ-320 S4',
  'grande_formato',
  'bobina_rolo',
  3200, -- 3,20 metros de boca
  50000, -- rolo contínuo
  210,
  500,
  0,
  0,
  15,
  0,
  '["CMYK", "4x0"]'::jsonb,
  '["Rascunho_720x360_2pass", "Producao_720x720_4pass", "Qualidade_720x1080_6pass"]'::jsonb,
  10,
  1.0, -- 1 metro linear de acerto para sangria e tração de rolo largo
  2.0,
  55.0, -- m2/h
  'm2/h',
  0.85,
  4.5,
  140000,
  25000,
  60,
  160,
  11.98,
  125.00,
  '{"tipo": "tinta_m2", "custo_m2_medio": 4.50}'::jsonb,
  '{"tipo_tinta": "Solvente CS100", "largura_util_mm": 3200, "tecnologia": "Piezo Ricoh Gen5", "aplicacao": "Lonas 3.20m, Banners Gigantes, Fachadas"}'::jsonb,
  true
),

-- 2. Mimaki CJV 150-160
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'edc93139-7e04-4cd5-b9c9-2fd350cd4ff7', -- CC 302 Mimaki CJV 150-160
  'Mimaki CJV 150-160',
  'Mimaki',
  'CJV150-160',
  'grande_formato',
  'bobina_rolo',
  1610, -- 1,61 metros
  50000,
  210,
  297,
  0,
  0,
  15,
  0.2, -- kerf de faca quando corta
  '["CMYK", "4x0", "sem_impressao"]'::jsonb,
  '["Banner_4pass_540x720", "Standard_8pass_720x1080", "HighQuality_12pass_720x1440", "Apenas_Recorte_Contorno"]'::jsonb,
  8,
  0.5,
  3.0,
  18.0, -- m2/h
  'm2/h',
  0.85,
  2.8,
  75000,
  15000,
  60,
  160,
  6.25,
  88.50,
  '{"tipo": "tinta_m2", "custo_m2_medio": 5.50, "adicional_corte_m2": 1.20}'::jsonb,
  '{"tipo_tinta": "Eco-Solvente SS21", "largura_util_mm": 1610, "recorte_integrado": true, "sensor_marcas_registro": true, "aplicacao": "Adesivos com meio-corte, rótulos e banners"}'::jsonb,
  true
),

-- 3. Plotter de recorte Nagano 137cm (corte útil até 120cm)
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'bd07c7fa-fb80-4c0c-8224-80f67ecee5ae', -- CC 403
  'Plotter de Recorte Nagano 137cm (Útil 120cm)',
  'Nagano',
  '137cm',
  'plotter_recorte',
  'bobina_rolo',
  1200, -- Corte útil conforme solicitado pelo Daniel
  50000,
  100,
  100,
  0,
  0,
  20, -- margem de roletes
  0.2, -- lâmina de recorte
  '["sem_impressao"]'::jsonb,
  '["meio_corte_adesivo", "corte_vazado", "recorte_alinhamento_manual"]'::jsonb,
  5,
  0.2,
  2.0,
  25.0, -- m2/h (~500 mm/s)
  'm2/h',
  0.85,
  0.35,
  9500,
  1500,
  48,
  160,
  1.04,
  32.00,
  '{"tipo": "hora_ferramenta", "custo_hora": 1.50}'::jsonb,
  '{"boca_total_passagem_mm": 1370, "corte_util_mm": 1200, "sensor_optico": false, "pressao_maxima_g": 500}'::jsonb,
  true
),

-- 4. Xerox Versant 180 Press
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'c2cf9b4e-7d0f-48f2-a79f-43ea78078d24', -- CC 303 Copiadoras
  'Xerox Versant 180 Press',
  'Xerox',
  'Versant 180 Press',
  'digital_folha',
  'folha_plana',
  330,
  660, -- Suporte a formato banner longo 660mm
  100,
  148,
  3.5,
  3.5,
  3.5,
  0,
  '["1x0", "1x1", "4x0", "4x4"]'::jsonb,
  '["simplex", "duplex_auto", "banner_longo_660mm"]'::jsonb,
  3,
  2,
  1.0,
  4800, -- folhas/h (80 ppm A4 / 40 ppm SRA3)
  'fls/h',
  0.88,
  3.8,
  160000,
  20000,
  60,
  160,
  14.58,
  95.00,
  '{"tipo": "clique_digital", "pb": 0.040, "cor_traco": 0.160, "cor_media": 0.250, "cor_pesada": 0.380, "cor_chapado": 0.480}'::jsonb,
  '{"gramatura_min_g": 52, "gramatura_max_g": 350, "duplex_auto": true, "formato_banner_mm": [330, 660], "resolucao_dpi": 2400}'::jsonb,
  true
),

-- 5. Xerox Color C60
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'c2cf9b4e-7d0f-48f2-a79f-43ea78078d24', -- CC 303 Copiadoras
  'Xerox Color C60',
  'Xerox',
  'Color C60',
  'digital_folha',
  'folha_plana',
  330,
  488, -- SRA3
  100,
  148,
  4.0,
  4.0,
  4.0,
  0,
  '["1x0", "1x1", "4x0", "4x4"]'::jsonb,
  '["simplex", "duplex_auto"]'::jsonb,
  4,
  3,
  1.5,
  3600, -- folhas/h (60 ppm A4 / 30 ppm SRA3)
  'fls/h',
  0.85,
  2.5,
  65000,
  10000,
  60,
  160,
  5.73,
  72.00,
  '{"tipo": "clique_digital", "pb": 0.050, "cor_traco": 0.180, "cor_media": 0.280, "cor_pesada": 0.420, "cor_chapado": 0.520}'::jsonb,
  '{"gramatura_min_g": 60, "gramatura_max_g": 300, "duplex_auto": true, "formato_max_sra3": true}'::jsonb,
  true
),

-- 6. Ricoh MP 6000
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'c2cf9b4e-7d0f-48f2-a79f-43ea78078d24', -- CC 303 Copiadoras
  'Ricoh MP 6000 (Monocromática P&B)',
  'Ricoh',
  'Aficio MP 6000',
  'digital_folha',
  'folha_plana',
  305,
  457, -- A3 / 12x18 pol
  140,
  216,
  3.0,
  3.0,
  3.0,
  0,
  '["1x0", "1x1"]'::jsonb,
  '["simplex", "duplex_auto"]'::jsonb,
  2,
  2,
  0.5,
  3600, -- folhas/h (60 ppm A4 P&B)
  'fls/h',
  0.90,
  2.0,
  22000,
  3000,
  60,
  160,
  1.98,
  45.00,
  '{"tipo": "clique_digital", "pb": 0.025, "cor_traco": 0, "cor_media": 0, "cor_pesada": 0, "cor_chapado": 0}'::jsonb,
  '{"monocromatica": true, "gramatura_min_g": 52, "gramatura_max_g": 216, "duplex_auto": true, "foco": "Livros, apostilas e notas"}'::jsonb,
  true
),

-- 7. Konica Bizhub C452
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'c2cf9b4e-7d0f-48f2-a79f-43ea78078d24', -- CC 303 Copiadoras
  'Konica Bizhub C452',
  'Konica Minolta',
  'Bizhub C452',
  'digital_folha',
  'folha_plana',
  320,
  457, -- SRA3
  100,
  148,
  4.0,
  4.0,
  4.0,
  0,
  '["1x0", "1x1", "4x0", "4x4"]'::jsonb,
  '["simplex", "duplex_auto"]'::jsonb,
  4,
  3,
  1.5,
  2700, -- folhas/h (45 ppm A4)
  'fls/h',
  0.85,
  2.0,
  28000,
  4000,
  60,
  160,
  2.50,
  58.00,
  '{"tipo": "clique_digital", "pb": 0.055, "cor_traco": 0.190, "cor_media": 0.300, "cor_pesada": 0.440, "cor_chapado": 0.550}'::jsonb,
  '{"gramatura_min_g": 64, "gramatura_max_g": 300, "duplex_auto": true}'::jsonb,
  true
),

-- 8. Router CNC Rhino 3000 (antiga, sem controle de spindle)
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'c75c1d50-7c97-4ece-9f3f-4403f22d44f3', -- CC 402 Serralheria
  'Router CNC Rhino 3000 (Sem Controle Spindle)',
  'Rhino',
  '3000',
  'router_cnc',
  'corte_cnc',
  1850, -- Mesa 1.85m largura
  3000, -- Mesa 3.00m comprimento
  100,
  100,
  0,
  0,
  20,
  4.0, -- diâmetro médio da fresa
  '["sem_impressao"]'::jsonb,
  '["corte_acm", "corte_acrilico", "corte_mdf", "v_groove_dobra_acm", "gravacao_desbaste"]'::jsonb,
  15, -- 15 min troca manual de fresa e zeramento manual
  0,
  2.0,
  12.0, -- m2/h
  'm2/h',
  0.80,
  6.5,
  85000,
  15000,
  72,
  160,
  6.08,
  115.00,
  '{"tipo": "hora_ferramenta", "custo_hora": 8.00}'::jsonb,
  '{"controle_spindle": "manual", "rpm_spindle": "manual_inversor", "avanco_mm_min": 3500, "espessura_max_mm": 50, "fixacao_mesa": "Presilhas Mecânicas / Grampos", "materiais": ["ACM", "Acrílico", "MDF", "PVC Expandido", "PS"]}'::jsonb,
  true
),

-- 9. Furadora de Wire-o Lassane
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'c1466d48-c4d8-4cc2-8545-ef83045506c1', -- CC 401 Instalação e Acabamentos
  'Furadora de Wire-o Lassane',
  'Lassane',
  'Manual / Elétrica',
  'acabamento_equip',
  'folha_plana',
  360,
  400,
  50,
  50,
  0,
  0,
  0,
  0,
  '["sem_impressao"]'::jsonb,
  '["furo_quadrado_3x1", "furo_redondo_2x1", "fechamento_wire_o"]'::jsonb,
  5,
  1,
  1.0,
  200, -- ciclos de furação por hora
  'ciclos/h',
  0.85,
  0.25,
  4500,
  800,
  60,
  160,
  0.39,
  35.00,
  '{"tipo": "unidade", "custo_unitario": 0.05}'::jsonb,
  '{"subtipo_equipamento": "Encadernação Wire-o", "passos": ["3:1 (até 120 folhas)", "2:1 (até 250 folhas)"], "cancelamento_puncoes": true}'::jsonb,
  true
),

-- 10. Laminadora BOPP PSG boca 35cm (frente e verso e só frente)
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'c1466d48-c4d8-4cc2-8545-ef83045506c1', -- CC 401 Instalação e Acabamentos
  'Laminadora BOPP PSG 35cm (Frente / Frente e Verso)',
  'PSG',
  '35cm Térmica',
  'laminadora',
  'folha_plana',
  350, -- boca de 35cm
  50000, -- rolo / contínuo
  100,
  100,
  0,
  0,
  5,
  0,
  '["sem_impressao"]'::jsonb,
  '["bopp_so_frente", "bopp_frente_e_verso", "fria_adesivo"]'::jsonb,
  12, -- tempo aquecimento dos cilindros a 115°C
  1.0,
  2.0,
  150.0, -- m/h (~2.5 metros por minuto)
  'm2/h',
  0.85,
  2.2,
  16000,
  3000,
  60,
  160,
  1.35,
  42.00,
  '{"tipo": "energia_setup", "custo_hora": 2.50}'::jsonb,
  '{"largura_util_mm": 350, "modos_aplicacao": ["so_frente", "frente_e_verso_simultaneo"], "temperatura_operacao_c": 115, "acabamentos_suportados": ["BOPP Brilho", "BOPP Fosco", "BOPP Soft Touch", "Holográfico"]}'::jsonb,
  true
),

-- 11. Corte e Vinco Digital da Exoprint
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'c1466d48-c4d8-4cc2-8545-ef83045506c1', -- CC 401 Instalação e Acabamentos
  'Corte e Vinco Digital Exoprint',
  'Exoprint',
  'Digital Flatbed Cutter',
  'acabamento_equip',
  'folha_plana',
  600,
  900,
  100,
  100,
  0,
  0,
  10,
  0.3,
  '["sem_impressao"]'::jsonb,
  '["meio_corte_adesivos", "corte_passante_caixas", "vinco_digital_embalagens", "corte_e_vinco_combinado"]'::jsonb,
  6,
  1,
  1.0,
  120, -- folhas/h
  'fls/h',
  0.85,
  1.8,
  52000,
  9000,
  60,
  160,
  4.48,
  68.00,
  '{"tipo": "hora_ferramenta", "custo_hora": 3.50}'::jsonb,
  '{"subtipo_equipamento": "Mesa de Corte e Vinco Digital", "camera_ccd": true, "ferramentas_instaladas": ["faca_oscilante", "rolete_vinco", "faca_arrasto_meio_corte"], "materiais": ["Papel Cartão até 400g", "Microondulado", "Adesivos Vinil / Papel", "Kraft"]}'::jsonb,
  true
);
