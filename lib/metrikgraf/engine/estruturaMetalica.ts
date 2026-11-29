import { round } from "./math";

export interface EstruturaMetalonInput {
  larguraCm: number;
  alturaCm: number;
  /** 0 para quadro plano; >0 para Totem/Caixa 3D com frente, verso e travessas de profundidade. */
  profundidadeCm?: number;
  /** Recuo por lado (cm) para a estrutura vestir por dentro de bandejas ACM (ex.: 1 cm/lado -> -2 cm na largura e altura). */
  recuoPerimetralCm?: number;
  /** Largura da face do tubo (mm), ex.: 20 para Metalon 20x20. */
  perfilLarguraMm: number;
  /** Altura do tubo (mm) descontada na longarina topo/base, ex.: 20 -> 100 - 2*2 = 96 cm. */
  perfilAlturaMm: number;
  /** Espaçamento máximo (cm) entre montantes verticais (ex.: 100 cm = 1 barra a cada metro). */
  espacamentoVerticalMaxCm: number;
  /** Espaçamento máximo (cm) antes de exigir reforço horizontal intermediário (ex.: 120 cm). */
  espacamentoHorizontalMaxCm?: number;
  /** Sobrescreve manualmente o número total de montantes verticais (mínimo 2). */
  montantesVerticaisOverride?: number | null;
  /** Comprimento da barra inteira no estoque (padrão 600 cm = 6 m). */
  comprimentoBarraEstoqueCm?: number;
  kerfSerraMm?: number;
  quantidadeEstruturas?: number;
  custoPorBarra?: number;
  pesoPorMetroKg?: number;
}

export interface PecaCorteMetalon {
  tipo: "longarina_horizontal" | "montante_vertical" | "reforco_horizontal" | "travessa_profundidade";
  descricao: string;
  quantidade: number;
  comprimentoCm: number;
  totalMetros: number;
}

export interface BarraPlanoCorte {
  barraIndice: number;
  comprimentoBarraCm: number;
  cortes: Array<{ label: string; comprimentoCm: number }>;
  comprimentoUsadoCm: number;
  sobraRetalhoCm: number;
  aproveitamentoPct: number;
}

export interface ResultadoEstruturaMetalon {
  larguraPlacaCm: number;
  alturaPlacaCm: number;
  recuoPerimetralCm: number;
  larguraCm: number;
  alturaCm: number;
  profundidadeCm: number;
  perfilLabel: string;
  perfilEspessuraCm: number;
  /** Comprimento interno dos montantes verticais já descontando topo e base (`altura - 2*perfil`). */
  comprimentoMontanteCm: number;
  totalMontantesVerticaisPorQuadro: number;
  totalReforcosHorizontaisPorQuadro: number;
  vaoVerticalCm: number;
  posicoesVerticaisCm: number[];
  posicoesHorizontaisCm: number[];
  pecasCorte: PecaCorteMetalon[];
  barrasPlanoCorte: BarraPlanoCorte[];
  totalBarrasEstoque: number;
  metrosLinearesTotais: number;
  aproveitamentoBarrasPct: number;
  pesoTotalKg: number;
  custoMaterialMetalon: number;
}

/**
 * Calcula estrutura metálica em Metalon para fachadas, placas e totens 3D:
 * - Desconta automaticamente a espessura das longarinas topo/base (`altura - 2 × perfilCm`);
 * - Distribui montantes verticais e reforços horizontais conforme espaçamento máximo ou override;
 * - Gera plano de corte otimizado (1D Bin Packing) em barras comerciais de 6 metros.
 */
