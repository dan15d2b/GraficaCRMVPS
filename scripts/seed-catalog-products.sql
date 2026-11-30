-- ==============================================================================
-- MODELOS DE ORÇAMENTO (PRODUTOS TÉCNICOS) - CONTCORTE / METRIKGRAF
-- Organização: 46380bfd-6e21-4fe8-8b87-3a875ceb7d3b
-- ==============================================================================

-- Remover modelos antigos se existirem para recriar limpo
DELETE FROM public.catalog_products 
WHERE organization_id = '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b';

INSERT INTO public.catalog_products (
  organization_id,
  codigo,
  nome,
  descricao,
  categoria,
  preco_cents,
  moeda,
  ativo,
  origem,
  config_tecnica_grafica
) VALUES

-- ------------------------------------------------------------------------------
-- 1. BANNER COM BASTÃO, PONTEIRAS E CORDÃO
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-CV-BANNER-BASTAO',
  'Banner em Lona com Bastão e Cordão',
  'Banner promocional em lona frontlight 440g com acabamento em bastão de madeira/tubete, ponteiras plásticas brancas, cordão de nylon para pendurar e bolsa soldada superior e inferior.',
  'comunicacao_visual',
  4500,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "banner",
    "largura_padrao_cm": 80,
    "altura_padrao_cm": 120,
    "sangria_padrao_mm": 50,
    "margem_padrao_pct": 45,
    "exige_paginas": false,
    "exige_vias": false,
    "trava_fibra": false,
    "banner_config": {
      "enabled": true,
      "tipo_bolsa": "cima_baixo",
      "sobra_bolsa_cm": 6,
      "incluir_bastao": true,
      "tipo_bastao": "madeira",
      "custo_bastao_metro": 1.20,
      "incluir_cordao": true,
      "custo_cordao_metro": 0.40,
      "incluir_ponteiras": true,
      "custo_ponteira_par": 0.80
    },
    "planos_padrao_json": [
      {
        "nome": "Banner 80x120cm em Lona Front 440g",
        "aplicacao": "comunicacao_visual",
        "largura_mm": 800,
        "altura_mm": 1200,
        "cores": "4x0",
        "familia_maquina": "grande_formato",
        "familia_substrato": "bobinas_vinis",
        "maquina_codigo": "MAQ-PLT-MIMAKICJV150",
        "maquina_nome": "Mimaki CJV 150-160 (Plotter de Impressão e Corte)",
        "substrato_codigo": null,
        "substrato_nome": "Lona Frontlight 440g Brilho (Bobina 1.52m × 50m)",
        "observacoes": "Bolsa soldada em cima e embaixo para passagem do bastão de madeira com ponteiras e cordão."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-CV-BOLSA-TUBO",
      "ACB-CV-BASTAO-BANNER"
    ]
  }'::jsonb
),

-- ------------------------------------------------------------------------------
-- 2. LONA COM BAINHA E ILHÓS (FAIXAS / PAINÉIS / GRANDE FORMATO)
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-CV-LONA-ILHOS',
  'Lona com Bainha Reforçada e Ilhós',
  'Faixa ou painel em lona frontlight 440g com bainha soldada eletronicamente em todo o perímetro e aplicação de ilhós niquelados para amarração e fixação.',
  'comunicacao_visual',
  7500,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "lona_ilhos",
    "largura_padrao_cm": 200,
    "altura_padrao_cm": 100,
    "sangria_padrao_mm": 40,
    "margem_padrao_pct": 42,
    "exige_paginas": false,
    "exige_vias": false,
    "trava_fibra": false,
    "lona_ilhos_config": {
      "enabled": true,
      "reforco_bainha": true,
      "sobra_bainha_cm": 4,
      "modo_ilhos": "espacamento",
      "espacamento_cm": 30,
      "custo_ilhos_unitario": 0.08
    },
    "planos_padrao_json": [
      {
        "nome": "Lona 2.00x1.00m com Bainha e Ilhós",
        "aplicacao": "comunicacao_visual",
        "largura_mm": 2000,
        "altura_mm": 1000,
        "cores": "4x0",
        "familia_maquina": "grande_formato",
        "familia_substrato": "bobinas_vinis",
        "maquina_codigo": "MAQ-PLT-MIMAKISWJ320",
        "maquina_nome": "Mimaki SWJ 320 (Plotter Solvente Grande Formato 3,20m)",
        "substrato_codigo": null,
        "substrato_nome": "Lona Frontlight 440g Brilho (Bobina 3.20m × 50m)",
        "observacoes": "Bainha perimetral com reforço de solda e ilhós nº 54 a cada 30cm."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-CV-BAINHA-SOLDA",
      "ACB-ILHOS-LONA-ALUM"
    ]
  }'::jsonb
),

