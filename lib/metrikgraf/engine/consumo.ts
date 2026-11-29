import { round } from "./math";
import type { ResultadoNesting } from "./nesting";

/** Níveis de cobertura/densidade de tinta ou toner. */
export type DensidadeCor = "Traco" | "Media" | "Pesada" | "Chapado";

/** Regime de impressão frente/verso conforme equipamento e montagem. */
export type RegimeFrenteVerso = "SoFrente" | "FrenteVersoSep" | "TiroRetiro";

/** Entrada completa para cálculo de consumo em cascata, tempos e custos diretos do plano. */
export interface PlanoCalculoInput {
  nomePlano: string;
  tiragem: number;
  paginasOuVias: number;
  ehPaginado: boolean;
  cores: string;
  densidade: DensidadeCor;
  espessuraSubstratoMm: number;
  custoUnitarioSubstrato: number;
  unidadeCompraSubstrato: "folha" | "chapa" | "m2" | string;
  tempoAcertoMin: number;
  perdaAcertoFixa: number;
  perdaVariavelMaquinaPct: number;
  quebraAcabamentosCascataPct: number;
  acertoFixoAcabamentosFolhas: number;
  velocidadeNominal: number;
  unidadeVelocidade: "fls/h" | "m2/h" | "m/min" | "mm/min" | string;
  fatorEficiencia: number;
  custoHoraRkwEfetivo: number;
  tipoInsumoMaquina:
    | "clique_digital"
    | "offset_chapa_tinta"
    | "tinta_m2"
    | "dtf_textil_m2"
    | "dtf_uv_m2"
    | "hora_ferramenta"
    | "energia_setup"
    | string;
  valorInsumoBase: number;
  valorInsumoExtra: number;
  baseClique?: "folha_maquina" | "equivalente_a4" | "duplo_banner" | string;
}

/** Calcula o multiplicador de cliques conforme contrato digital (folha inteira vs equivalente A4 vs banner). */
export function calcularFatorCliqueDigital(
  papelLarguraMm: number,
  papelAlturaMm: number,
  baseClique: string = "folha_maquina"
): number {
  const maxDim = Math.max(papelLarguraMm, papelAlturaMm);
  const areaMm2 = Math.max(1, papelLarguraMm * papelAlturaMm);
  if (baseClique === "equivalente_a4") {
    if (areaMm2 <= 235 * 330) return 1;
    return Math.max(2, Math.round(areaMm2 / (210 * 297)));
  }
  if (baseClique === "duplo_banner") {
    return maxDim > 488 ? 2 : 1;
  }
  return 1;
}

/** Overrides manuais auditáveis na camada de consumo e tempo do plano. */
export interface PlanoCalculoOverrides {
  montagemManualOverride?: number | null;
  horasMaquinaOverride?: number | null;
}

/** Resultado detalhado do consumo, tempo e custo direto de um plano de produção. */
export interface ResultadoPlanoCalculo {
  nomePlano: string;
  nesting: ResultadoNesting;
  regimeImpressao: RegimeFrenteVerso;
  pecasOuPaginasPorFolhaMaquina: number;
  folhasOuChapasLiquidasMaquina: number;
  folhasOuChapasPerda: number;
  folhasOuChapasBrutasMaquina: number;
  folhasOuChapasInteirasEstoque: number;
  metrosLinearesBobina: number;
  metrosQuadradosTotais: number;
  horasTotaisMaquina: number;
  custoSubstrato: number;
  custoImpressaoInsumos: number;
  custoHoraMaquinaRkw: number;
  custoTotalPlano: number;
  creepTotalMm: number;
  alertaCreep: boolean;
}

const FATOR_DENSIDADE: Record<DensidadeCor, number> = {
  Traco: 0.65,
  Media: 1.0,
  Pesada: 1.45,
  Chapado: 1.9,
};

/**
 * Calcula consumo de substrato em cascata, perdas de acerto/quebra, tempo de máquina,
 * custos de insumos diretos, custo-hora RKW e creep de lombada.
 */
