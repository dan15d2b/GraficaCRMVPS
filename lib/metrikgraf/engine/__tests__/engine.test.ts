import { describe, expect, it } from "vitest";
import {
  avaliarFormula,
  calcularMapaRkw,
  calcularOpcoesNesting,
  calcularPlanoConsumo,
  calcularPrecoFinal,
  parseFormulaAst,
  type ConfigFinanceiraHierarquia,
  type MaquinaGeometriaInput,
  type SubstratoGeometriaInput,
} from "@/lib/metrikgraf/engine";

describe("Motor RKW — Doc 02 §1.3 (Exemplo Numérico Verificável)", () => {
  it("calcula exatamente R$ 67,75/h no CC-DIG e R$ 84,50/h na Xerox Versant 180", () => {
    const mapa = calcularMapaRkw(
      [
        {
          id: "cc-dig",
          codigo: "CC-DIG",
          nome: "Impressão Digital",
          tipoCentro: "produtivo",
          horasDisponiveisMes: 200,
          eficienciaOperacionalPct: 80,
          areaM2: 40,
          consumoKwhInstalado: 15,
          numeroFuncionarios: 2,
          pesoRateioIndireto: 0.3,
        },
        {
          id: "cc-outros",
          codigo: "CC-OUTROS",
          nome: "Outros Setores",
          tipoCentro: "produtivo",
          horasDisponiveisMes: 200,
          eficienciaOperacionalPct: 80,
          areaM2: 100,
          consumoKwhInstalado: 30,
          numeroFuncionarios: 4,
          pesoRateioIndireto: 0.7,
        },
        {
          id: "cc-adm",
          codigo: "CC-ADM",
          nome: "Admin & Comercial",
          tipoCentro: "auxiliar_rateio",
          horasDisponiveisMes: 0,
          eficienciaOperacionalPct: 0,
          areaM2: 30,
          consumoKwhInstalado: 5,
          numeroFuncionarios: 2,
          pesoRateioIndireto: 0,
        },
      ],
      [
        {
          id: "d1",
          centroCustoId: "cc-dig",
          categoria: "Salários e encargos",
          descricao: "Equipe CC-DIG",
          valorMensal: 7420,
          criterioRateio: "direto_cc",
          ratearEntreProdutivos: false,
        },
        {
          id: "d2",
          centroCustoId: "cc-adm",
          categoria: "Despesas administrativas",
          descricao: "Admin + Comercial",
          valorMensal: 11400,
          criterioRateio: "peso_produtivo",
          ratearEntreProdutivos: true,
        },
      ],
      [
        {
          id: "maq-v180",
          nome: "Xerox Versant 180",
          centroCustoId: "cc-dig",
          valorEquipamento: 180000,
          valorResidual: 19200,
          vidaUtilMeses: 60,
          horasMesReferencia: 160,
        },
      ]
    );

    const ccDig = mapa.centros.find((c) => c.codigo === "CC-DIG")!;
    expect(ccDig.horasEfetivasMes).toBe(160);
    expect(ccDig.custoDiretoMensal).toBe(7420);
    expect(ccDig.custoIndiretoRateado).toBe(3420);
    expect(ccDig.custoHoraBaseSetor).toBe(67.75);

    const maq = mapa.maquinas[0]!;
    expect(maq.custoHoraSetorBase).toBe(67.75);
    expect(maq.depreciacaoHora).toBe(16.75);
    expect(maq.custoHoraRkwCalculado).toBe(84.5);
    expect(maq.custoHoraRkwEfetivo).toBe(84.5);
  });
});