-- ------------------------------------------------------------------------------
-- 3. PANFLETO / FLYER COMERCIAL (A6, A5, A4)
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-GRAF-PANFLETO',
  'Panfleto / Flyer Comercial (Couché)',
  'Panfleto impresso em alta definição na Xerox Versant 180 em papel couché com refile preciso em guilhotina industrial.',
  'grafica_rapida',
  12000,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "panfleto",
    "largura_padrao_cm": 15,
    "altura_padrao_cm": 21,
    "sangria_padrao_mm": 3,
    "margem_padrao_pct": 38,
    "exige_paginas": false,
    "exige_vias": false,
    "trava_fibra": true,
    "formatos_rapidos": [
      { "label": "A6 (10x15)", "w": 10, "h": 15 },
      { "label": "A5 (15x21)", "w": 15, "h": 21 },
      { "label": "A4 (21x29.7)", "w": 21, "h": 29.7 }
    ],
    "planos_padrao_json": [
      {
        "nome": "Formato A5 (15x21cm) Couché 150g",
        "aplicacao": "grafico",
        "largura_mm": 150,
        "altura_mm": 210,
        "cores": "4x4",
        "familia_maquina": "digital_folha",
        "familia_substrato": "papeis",
        "maquina_codigo": "MAQ-DIG-VERSANT180",
        "maquina_nome": "Xerox Versant 180 Press (Digital Produção Color)",
        "substrato_codigo": null,
        "substrato_nome": "Papel Couché Brilho 150g (Folha 660×960mm)",
        "observacoes": "Imposição automática na folha inteira SRA3/Formato com refile em guilhotina."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-REFILE-GUILHOTINA"
    ]
  }'::jsonb
),

-- ------------------------------------------------------------------------------
-- 4. CARTÃO DE VISITA PREMIUM (4X4 COUCHÉ 300G + BOPP + UV)
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-GRAF-CARTAO-PREMIUM',
  'Cartão de Visita Premium (BOPP Fosco + UV Localizado)',
  'Cartão de visita no formato padrão 9x5cm em couché pesado 300g com laminação fosca frente e verso e verniz UV com reserva de alto brilho.',
  'grafica_rapida',
  8500,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "cartao_visita",
    "largura_padrao_cm": 9,
    "altura_padrao_cm": 5,
    "sangria_padrao_mm": 3,
    "margem_padrao_pct": 45,
    "exige_paginas": false,
    "exige_vias": false,
    "trava_fibra": false,
    "planos_padrao_json": [
      {
        "nome": "Cartão 9x5cm Couché 300g",
        "aplicacao": "grafico",
        "largura_mm": 90,
        "altura_mm": 50,
        "cores": "4x4",
        "familia_maquina": "digital_folha",
        "familia_substrato": "papeis",
        "maquina_codigo": "MAQ-DIG-VERSANT180",
        "maquina_nome": "Xerox Versant 180 Press (Digital Produção Color)",
        "substrato_codigo": null,
        "substrato_nome": "Papel Couché Fosco 300g (Folha 660×960mm)",
        "observacoes": "Alta gramatura, laminação BOPP e verniz UV."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-BOPP-FOSCO",
      "ACB-VERNIZ-UV-LOCAL",
      "ACB-REFILE-GUILHOTINA"
    ]
  }'::jsonb
),