export function calcularEstruturaMetalon(input: EstruturaMetalonInput): ResultadoEstruturaMetalon {
  const larguraPlacaCm = Math.max(10, input.larguraCm);
  const alturaPlacaCm = Math.max(10, input.alturaCm);
  const recuoPerimetralCm = round(Math.max(0, input.recuoPerimetralCm ?? 0), 2);
  const w = round(Math.max(10, larguraPlacaCm - 2 * recuoPerimetralCm), 2);
  const h = round(Math.max(10, alturaPlacaCm - 2 * recuoPerimetralCm), 2);
  const prof = Math.max(0, input.profundidadeCm ?? 0);
  const eh3d = prof > 0;
  const numQuadros = eh3d ? 2 : 1;
  const qty = Math.max(1, Math.trunc(input.quantidadeEstruturas ?? 1) || 1);

  const perfilEspCm = round(Math.max(0.5, input.perfilAlturaMm / 10), 2);
  const perfilLargCm = round(Math.max(0.5, input.perfilLarguraMm / 10), 2);
  const barraEstoqueCm = Math.max(100, input.comprimentoBarraEstoqueCm ?? 600);
  const kerfCm = Math.max(0, (input.kerfSerraMm ?? 2) / 10);

  const comprimentoMontanteCm = round(Math.max(2, h - 2 * perfilEspCm), 2);

  const espV = Math.max(20, input.espacamentoVerticalMaxCm || 100);
  const autoVaosV = Math.max(1, Math.ceil(w / espV));
  const autoMontantes = autoVaosV + 1;

  const totalMontantesVerticaisPorQuadro =
    input.montantesVerticaisOverride && input.montantesVerticaisOverride >= 2
      ? Math.trunc(input.montantesVerticaisOverride)
      : autoMontantes;

  const vaosV = Math.max(1, totalMontantesVerticaisPorQuadro - 1);
  const vaoVerticalCm = round((w - totalMontantesVerticaisPorQuadro * perfilLargCm) / vaosV, 1);

  const posicoesVerticaisCm: number[] = [];
  for (let i = 0; i < totalMontantesVerticaisPorQuadro; i++) {
    const center =
      i === 0
        ? perfilLargCm / 2
        : i === totalMontantesVerticaisPorQuadro - 1
          ? w - perfilLargCm / 2
          : ((w - perfilLargCm) * i) / vaosV + perfilLargCm / 2;
    posicoesVerticaisCm.push(round(center, 2));
  }

  const espH = Math.max(30, input.espacamentoHorizontalMaxCm ?? 120);
  const vaosH = Math.max(1, Math.ceil(h / espH));
  const totalReforcosHorizontaisPorQuadro = Math.max(0, vaosH - 1);

  const posicoesHorizontaisCm: number[] = [round(perfilEspCm / 2, 2)];
  for (let r = 1; r <= totalReforcosHorizontaisPorQuadro; r++) {
    posicoesHorizontaisCm.push(round((h * r) / vaosH, 2));
  }
  posicoesHorizontaisCm.push(round(h - perfilEspCm / 2, 2));

  const pecasCorte: PecaCorteMetalon[] = [
    {
      tipo: "longarina_horizontal",
      descricao: `Longarina Horizontal (Topo/Base)`,
      quantidade: 2 * numQuadros * qty,
      comprimentoCm: round(w, 2),
      totalMetros: round((2 * numQuadros * qty * w) / 100, 2),
    },
    {
      tipo: "montante_vertical",
      descricao: `Montante / Reforço Vertical (desconto ${round(2 * perfilEspCm, 1)} cm)`,
      quantidade: totalMontantesVerticaisPorQuadro * numQuadros * qty,
      comprimentoCm: comprimentoMontanteCm,
      totalMetros: round(
        (totalMontantesVerticaisPorQuadro * numQuadros * qty * comprimentoMontanteCm) / 100,
        2
      ),
    },
  ];

  if (totalReforcosHorizontaisPorQuadro > 0) {
    const compReforcoHCm = round(
      Math.max(2, (w - totalMontantesVerticaisPorQuadro * perfilLargCm) / vaosV),
      2
    );
    const qtdReforcos = totalReforcosHorizontaisPorQuadro * vaosV * numQuadros * qty;
    pecasCorte.push({
      tipo: "reforco_horizontal",
      descricao: `Reforço Horizontal Intermediário (${vaosV} vãos)`,
      quantidade: qtdReforcos,
      comprimentoCm: compReforcoHCm,
      totalMetros: round((qtdReforcos * compReforcoHCm) / 100, 2),
    });
  }

  if (eh3d) {
    const compProfCm = round(Math.max(2, prof - 2 * perfilEspCm), 2);
    const qtdTravessas = totalMontantesVerticaisPorQuadro * 2 * qty;
    pecasCorte.push({
      tipo: "travessa_profundidade",
      descricao: "Travessa de Profundidade (3D / Totem)",
      quantidade: qtdTravessas,
      comprimentoCm: compProfCm,
      totalMetros: round((qtdTravessas * compProfCm) / 100, 2),
    });
  }

  const cortesIndividuais: Array<{ label: string; comprimentoCm: number }> = [];
  for (const peca of pecasCorte) {
    for (let i = 0; i < peca.quantidade; i++) {
      if (peca.comprimentoCm <= barraEstoqueCm) {
        cortesIndividuais.push({
          label: `${peca.comprimentoCm} cm`,
          comprimentoCm: peca.comprimentoCm,
        });
      } else {
        let restante = peca.comprimentoCm;
        while (restante > 0.1) {
          const seg = round(Math.min(barraEstoqueCm, restante), 2);
          cortesIndividuais.push({ label: `${seg} cm (emenda)`, comprimentoCm: seg });
          restante = round(restante - seg, 2);
        }
      }
    }
  }

  cortesIndividuais.sort((a, b) => b.comprimentoCm - a.comprimentoCm);

  const barras: BarraPlanoCorte[] = [];
  for (const corte of cortesIndividuais) {
    let alocada = false;
    for (const barra of barras) {
      const custoKerf = barra.cortes.length > 0 ? kerfCm : 0;
      if (barra.comprimentoUsadoCm + custoKerf + corte.comprimentoCm <= barraEstoqueCm + 0.01) {
        barra.cortes.push(corte);
        barra.comprimentoUsadoCm = round(barra.comprimentoUsadoCm + custoKerf + corte.comprimentoCm, 2);
        barra.sobraRetalhoCm = round(Math.max(0, barraEstoqueCm - barra.comprimentoUsadoCm), 2);
        barra.aproveitamentoPct = round((barra.comprimentoUsadoCm / barraEstoqueCm) * 100, 1);
        alocada = true;
        break;
      }
    }
    if (!alocada) {
      const usado = round(corte.comprimentoCm, 2);
      barras.push({
        barraIndice: barras.length + 1,
        comprimentoBarraCm: barraEstoqueCm,
        cortes: [corte],
        comprimentoUsadoCm: usado,
        sobraRetalhoCm: round(Math.max(0, barraEstoqueCm - usado), 2),
        aproveitamentoPct: round((usado / barraEstoqueCm) * 100, 1),
      });
    }
  }

  const metrosLinearesTotais = round(
    pecasCorte.reduce((s, p) => s + p.totalMetros, 0),
    2
  );
  const totalMetrosComprados = (barras.length * barraEstoqueCm) / 100;
  const aproveitamentoBarrasPct =
    totalMetrosComprados > 0 ? round((metrosLinearesTotais / totalMetrosComprados) * 100, 1) : 0;
  const pesoPorMetro = input.pesoPorMetroKg ?? 1.03;
  const pesoTotalKg = round(metrosLinearesTotais * pesoPorMetro, 2);
  const custoPorBarra = input.custoPorBarra ?? 54.0;
  const custoMaterialMetalon = round(barras.length * custoPorBarra, 2);

  return {
    larguraPlacaCm,
    alturaPlacaCm,
    recuoPerimetralCm,
    larguraCm: w,
    alturaCm: h,
    profundidadeCm: prof,
    perfilLabel: `Metalon ${input.perfilLarguraMm}×${input.perfilAlturaMm} mm`,
    perfilEspessuraCm: perfilEspCm,
    comprimentoMontanteCm,
    totalMontantesVerticaisPorQuadro,
    totalReforcosHorizontaisPorQuadro,
    vaoVerticalCm,
    posicoesVerticaisCm,
    posicoesHorizontaisCm,
    pecasCorte,
    barrasPlanoCorte: barras,
    totalBarrasEstoque: barras.length,
    metrosLinearesTotais,
    aproveitamentoBarrasPct,
    pesoTotalKg,
    custoMaterialMetalon,
  };
}