describe("Motor Híbrido (Nesting + Consumo + Precificador) — Doc 02 §2", () => {
  const maqDigital: MaquinaGeometriaInput = {
    nome: "Xerox Versant 180",
    tipoAlimentacao: "folha_plana",
    formatoMaxWMm: 330,
    formatoMaxHMm: 488,
    formatoMinWMm: 140,
    formatoMinHMm: 182,
    pincaMm: 10,
    contrapincaMm: 5,
    margemLateralMm: 5,
    kerfMm: 0,
  };

  const couche170: SubstratoGeometriaInput = {
    nome: "Couchê Brilho 170g (66x96)",
    formatoTipo: "folha",
    larguraMm: 660,
    alturaMm: 960,
    sentidoFibra: "longa",
    aceitaRetalhoUtil: true,
    retalhoMinWMm: 150,
    retalhoMinHMm: 210,
  };

  it("reproduz o Folder A4 1.000 un 4x4 com exatidão matemática", () => {
    const opcoes = calcularOpcoesNesting(couche170, maqDigital, {
      larguraFinalMm: 210,
      alturaFinalMm: 297,
      sangriaMm: 3,
      calhaEntrePecasMm: 0,
      travaFibra: false,
    });

    const formato4 = opcoes.find((o) => o.corteMae.formatoN === 4 && o.pecasPorFace === 2);
    expect(formato4).toBeDefined();
    expect(formato4!.manchaUtilLarguraMm).toBe(320);
    expect(formato4!.manchaUtilAlturaMm).toBe(465);
    expect(formato4!.pecasSvg).toHaveLength(2);
    for (const p of formato4!.pecasSvg) {
      expect(p.yMm).toBeGreaterThanOrEqual(10);
    }

    const consumo = calcularPlanoConsumo(
      {
        nomePlano: "Folder A4",
        tiragem: 1000,
        paginasOuVias: 1,
        ehPaginado: false,
        cores: "4x4",
        densidade: "Media",
        espessuraSubstratoMm: 0.14,
        custoUnitarioSubstrato: 1.42,
        unidadeCompraSubstrato: "folha",
        tempoAcertoMin: 10,
        perdaAcertoFixa: 0,
        perdaVariavelMaquinaPct: 5,
        quebraAcabamentosCascataPct: 0,
        acertoFixoAcabamentosFolhas: 0,
        velocidadeNominal: 1800,
        unidadeVelocidade: "fls/h",
        fatorEficiencia: 0.85,
        custoHoraRkwEfetivo: 84.5,
        tipoInsumoMaquina: "clique_digital",
        valorInsumoBase: 0.22,
        valorInsumoExtra: 0,
      },
      formato4!,
      { horasMaquinaOverride: 0.57 }
    );

    expect(consumo.folhasOuChapasLiquidasMaquina).toBe(500);
    expect(consumo.folhasOuChapasPerda).toBe(25);
    expect(consumo.folhasOuChapasBrutasMaquina).toBe(525);
    expect(consumo.folhasOuChapasInteirasEstoque).toBe(132);
    expect(consumo.custoSubstrato).toBe(187.44);
    expect(consumo.custoImpressaoInsumos).toBe(231.0);
    expect(consumo.custoHoraMaquinaRkw).toBe(48.17);

    const config: ConfigFinanceiraHierarquia = {
      margemGlobalPct: 35.0,
      margemMinimaAlertaPct: 20.0,
      impostosGlobalPct: 14.7,
      taxaPixPct: 0,
      taxaDinheiroPct: 0,
      taxaDebitoPct: 1.49,
      taxasCreditoParcelasPct: { 1: 3.19, 3: 5.99 },
    };

    const preco = calcularPrecoFinal({
      quantidadeItem: 1000,
      custoMaterial: consumo.custoSubstrato + consumo.custoImpressaoInsumos,
      custoMaquinaRkw: consumo.custoHoraMaquinaRkw,
      custoAcabamentos: 265.0,
      custoInstalacao: 0,
      config,
      formaPagamento: "Pix",
    });

    expect(preco.custoProducaoTotal).toBe(731.61);
    expect(preco.valorVendaFinalComTaxas).toBe(1454.49);
    expect(preco.valorUnitarioFinal).toBe(1.4545);
    expect(preco.lucroLiquidoReal).toBe(509.07);
    expect(preco.margemRealSobreVendaPct).toBe(35.0);
    expect(preco.semaforoMargem).toBe("indigo_saudavel");
  });

  it("respeita travaFibra bloqueando rotação de 90° e modo misto", () => {
    const opcoes = calcularOpcoesNesting(couche170, maqDigital, {
      larguraFinalMm: 210,
      alturaFinalMm: 297,
      sangriaMm: 3,
      calhaEntrePecasMm: 0,
      travaFibra: true,
    });
    expect(opcoes.length).toBeGreaterThan(0);
    for (const o of opcoes) {
      expect(o.orientacao).toBe("Retrato0");
    }
  });

  it("calcula Nesting e consumo em modo Bobina / Grande Formato", () => {
    const plotter: MaquinaGeometriaInput = {
      nome: "Mimaki CJV150-160",
      tipoAlimentacao: "bobina_rolo",
      formatoMaxWMm: 1600,
      formatoMaxHMm: 50000,
      formatoMinWMm: 200,
      formatoMinHMm: 100,
      pincaMm: 0,
      contrapincaMm: 0,
      margemLateralMm: 15,
      kerfMm: 2,
    };
    const vinil: SubstratoGeometriaInput = {
      nome: "Vinil Adesivo 1,52m",
      formatoTipo: "bobina",
      larguraMm: 1520,
      alturaMm: 50000,
      sentidoFibra: "livre",
      aceitaRetalhoUtil: false,
      retalhoMinWMm: 0,
      retalhoMinHMm: 0,
    };

    const opcoes = calcularOpcoesNesting(vinil, plotter, {
      larguraFinalMm: 500,
      alturaFinalMm: 500,
      sangriaMm: 3,
      calhaEntrePecasMm: 5,
      travaFibra: false,
    });

    expect(opcoes[0]).toBeDefined();
    expect(opcoes[0]!.corteMae.nomeFormato).toContain("Bobina");
    expect(opcoes[0]!.colunas).toBeGreaterThanOrEqual(2);
  });

  it("classifica semáforo sem cor verde (índigo, âmbar, coral)", () => {
    const baseCfg: ConfigFinanceiraHierarquia = {
      margemGlobalPct: 35,
      margemMinimaAlertaPct: 20,
      impostosGlobalPct: 14.7,
      taxaPixPct: 0,
      taxaDinheiroPct: 0,
      taxaDebitoPct: 1.49,
      taxasCreditoParcelasPct: { 1: 3.19 },
    };

    const ambar = calcularPrecoFinal({
      quantidadeItem: 100,
      custoMaterial: 100,
      custoMaquinaRkw: 50,
      custoAcabamentos: 0,
      custoInstalacao: 0,
      config: { ...baseCfg, margemTelaOverridePct: 22 },
      formaPagamento: "Pix",
    });
    expect(ambar.semaforoMargem).toBe("ambar_atencao");

    const coral = calcularPrecoFinal({
      quantidadeItem: 100,
      custoMaterial: 100,
      custoMaquinaRkw: 50,
      custoAcabamentos: 0,
      custoInstalacao: 0,
      config: { ...baseCfg, margemTelaOverridePct: 12 },
      formaPagamento: "Pix",
    });
    expect(coral.semaforoMargem).toBe("coral_abaixo_minimo");
  });
});

describe("Motor de Fórmulas Configuráveis (AST Seguro sem eval)", () => {
  it("avalia expressão válida respeitando precedência e funções permitidas", () => {
    const res = avaliarFormula(
      "(SETUP_H * CUSTO_HORA_RKW) + ((AREA_M2 * QTD / max(VELOCIDADE, 1)) * CUSTO_HORA_RKW) + (AREA_M2 * QTD * CUSTO_INSUMO)",
      {
        SETUP_H: 0.25,
        CUSTO_HORA_RKW: 40,
        AREA_M2: 0.5,
        QTD: 100,
        VELOCIDADE: 100,
        CUSTO_INSUMO: 2,
      }
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.valor).toBe(130);
    }
  });

  it("rejeita divisão por zero, variáveis desconhecidas e código arbitrário", () => {
    const divZero = avaliarFormula("CUSTO_INSUMO / QTD", { CUSTO_INSUMO: 10, QTD: 0 });
    expect(divZero.ok).toBe(false);

    expect(() => parseFormulaAst("VAR_INEXISTENTE * 2")).toThrow();
    expect(() => parseFormulaAst("process.exit(1)")).toThrow();
    expect(() => parseFormulaAst("alert(1)")).toThrow();
  });
});