-- ------------------------------------------------------------------------------
-- 5. CARTÃO DE VISITA PADRÃO (4X0 OU 4X4 COUCHÉ 300G)
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-GRAF-CARTAO-PADRAO',
  'Cartão de Visita Padrão (Couché 300g)',
  'Cartão de visita clássico 9x5cm em papel couché 300g com corte preciso e entrega rápida.',
  'grafica_rapida',
  5500,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "cartao_visita",
    "largura_padrao_cm": 9,
    "altura_padrao_cm": 5,
    "sangria_padrao_mm": 3,
    "margem_padrao_pct": 40,
    "exige_paginas": false,
    "exige_vias": false,
    "trava_fibra": false,
    "planos_padrao_json": [
      {
        "nome": "Cartão 9x5cm Simples",
        "aplicacao": "grafico",
        "largura_mm": 90,
        "altura_mm": 50,
        "cores": "4x0",
        "familia_maquina": "digital_folha",
        "familia_substrato": "papeis",
        "maquina_codigo": "MAQ-DIG-VERSANT180",
        "maquina_nome": "Xerox Versant 180 Press (Digital Produção Color)",
        "substrato_codigo": null,
        "substrato_nome": "Papel Couché Brilho 300g (Folha 660×960mm)",
        "observacoes": "Corte reto em guilhotina."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-REFILE-GUILHOTINA"
    ]
  }'::jsonb
),

-- ------------------------------------------------------------------------------
-- 6. ADESIVO VINIL MEIO-CORTE / RÓTULOS (PRINT & CUT)
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-CV-ADESIVO-MEIOCORTE',
  'Adesivo Vinil com Meio-Corte (Rótulos e Etiquetas)',
  'Adesivos impressos em vinil monomérico em alta resolução com meio-corte eletrônico de precisão no contorno em qualquer formato.',
  'comunicacao_visual',
  6500,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "adesivo",
    "largura_padrao_cm": 5,
    "altura_padrao_cm": 5,
    "sangria_padrao_mm": 2,
    "margem_padrao_pct": 48,
    "exige_paginas": false,
    "exige_vias": false,
    "trava_fibra": false,
    "planos_padrao_json": [
      {
        "nome": "Adesivo Vinil Brilho Meio-Corte",
        "aplicacao": "comunicacao_visual",
        "largura_mm": 50,
        "altura_mm": 50,
        "cores": "4x0",
        "familia_maquina": "grande_formato",
        "familia_substrato": "bobinas_vinis",
        "maquina_codigo": "MAQ-PLT-MIMAKICJV150",
        "maquina_nome": "Mimaki CJV 150-160 (Plotter de Impressão e Corte)",
        "substrato_codigo": null,
        "substrato_nome": "Vinil Adesivo Branco Brilho Monomérico (Bobina 1.52m × 50m)",
        "observacoes": "Impressão e meio-corte eletrônico integrado com alinhamento por marcas ópticas."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-MEIO-CORTE"
    ]
  }'::jsonb
),

