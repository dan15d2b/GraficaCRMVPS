import { describe, expect, it } from "vitest";
import {
  calcularEstruturaMetalon,
  calcularNestingBobina,
  calcularNestingChapaAcm,
  calcularNestingMultiPlanoBobina,
  calcularNestingMultiPlanoChapa,
} from "@/lib/metrikgraf/engine";

describe("Módulo 2 — Bobina / Grande Formato (com emendas e rotação)", () => {
  it("aproveita rotação 90° em placa 300×100cm + 5cm dobra na bobina 1,60m sem emenda", () => {
    const res = calcularNestingBobina({
      larguraPecaCm: 300,
      alturaPecaCm: 100,
      sangriaMm: 50,
      quantidade: 1,
      bocaBobinaCm: 160,
      margemLateralMm: 10,
      perdaInicialMetros: 0.5,
    });

    expect(res.precisaEmenda).toBe(false);
    expect(res.numeroFaixas).toBe(1);
    expect(res.rotacionada90).toBe(true);
    expect(res.metrosLinearesLiquidos).toBeCloseTo(3.1, 2);
    expect(res.metrosLinearesBrutos).toBeCloseTo(3.6, 2);
  });

  it("calcula emendas com sobreposição quando largura e altura excedem a boca da bobina", () => {
    const res = calcularNestingBobina({
      larguraPecaCm: 400,
      alturaPecaCm: 250,
      sangriaMm: 0,
      quantidade: 1,
      bocaBobinaCm: 160,
      margemLateralMm: 10,
      sobreposicaoEmendaMm: 20,
      perdaInicialMetros: 0.5,
    });

    expect(res.precisaEmenda).toBe(true);
    expect(res.numeroFaixas).toBeGreaterThanOrEqual(2);
    expect(res.faixas.length).toBe(res.numeroFaixas);
    expect(res.metrosQuadradosTotais).toBeGreaterThan(10);
  });

  it("agrupa múltiplos planos no mesmo adesivo/bobina economizando metragem linear", () => {
    const res = calcularNestingMultiPlanoBobina({
      bocaBobinaCm: 152,
      margemLateralMm: 10,
      distanciaEntrePecasMm: 10,
      perdaInicialMetros: 0.5,
      planos: [
        { planoId: "p1", planoNome: "Plano 1", larguraCm: 60, alturaCm: 40, sangriaMm: 5, quantidade: 2 },
        { planoId: "p2", planoNome: "Plano 2", larguraCm: 50, alturaCm: 40, sangriaMm: 5, quantidade: 2 },
      ],
    });

    expect(res.pecasPosicionadas).toHaveLength(4);
    expect(res.rateioPorPlano).toHaveLength(2);
    expect(res.metrosLinearesBrutos).toBeLessThan(1.8);
  });
});