export function calcularPlanoConsumo(
  input: PlanoCalculoInput,
  nesting: ResultadoNesting,
  overrides: PlanoCalculoOverrides = {}
): ResultadoPlanoCalculo {
  const pecasPorFace =
    overrides.montagemManualOverride && overrides.montagemManualOverride > 0
      ? overrides.montagemManualOverride
      : nesting.pecasPorFace;

  const semImpressao = input.cores === "sem_impressao";
  const ehFrenteVerso =
    !semImpressao &&
    (input.cores.endsWith("1") ||
      input.cores.endsWith("4") ||
      input.cores.includes("x4") ||
      input.cores.includes("x1"));

  const regime: RegimeFrenteVerso = !ehFrenteVerso
    ? "SoFrente"
    : pecasPorFace >= 2 && input.tipoInsumoMaquina === "offset_chapa_tinta" && !input.ehPaginado
      ? "TiroRetiro"
      : "FrenteVersoSep";

  const fatorDensidade = FATOR_DENSIDADE[input.densidade] ?? 1.0;

  if (input.unidadeCompraSubstrato === "m2" && nesting.corteMae.nomeFormato.startsWith("Bobina")) {
    const totalPecas = input.tiragem * Math.max(1, input.paginasOuVias);
    const linhasBobina = Math.ceil(totalPecas / Math.max(1, nesting.colunas));
    const alturaPecaMm = nesting.pecasSvg[0]?.alturaMm ?? 100;

    const metrosLinearesLiquidos = (linhasBobina * alturaPecaMm) / 1000;
    const metrosLinearesPerda =
      input.perdaAcertoFixa +
      metrosLinearesLiquidos * ((input.perdaVariavelMaquinaPct + input.quebraAcabamentosCascataPct) / 100);
    const metrosLinearesBrutos = round(metrosLinearesLiquidos + metrosLinearesPerda, 3);

    const larguraBobinaM = nesting.papelLarguraMm / 1000;
    const m2Totais = round(metrosLinearesBrutos * larguraBobinaM, 3);

    const custoSubstrato = round(m2Totais * input.custoUnitarioSubstrato, 2);
    const velM2Hora = Math.max(0.5, input.velocidadeNominal * input.fatorEficiencia);
    const horasCalculadas = round(input.tempoAcertoMin / 60 + m2Totais / velM2Hora, 4);
    const horasTotais =
      overrides.horasMaquinaOverride && overrides.horasMaquinaOverride > 0
        ? overrides.horasMaquinaOverride
        : horasCalculadas;

    let custoInsumo = semImpressao
      ? 0
      : round(m2Totais * (input.valorInsumoBase * fatorDensidade + input.valorInsumoExtra), 2);
    if (input.tipoInsumoMaquina === "hora_ferramenta") {
      custoInsumo = round(horasTotais * input.valorInsumoBase, 2);
    }

    const custoRkw = round(horasTotais * input.custoHoraRkwEfetivo, 2);

    return {
      nomePlano: input.nomePlano,
      nesting,
      regimeImpressao: regime,
      pecasOuPaginasPorFolhaMaquina: pecasPorFace,
      folhasOuChapasLiquidasMaquina: 0,
      folhasOuChapasPerda: 0,
      folhasOuChapasBrutasMaquina: 0,
      folhasOuChapasInteirasEstoque: 0,
      metrosLinearesBobina: metrosLinearesBrutos,
      metrosQuadradosTotais: m2Totais,
      horasTotaisMaquina: horasTotais,
      custoSubstrato,
      custoImpressaoInsumos: custoInsumo,
      custoHoraMaquinaRkw: custoRkw,
      custoTotalPlano: round(custoSubstrato + custoInsumo + custoRkw, 2),
      creepTotalMm: 0,
      alertaCreep: false,
    };
  }

  const paginasOuPecasPorFolhaMaq = input.ehPaginado
    ? pecasPorFace * (ehFrenteVerso ? 2 : 1)
    : pecasPorFace;

  const demandaTotalUnidades = input.tiragem * Math.max(1, input.paginasOuVias);
  const folhasLiquidasMaq = Math.ceil(demandaTotalUnidades / Math.max(1, paginasOuPecasPorFolhaMaq));

  const pctQuebraTotal = (input.perdaVariavelMaquinaPct + input.quebraAcabamentosCascataPct) / 100;
  const folhasPerda = Math.ceil(
    input.perdaAcertoFixa + input.acertoFixoAcabamentosFolhas + folhasLiquidasMaq * pctQuebraTotal
  );
  const folhasBrutasMaq = folhasLiquidasMaq + folhasPerda;
  const folhasInteirasEstoque = Math.ceil(folhasBrutasMaq / Math.max(1, nesting.corteMae.formatoN));

  const m2FolhaMaquina = (nesting.papelLarguraMm / 1000) * (nesting.papelAlturaMm / 1000);
  const m2TotaisFolhas = round(folhasBrutasMaq * m2FolhaMaquina, 3);
  const custoSubstratoFolha = round(folhasInteirasEstoque * input.custoUnitarioSubstrato, 2);

  let horasCalculadas: number;
  if (input.unidadeVelocidade === "mm/min") {
    const p = nesting.pecasSvg[0];
    const perimetroPecaMm = p ? 2 * (p.larguraMm + p.alturaMm) : 1000;
    const perimetroTotalMm = demandaTotalUnidades * perimetroPecaMm;
    const velMmMin = Math.max(10, input.velocidadeNominal * input.fatorEficiencia);
    horasCalculadas = round(input.tempoAcertoMin / 60 + perimetroTotalMm / velMmMin / 60, 4);
  } else {
    const passadasMaquina =
      ehFrenteVerso && input.tipoInsumoMaquina === "offset_chapa_tinta"
        ? folhasBrutasMaq * 2
        : folhasBrutasMaq;
    const velFlsHora = Math.max(10, input.velocidadeNominal * input.fatorEficiencia);
    horasCalculadas = round(input.tempoAcertoMin / 60 + passadasMaquina / velFlsHora, 4);
  }

  const horasMaq =
    overrides.horasMaquinaOverride && overrides.horasMaquinaOverride > 0
      ? overrides.horasMaquinaOverride
      : horasCalculadas;

  const custoRkwFolha = round(horasMaq * input.custoHoraRkwEfetivo, 2);

  let custoInsumosFolha = 0;
  if (!semImpressao) {
    if (input.tipoInsumoMaquina === "clique_digital") {
      const fatorClique = calcularFatorCliqueDigital(
        nesting.papelLarguraMm,
        nesting.papelAlturaMm,
        input.baseClique
      );
      const cliques = folhasBrutasMaq * (ehFrenteVerso ? 2 : 1) * fatorClique;
      custoInsumosFolha = round(cliques * input.valorInsumoBase, 2);
    } else if (input.tipoInsumoMaquina === "offset_chapa_tinta") {
      const numCores = input.cores.startsWith("4") ? 4 : input.cores.startsWith("2") ? 2 : 1;
      const totalChapas = regime === "FrenteVersoSep" ? numCores * 2 : numCores;
      const custoChapas = totalChapas * input.valorInsumoBase;

      const areaImprM2 = (nesting.manchaUtilLarguraMm / 1000) * (nesting.manchaUtilAlturaMm / 1000);
      const tintaKg =
        (1.1 * 1.0 * 0.5 * areaImprM2 * folhasBrutasMaq * (ehFrenteVerso ? 2 : 1) * (0.25 * fatorDensidade)) / 353;
      const custoTinta = tintaKg * input.valorInsumoExtra;
      custoInsumosFolha = round(custoChapas + custoTinta, 2);
    } else if (input.tipoInsumoMaquina === "tinta_m2") {
      custoInsumosFolha = round(
        m2TotaisFolhas * (input.valorInsumoBase * fatorDensidade + input.valorInsumoExtra),
        2
      );
    }
  } else if (input.tipoInsumoMaquina === "hora_ferramenta") {
    custoInsumosFolha = round(horasMaq * input.valorInsumoBase, 2);
  }

  let creepMm = 0;
  if (input.ehPaginado && input.paginasOuVias >= 16 && input.espessuraSubstratoMm > 0) {
    creepMm = round((input.paginasOuVias / 4) * input.espessuraSubstratoMm, 2);
  }

  return {
    nomePlano: input.nomePlano,
    nesting,
    regimeImpressao: regime,
    pecasOuPaginasPorFolhaMaquina: paginasOuPecasPorFolhaMaq,
    folhasOuChapasLiquidasMaquina: folhasLiquidasMaq,
    folhasOuChapasPerda: folhasPerda,
    folhasOuChapasBrutasMaquina: folhasBrutasMaq,
    folhasOuChapasInteirasEstoque: folhasInteirasEstoque,
    metrosLinearesBobina: 0,
    metrosQuadradosTotais: m2TotaisFolhas,
    horasTotaisMaquina: horasMaq,
    custoSubstrato: custoSubstratoFolha,
    custoImpressaoInsumos: custoInsumosFolha,
    custoHoraMaquinaRkw: custoRkwFolha,
    custoTotalPlano: round(custoSubstratoFolha + custoInsumosFolha + custoRkwFolha, 2),
    creepTotalMm: creepMm,
    alertaCreep: creepMm > 1.0,
  };
}