-- ------------------------------------------------------------------------------
-- 7. ADESIVO RECORTE ELETRÔNICO (PLOTTER NAGANO)
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-CV-ADESIVO-RECORTE',
  'Adesivo Vinil em Recorte Eletrônico (Vitrines / Frotas)',
  'Letras e logotipos recortados diretamente em vinil colorido, jateado ou blackout com depilação e máscara de transferência para aplicação.',
  'comunicacao_visual',
  5500,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "adesivo_recorte",
    "largura_padrao_cm": 100,
    "altura_padrao_cm": 50,
    "sangria_padrao_mm": 2,
    "margem_padrao_pct": 45,
    "exige_paginas": false,
    "exige_vias": false,
    "trava_fibra": false,
    "planos_padrao_json": [
      {
        "nome": "Recorte em Vinil com Máscara",
        "aplicacao": "comunicacao_visual",
        "largura_mm": 1000,
        "altura_mm": 500,
        "cores": "sem_impressao",
        "familia_maquina": "plotter_recorte",
        "familia_substrato": "bobinas_vinis",
        "maquina_codigo": "MAQ-PLT-NAGANO137",
        "maquina_nome": "Plotter de Recorte Nagano 137cm (Corte Útil até 120cm)",
        "substrato_codigo": null,
        "substrato_nome": "Vinil Adesivo Preto Fosco Blackout (Bobina 1.22m × 50m)",
        "observacoes": "Corte de vinil puro com lâmina de precisão, depilação e máscara."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-CV-DEPILACAO-MASCARA"
    ]
  }'::jsonb
),

-- ------------------------------------------------------------------------------
-- 8. PLACA DE SINALIZAÇÃO PVC EXPANDIDO
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-CV-PLACA-PVC',
  'Placa de Sinalização em PVC Expandido',
  'Placa rígida em PVC expandido 2mm/3mm/5mm adesivada com vinil impresso de alta resolução e corte em esquadro ou usinado na Router CNC.',
  'chapas_rigidas',
  6000,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "placa_rigida",
    "largura_padrao_cm": 60,
    "altura_padrao_cm": 40,
    "sangria_padrao_mm": 5,
    "margem_padrao_pct": 42,
    "exige_paginas": false,
    "exige_vias": false,
    "trava_fibra": false,
    "planos_padrao_json": [
      {
        "nome": "Placa 60x40cm PVC 3mm Adesivado",
        "aplicacao": "comunicacao_visual",
        "largura_mm": 600,
        "altura_mm": 400,
        "cores": "4x0",
        "familia_maquina": "router_cnc",
        "familia_substrato": "chapas_rigidas",
        "maquina_codigo": "MAQ-CNC-RHINO3000",
        "maquina_nome": "Router CNC Rhino 3000 (Mesa de Usinagem Rígidos)",
        "substrato_codigo": null,
        "substrato_nome": "Chapa de PVC Expandido Branco 3mm (1.22 × 2.44m)",
        "observacoes": "Corte na Router CNC com fresa de topo 3mm ou 4mm e adesivação frontal."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-CV-ADESIVACAO-CHAPA",
      "ACB-FITA-DF-VHB19"
    ]
  }'::jsonb
),

-- ------------------------------------------------------------------------------
-- 9. PLACA EM ACRÍLICO COM DISTANCIADORES INOX
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-CV-PLACA-ACRILICO',
  'Placa de Recepção em Acrílico com Distanciadores Inox',
  'Placa sofisticada em acrílico cast cristal de 3mm ou 5mm com polimento de borda, furação e kit de prolongadores em aço inox.',
  'chapas_rigidas',
  16000,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "placa_acrilico",
    "largura_padrao_cm": 50,
    "altura_padrao_cm": 30,
    "sangria_padrao_mm": 5,
    "margem_padrao_pct": 45,
    "exige_paginas": false,
    "exige_vias": false,
    "trava_fibra": false,
    "planos_padrao_json": [
      {
        "nome": "Placa 50x30cm Acrílico 3mm + 4 Inox",
        "aplicacao": "comunicacao_visual",
        "largura_mm": 500,
        "altura_mm": 300,
        "cores": "4x0",
        "familia_maquina": "router_cnc",
        "familia_substrato": "chapas_rigidas",
        "maquina_codigo": "MAQ-CNC-RHINO3000",
        "maquina_nome": "Router CNC Rhino 3000 (Mesa de Usinagem Rígidos)",
        "substrato_codigo": null,
        "substrato_nome": "Chapa de Acrílico Cast Cristal 3mm (1.00 × 2.00m)",
        "observacoes": "Furação para distanciadores de inox nos 4 cantos com recuo de 25mm."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-CV-DISTANCIADOR-INOX"
    ]
  }'::jsonb
),