describe("Módulo 2 — Chapa Rígida, Bandejas ACM (cm + Aspire) e Totem 3D", () => {
  it("calcula dobras assimétricas por lado e retorno em cm na bandeja de ACM", () => {
    const res = calcularNestingChapaAcm({
      tipoServico: "bandeja_acm",
      larguraTotalCm: 100,
      alturaTotalCm: 100,
      profundidadeTotemCm: 0,
      facesTotem: 1,
      dobraUniforme: false,
      dobraSuperiorCm: 5,
      dobraInferiorCm: 3,
      dobraEsquerdaCm: 4,
      dobraDireitaCm: 0,
      retornoDobraCm: 1.5,
      juntaDilatacaoMm: 10,
      chapaLarguraCm: 500,
      chapaAlturaCm: 122,
      diametroFresaMm: 6,
      distanciaEntrePecasMm: 12,
      margemBordaChapaMm: 15,
      quantidade: 1,
    });

    const p = res.bandejas[0]!;
    expect(p.larguraPlanificadaCm).toBe(105.5);
    expect(p.alturaPlanificadaCm).toBe(111);
    expect(p.dobraSupCm).toBe(6.5);
    expect(p.dobraInfCm).toBe(4.5);
    expect(p.dobraEsqCm).toBe(5.5);
    expect(p.dobraDirCm).toBe(0);
  });

  it("permite fatiamento manual em 3 colunas descontando junta de dilatação em painel 300×100cm", () => {
    const res = calcularNestingChapaAcm({
      tipoServico: "bandeja_acm",
      fatiamentoModo: "manual",
      colunasManuais: 3,
      linhasManuais: 1,
      larguraTotalCm: 300,
      alturaTotalCm: 100,
      profundidadeTotemCm: 0,
      facesTotem: 1,
      dobraUniforme: true,
      dobraSuperiorCm: 4,
      dobraInferiorCm: 4,
      dobraEsquerdaCm: 4,
      dobraDireitaCm: 4,
      retornoDobraCm: 0,
      juntaDilatacaoMm: 10,
      chapaLarguraCm: 500,
      chapaAlturaCm: 122,
      diametroFresaMm: 6,
      distanciaEntrePecasMm: 12,
      margemBordaChapaMm: 15,
      quantidade: 1,
    });

    expect(res.fatiado).toBe(true);
    expect(res.colunasFatiamento).toBe(3);
    expect(res.bandejas).toHaveLength(3);
    expect(res.bandejas[0]!.larguraFaceCm).toBeCloseTo(99.33, 2);
    expect(res.bandejas[0]!.larguraPlanificadaCm).toBeCloseTo(107.33, 2);
  });

  it("aplica margem de borda e alívio entre peças estilo Aspire (router sem sucção)", () => {
    const cabeCom14mm = calcularNestingChapaAcm({
      tipoServico: "chapa_plana",
      larguraTotalCm: 119,
      alturaTotalCm: 110,
      profundidadeTotemCm: 0,
      facesTotem: 1,
      dobraUniforme: true,
      dobraSuperiorCm: 0,
      dobraInferiorCm: 0,
      dobraEsquerdaCm: 0,
      dobraDireitaCm: 0,
      retornoDobraCm: 0,
      juntaDilatacaoMm: 0,
      chapaLarguraCm: 244,
      chapaAlturaCm: 122,
      diametroFresaMm: 6,
      distanciaEntrePecasMm: 14,
      margemBordaChapaMm: 20,
      quantidade: 2,
    });
    expect(cabeCom14mm.chapasInteirasNecessarias).toBe(1);

    const exige2Chapas = calcularNestingChapaAcm({
      tipoServico: "chapa_plana",
      larguraTotalCm: 119,
      alturaTotalCm: 110,
      profundidadeTotemCm: 0,
      facesTotem: 1,
      dobraUniforme: true,
      dobraSuperiorCm: 0,
      dobraInferiorCm: 0,
      dobraEsquerdaCm: 0,
      dobraDireitaCm: 0,
      retornoDobraCm: 0,
      juntaDilatacaoMm: 0,
      chapaLarguraCm: 244,
      chapaAlturaCm: 122,
      diametroFresaMm: 6,
      distanciaEntrePecasMm: 24,
      margemBordaChapaMm: 20,
      quantidade: 2,
    });
    expect(exige2Chapas.chapasInteirasNecessarias).toBe(2);
    expect(exige2Chapas.chapas).toHaveLength(2);
  });

  it("planifica Totem 3D em ACM (frente, verso e laterais) e retorna detalhamento por chapa", () => {
    const res = calcularNestingChapaAcm({
      tipoServico: "totem_3d",
      larguraTotalCm: 80,
      alturaTotalCm: 240,
      profundidadeTotemCm: 25,
      facesTotem: 2,
      dobraUniforme: true,
      dobraSuperiorCm: 3,
      dobraInferiorCm: 3,
      dobraEsquerdaCm: 3,
      dobraDireitaCm: 3,
      retornoDobraCm: 0,
      juntaDilatacaoMm: 0,
      chapaLarguraCm: 500,
      chapaAlturaCm: 122,
      diametroFresaMm: 6,
      distanciaEntrePecasMm: 12,
      margemBordaChapaMm: 15,
      quantidade: 1,
    });

    expect(res.bandejas.length).toBeGreaterThanOrEqual(4);
    expect(res.chapas.length).toBe(res.chapasInteirasNecessarias);
  });

  it("prioriza fatiamento vertical (altura inteira = 2m + bordas e dobra) em fachada 10m×2m na chapa 500×150cm", () => {
    const res = calcularNestingChapaAcm({
      tipoServico: "bandeja_acm",
      fatiamentoModo: "automatico",
      larguraTotalCm: 1000,
      alturaTotalCm: 200,
      profundidadeTotemCm: 0,
      facesTotem: 1,
      dobraUniforme: true,
      dobraSuperiorCm: 3.5,
      dobraInferiorCm: 3.5,
      dobraEsquerdaCm: 3.5,
      dobraDireitaCm: 3.5,
      retornoDobraCm: 1.2,
      juntaDilatacaoMm: 10,
      chapaLarguraCm: 500,
      chapaAlturaCm: 150,
      diametroFresaMm: 6,
      distanciaEntrePecasMm: 12,
      margemBordaChapaMm: 15,
      quantidade: 1,
    });

    expect(res.linhasFatiamento).toBe(1);
    expect(res.colunasFatiamento).toBeGreaterThanOrEqual(7);
    expect(res.bandejas[0]!.alturaFaceCm).toBe(200);
    expect(res.bandejas[0]!.alturaPlanificadaCm).toBeCloseTo(209.4, 1);
    expect(res.chapasInteirasNecessarias).toBeLessThanOrEqual(5);
  });

  it("mantém 1 única peça horizontal inteira quando o projeto cabe inteiro na chapa (ex: 320×110cm em 500×150cm)", () => {
    const res = calcularNestingChapaAcm({
      tipoServico: "bandeja_acm",
      fatiamentoModo: "automatico",
      larguraTotalCm: 320,
      alturaTotalCm: 110,
      profundidadeTotemCm: 0,
      facesTotem: 1,
      dobraUniforme: true,
      dobraSuperiorCm: 3.5,
      dobraInferiorCm: 3.5,
      dobraEsquerdaCm: 3.5,
      dobraDireitaCm: 3.5,
      retornoDobraCm: 1.2,
      juntaDilatacaoMm: 10,
      chapaLarguraCm: 500,
      chapaAlturaCm: 150,
      diametroFresaMm: 6,
      distanciaEntrePecasMm: 12,
      margemBordaChapaMm: 15,
      quantidade: 1,
    });

    expect(res.fatiado).toBe(false);
    expect(res.colunasFatiamento).toBe(1);
    expect(res.linhasFatiamento).toBe(1);
    expect(res.chapasInteirasNecessarias).toBe(1);
  });

  it("em fachada larga 1350×130cm na chapa 500×150cm mesmo com borda grande evita dividir a altura ao meio", () => {
    const res = calcularNestingChapaAcm({
      tipoServico: "bandeja_acm",
      fatiamentoModo: "automatico",
      larguraTotalCm: 1350,
      alturaTotalCm: 130,
      profundidadeTotemCm: 0,
      facesTotem: 1,
      dobraUniforme: true,
      dobraSuperiorCm: 7,
      dobraInferiorCm: 7,
      dobraEsquerdaCm: 7,
      dobraDireitaCm: 7,
      retornoDobraCm: 2,
      juntaDilatacaoMm: 10,
      chapaLarguraCm: 500,
      chapaAlturaCm: 150,
      diametroFresaMm: 6,
      distanciaEntrePecasMm: 9,
      margemBordaChapaMm: 15,
      quantidade: 1,
    });

    expect(res.linhasFatiamento).toBe(1);
    expect(res.bandejas[0]!.alturaFaceCm).toBe(130);
    expect(res.bandejas[0]!.alturaPlanificadaCm).toBe(148);
    expect(res.chapasInteirasNecessarias).toBeLessThanOrEqual(4);
  });
});