-- ------------------------------------------------------------------------------
-- 10. LETRA-CAIXA / LOGOTIPO 3D (XPS / ACRÍLICO / PVC)
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-CV-LETRA-XPS',
  'Letra-Caixa / Logo 3D em XPS ou Acrílico (Router CNC)',
  'Letras e logotipos usinados em 3D em poliestireno extrudado XPS (25mm ou 50mm) ou acrílico para painéis internos e externos com fixação por fita VHB.',
  'chapas_rigidas',
  22000,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "letra_caixa",
    "largura_padrao_cm": 120,
    "altura_padrao_cm": 60,
    "sangria_padrao_mm": 5,
    "margem_padrao_pct": 48,
    "exige_paginas": false,
    "exige_vias": false,
    "trava_fibra": false,
    "planos_padrao_json": [
      {
        "nome": "Letras 3D em XPS 25mm",
        "aplicacao": "comunicacao_visual",
        "largura_mm": 1200,
        "altura_mm": 600,
        "cores": "sem_impressao",
        "familia_maquina": "router_cnc",
        "familia_substrato": "chapas_rigidas",
        "maquina_codigo": "MAQ-CNC-RHINO3000",
        "maquina_nome": "Router CNC Rhino 3000 (Mesa de Usinagem Rígidos)",
        "substrato_codigo": null,
        "substrato_nome": "Chapa de XPS 25mm Poliestireno Extrudado (0.60 × 1.20m)",
        "observacoes": "Usinagem CNC de alta precisão com fresa para espumas técnicas e aplicação de VHB."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-CV-LETRA-CAIXA",
      "ACB-FITA-DF-VHB19"
    ]
  }'::jsonb
),

-- ------------------------------------------------------------------------------
-- 11. FACHADA EM BANDEJA ACM COM ESTRUTURA METALON
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-CV-FACHADA-ACM',
  'Fachada em ACM (Bandeja Dobrada + Estrutura Metalon)',
  'Fachada comercial com estrutura metálica em tubos metalon galvanizados, bandejas usinadas em ACM 3mm com vinco V-Groove e fixação estrutural.',
  'fachadas',
  180000,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "fachada_acm",
    "largura_padrao_cm": 400,
    "altura_padrao_cm": 120,
    "sangria_padrao_mm": 40,
    "margem_padrao_pct": 40,
    "exige_paginas": false,
    "exige_vias": false,
    "trava_fibra": false,
    "planos_padrao_json": [
      {
        "nome": "Fachada ACM 4.00x1.20m com Metalon",
        "aplicacao": "fachada",
        "largura_mm": 4000,
        "altura_mm": 1200,
        "cores": "sem_impressao",
        "familia_maquina": "router_cnc",
        "familia_substrato": "chapas_rigidas",
        "maquina_codigo": "MAQ-CNC-RHINO3000",
        "maquina_nome": "Router CNC Rhino 3000 (Mesa de Usinagem Rígidos)",
        "substrato_codigo": null,
        "substrato_nome": "Chapa de ACM 3mm com Lâmina 0.21mm (1.22 × 5.00m)",
        "observacoes": "Bandeja ACM com abas de 35mm dobradas a 90° e chassi estrutural em metalon 20x20 chapa 18."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-CV-USINAGEM-ACM",
      "ACB-CV-ESTRUTURA-METALON",
      "ACB-CV-INSTALACAO-CAMPO"
    ]
  }'::jsonb
),

-- ------------------------------------------------------------------------------
-- 12. FOLDER COM DOBRA (1 OU 2 DOBRAS / SANFONA)
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-GRAF-FOLDER-DOBRA',
  'Folder Institucional com Dobras (Couché 170g)',
  'Folder com 1 dobra (4 páginas) ou 2 dobras (6 páginas) em papel couché encorpado com vinco prévio para evitar quebra de toner e dobra precisa.',
  'grafica_rapida',
  18000,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "folder",
    "largura_padrao_cm": 29.7,
    "altura_padrao_cm": 21,
    "sangria_padrao_mm": 3,
    "margem_padrao_pct": 36,
    "exige_paginas": true,
    "exige_vias": false,
    "trava_fibra": true,
    "planos_padrao_json": [
      {
        "nome": "A4 Aberto (29.7x21cm) com 1 Dobra",
        "aplicacao": "grafico",
        "largura_mm": 297,
        "altura_mm": 210,
        "cores": "4x4",
        "familia_maquina": "digital_folha",
        "familia_substrato": "papeis",
        "maquina_codigo": "MAQ-DIG-VERSANT180",
        "maquina_nome": "Xerox Versant 180 Press (Digital Produção Color)",
        "substrato_codigo": null,
        "substrato_nome": "Papel Couché Fosco 170g (Folha 660×960mm)",
        "observacoes": "Respeitar o sentido da fibra do papel no sentido do vinco."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-VINCO-AUTO",
      "ACB-DOBRA-AUTOMATICA",
      "ACB-REFILE-GUILHOTINA"
    ]
  }'::jsonb
),

-- ------------------------------------------------------------------------------
-- 13. CATÁLOGO / REVISTA COM GRAMPO CANOA
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-GRAF-REVISTA-CANOA',
  'Revista / Catálogo com Grampo Canoa',
  'Catálogo grampeado a cavalo com capa em couché 250g com laminação BOPP e miolo em couché 115g/150g com refile trilateral.',
  'editorial',
  42000,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "revista",
    "largura_padrao_cm": 21,
    "altura_padrao_cm": 29.7,
    "sangria_padrao_mm": 4,
    "margem_padrao_pct": 32,
    "exige_paginas": true,
    "exige_vias": false,
    "trava_fibra": true,
    "planos_padrao_json": [
      {
        "nome": "Capa Couché 250g + Miolo Couché 150g",
        "aplicacao": "editorial",
        "largura_mm": 210,
        "altura_mm": 297,
        "cores": "4x4",
        "familia_maquina": "digital_folha",
        "familia_substrato": "papeis",
        "maquina_codigo": "MAQ-DIG-VERSANT180",
        "maquina_nome": "Xerox Versant 180 Press (Digital Produção Color)",
        "substrato_codigo": null,
        "substrato_nome": "Papel Couché Brilho 150g (Folha 660×960mm)",
        "observacoes": "Múltiplos de 4 páginas no miolo com dobra e grampo canoa central."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-BOPP-FOSCO",
      "ACB-GRAMPO-CANOA",
      "ACB-REFILE-GUILHOTINA"
    ]
  }'::jsonb
),

-- ------------------------------------------------------------------------------
-- 14. APOSTILA / CADERNO COM WIRE-O OU ESPIRAL
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-GRAF-APOSTILA-WIREO',
  'Apostila / Manual com Encadernação Wire-o / Espiral',
  'Apostilas de treinamento, manuais ou cadernos com furação na Furadora Lassane e encadernação em garras metálicas Wire-o ou espiral com capas plásticas.',
  'editorial',
  2800,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "apostila",
    "largura_padrao_cm": 21,
    "altura_padrao_cm": 29.7,
    "sangria_padrao_mm": 3,
    "margem_padrao_pct": 35,
    "exige_paginas": true,
    "exige_vias": false,
    "trava_fibra": false,
    "planos_padrao_json": [
      {
        "nome": "Apostila A4 Miolo Offset 75g",
        "aplicacao": "editorial",
        "largura_mm": 210,
        "altura_mm": 297,
        "cores": "1x1",
        "familia_maquina": "copiadora_pb",
        "familia_substrato": "papeis",
        "maquina_codigo": "MAQ-DIG-RICOHMP6000",
        "maquina_nome": "Ricoh Aficio MP 6000 (Monocromática Alta Produção)",
        "substrato_codigo": null,
        "substrato_nome": "Papel Offset Alcalino 75g (Folha 660×960mm)",
        "observacoes": "Impressão rápida P&B na Ricoh e furação na furadora de Wire-o Lassane."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-ENCAD-WIREO",
      "ACB-REFILE-GUILHOTINA"
    ]
  }'::jsonb
),