describe("Módulo 2 — Agrupamento Multi-Plano no Mesmo Substrato (Exemplo PVC 2mm)", () => {
  it("monta Plano 1 (2× 50×30cm) + Plano 2 (5× 20×70cm) na mesma chapa de PVC 2mm 244×122cm", () => {
    const res = calcularNestingMultiPlanoChapa({
      chapaLarguraCm: 244,
      chapaAlturaCm: 122,
      diametroFresaMm: 6,
      distanciaEntrePecasMm: 10,
      margemBordaChapaMm: 15,
      custoChapaUnitario: 92,
      planos: [
        {
          planoId: "p1",
          planoNome: "Plano 1 (50×30)",
          tipoServico: "chapa_plana",
          larguraCm: 50,
          alturaCm: 30,
          quantidade: 2,
        },
        {
          planoId: "p2",
          planoNome: "Plano 2 (20×70)",
          tipoServico: "chapa_plana",
          larguraCm: 20,
          alturaCm: 70,
          quantidade: 5,
        },
      ],
    });

    expect(res.chapasInteirasNecessarias).toBe(1);
    expect(res.bandejas).toHaveLength(7);
    expect(res.bandejas.filter((b) => b.planoId === "p1")).toHaveLength(2);
    expect(res.bandejas.filter((b) => b.planoId === "p2")).toHaveLength(5);

    expect(res.rateioPorPlano).toHaveLength(2);
    const r1 = res.rateioPorPlano.find((r) => r.planoId === "p1")!;
    const r2 = res.rateioPorPlano.find((r) => r.planoId === "p2")!;
    expect(r1.proporcaoPct).toBeCloseTo(30, 1);
    expect(r2.proporcaoPct).toBeCloseTo(70, 1);
    expect(r1.custoRateado + r2.custoRateado).toBeCloseTo(92, 2);
  });
});