-- ------------------------------------------------------------------------------
-- 15. BLOCO / TALÃO DE PEDIDOS AUTOCOPIATIVO (COM SERRILHA E NUMERAÇÃO)
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-GRAF-TALAO-PEDIDO',
  'Bloco / Talão de Pedidos Autocopiativo (2 ou 3 vias)',
  'Talões de pedidos, ordens de serviço ou notas de entrega em papel autocopiativo ou offset com numeração sequencial, serrilha destacável e blocagem com cola especial.',
  'grafica_rapida',
  3500,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "talao",
    "largura_padrao_cm": 15,
    "altura_padrao_cm": 21,
    "sangria_padrao_mm": 3,
    "margem_padrao_pct": 38,
    "exige_paginas": false,
    "exige_vias": true,
    "trava_fibra": true,
    "planos_padrao_json": [
      {
        "nome": "Talão A5 (15x21cm) 50x2 vias",
        "aplicacao": "grafico",
        "largura_mm": 150,
        "altura_mm": 210,
        "cores": "1x0",
        "familia_maquina": "digital_folha",
        "familia_substrato": "papeis",
        "maquina_codigo": "MAQ-DIG-KONICAC452",
        "maquina_nome": "Konica Minolta Bizhub C452 (Multifuncional Color/PB)",
        "substrato_codigo": null,
        "substrato_nome": "Papel Offset Alcalino 75g (Folha 660×960mm)",
        "observacoes": "Impressão de vias com numeração, picote e colagem com gaze reforçada."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-NUMERACAO",
      "ACB-SERRILHA-PICOTE",
      "ACB-BLOCAGEM-COLA",
      "ACB-REFILE-GUILHOTINA"
    ]
  }'::jsonb
),

-- ------------------------------------------------------------------------------
-- 16. EMBALAGEM / CAIXA PERSONALIZADA (CORTE E VINCO EXOPRINT)
-- ------------------------------------------------------------------------------
(
  '46380bfd-6e21-4fe8-8b87-3a875ceb7d3b',
  'PROD-GRAF-EMBALAGEM-EXOPRINT',
  'Caixa / Embalagem com Corte e Vinco Digital Exoprint',
  'Caixas, cartuchos ou tags personalizadas em papel cartão duplex/triplex 300g/350g cortadas e vincadas com precisão na máquina digital Exoprint (sem necessidade de faca física).',
  'embalagem_montagem',
  4800,
  'BRL',
  true,
  'sistema',
  '{
    "tipo_produto": "embalagem",
    "largura_padrao_cm": 25,
    "altura_padrao_cm": 35,
    "sangria_padrao_mm": 3,
    "margem_padrao_pct": 42,
    "exige_paginas": false,
    "exige_vias": false,
    "trava_fibra": true,
    "planos_padrao_json": [
      {
        "nome": "Cartucho em Cartão Triplex 300g",
        "aplicacao": "grafico",
        "largura_mm": 250,
        "altura_mm": 350,
        "cores": "4x0",
        "familia_maquina": "corte_vinco",
        "familia_substrato": "papeis",
        "maquina_codigo": "MAQ-CV-EXOPRINT",
        "maquina_nome": "Corte e Vinco Digital Exoprint (Mesa de Corte e Vinco Automática)",
        "substrato_codigo": null,
        "substrato_nome": "Papel Cartão Triplex 300g (Folha 660×960mm)",
        "observacoes": "Corte de contorno e vinco digital automático sem custo de faca gráfica."
      }
    ],
    "acabamentos_padrao_codigos": [
      "ACB-CORTE-VINCO-DIGITAL",
      "ACB-BOPP-FOSCO"
    ]
  }'::jsonb
);