describe("Módulo 2 — Estrutura Metálica Metalon com Reforços", () => {
  it("calcula estrutura 300×100cm em metalon 20×20mm descontando 4cm nos montantes (96cm) e barras de 300cm", () => {
    const res = calcularEstruturaMetalon({
      larguraCm: 300,
      alturaCm: 100,
      profundidadeCm: 0,
      perfilLarguraMm: 20,
      perfilAlturaMm: 20,
      espacamentoVerticalMaxCm: 100,
      espacamentoHorizontalMaxCm: 120,
      comprimentoBarraEstoqueCm: 600,
      kerfSerraMm: 2,
      quantidadeEstruturas: 1,
      custoPorBarra: 54,
      pesoPorMetroKg: 1.03,
    });

    const horizontais = res.pecasCorte.find((p) => p.tipo === "longarina_horizontal")!;
    expect(horizontais.quantidade).toBe(2);
    expect(horizontais.comprimentoCm).toBe(300);

    const verticais = res.pecasCorte.find((p) => p.tipo === "montante_vertical")!;
    expect(verticais.comprimentoCm).toBe(96);
    expect(verticais.quantidade).toBeGreaterThanOrEqual(3);
    expect(res.totalBarrasEstoque).toBeGreaterThanOrEqual(2);
  });

  it("permite configurar 3 montantes de 96cm explicitamente (ex.: 2 pontas + 1 reforço central) e gera barras de 6m corretas", () => {
    const res = calcularEstruturaMetalon({
      larguraCm: 300,
      alturaCm: 100,
      profundidadeCm: 0,
      perfilLarguraMm: 20,
      perfilAlturaMm: 20,
      espacamentoVerticalMaxCm: 150,
      espacamentoHorizontalMaxCm: 120,
      comprimentoBarraEstoqueCm: 600,
      kerfSerraMm: 2,
      quantidadeEstruturas: 1,
      custoPorBarra: 54,
      pesoPorMetroKg: 1.03,
    });

    const verticais = res.pecasCorte.find((p) => p.tipo === "montante_vertical")!;
    expect(verticais.comprimentoCm).toBe(96);
    expect(verticais.quantidade).toBe(3);
    expect(res.metrosLinearesTotais).toBeCloseTo(8.88, 2);
    expect(res.totalBarrasEstoque).toBe(2);
  });

  it("calcula reforço horizontal por vão (padrão recuo 0 por segurança) e aceita recuo manual 0,3 cm (ACM 3mm)", () => {
    const padraoZero = calcularEstruturaMetalon({
      larguraCm: 1350,
      alturaCm: 130,
      profundidadeCm: 0,
      perfilLarguraMm: 25,
      perfilAlturaMm: 25,
      espacamentoVerticalMaxCm: 100,
      espacamentoHorizontalMaxCm: 120,
      comprimentoBarraEstoqueCm: 600,
      kerfSerraMm: 2,
      quantidadeEstruturas: 1,
      custoPorBarra: 64,
      pesoPorMetroKg: 1.32,
    });
    expect(padraoZero.recuoPerimetralCm).toBe(0);
    expect(padraoZero.larguraCm).toBe(1350);
    expect(padraoZero.alturaCm).toBe(130);
    const reforcoH = padraoZero.pecasCorte.find((p) => p.tipo === "reforco_horizontal")!;
    expect(reforcoH.comprimentoCm).toBeLessThan(120);
    expect(padraoZero.metrosLinearesTotais).toBeLessThan(65);

    const acm3mm = calcularEstruturaMetalon({
      larguraCm: 1350,
      alturaCm: 130,
      profundidadeCm: 0,
      recuoPerimetralCm: 0.3,
      perfilLarguraMm: 25,
      perfilAlturaMm: 25,
      espacamentoVerticalMaxCm: 100,
      espacamentoHorizontalMaxCm: 120,
      comprimentoBarraEstoqueCm: 600,
      kerfSerraMm: 2,
      quantidadeEstruturas: 1,
      custoPorBarra: 64,
      pesoPorMetroKg: 1.32,
    });

    expect(acm3mm.larguraCm).toBe(1349.4);
    expect(acm3mm.alturaCm).toBe(129.4);
    expect(acm3mm.totalBarrasEstoque).toBeLessThanOrEqual(11);
  });
});
