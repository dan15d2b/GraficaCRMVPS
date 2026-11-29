import { round } from "./math";

/** Critérios de rateio de custos auxiliares/indiretos para os centros produtivos. */
export type CriterioRateioRkw =
  | "direto_cc"
  | "peso_produtivo"
  | "area_m2"
  | "horas_produtivas"
  | "kwh"
  | "funcionarios";

export interface CentroCustoRkwInput {
  id: string;
  codigo: string;
  nome: string;
  tipoCentro: "produtivo" | "auxiliar_rateio";
  horasDisponiveisMes: number;
  eficienciaOperacionalPct: number;
  areaM2: number;
  consumoKwhInstalado: number;
  numeroFuncionarios: number;
  pesoRateioIndireto: number;
}

export interface DespesaMensalRkwInput {
  id: string;
  centroCustoId: string | null;
  categoria: string;
  descricao: string;
  valorMensal: number;
  criterioRateio: CriterioRateioRkw;
  ratearEntreProdutivos: boolean;
}

export interface MaquinaRkwInput {
  id: string;
  nome: string;
  centroCustoId: string | null;
  valorEquipamento: number;
  valorResidual: number;
  vidaUtilMeses: number;
  horasMesReferencia: number;
  custosDiretosEspecificosHora?: number;
  custoHoraManualOverride?: number | null;
}

export interface ResultadoCentroRkw {
  id: string;
  codigo: string;
  nome: string;
  tipoCentro: "produtivo" | "auxiliar_rateio";
  horasEfetivasMes: number;
  custoDiretoMensal: number;
  custoIndiretoRateado: number;
  custoTotalCentro: number;
  custoHoraBaseSetor: number;
}

export interface ResultadoMaquinaRkw {
  id: string;
  nome: string;
  centroCustoId: string | null;
  custoHoraSetorBase: number;
  depreciacaoHora: number;
  custosDiretosEspecificosHora: number;
  custoHoraRkwCalculado: number;
  custoHoraRkwEfetivo: number;
  usandoOverrideManual: boolean;
}

export interface ResultadoMapaRkw {
  totalDespesasMensais: number;
  totalCustosIndiretosRateados: number;
  totalHorasEfetivasProdutivas: number;
  custoHoraMedioParque: number;
  centros: ResultadoCentroRkw[];
  maquinas: ResultadoMaquinaRkw[];
}

/**
 * Calcula horas efetivas mensais de um centro produtivo.
 * Fórmula: `Horas_Disponiveis_Mes * (Eficiencia_Operacional_Pct / 100)`.
 */
export function calcularHorasEfetivas(horasDisponiveisMes: number, eficienciaPct: number): number {
  if (horasDisponiveisMes <= 0 || eficienciaPct <= 0) return 0;
  return round(horasDisponiveisMes * (eficienciaPct / 100), 2);
}

/**
 * Calcula depreciação horária da máquina.
 * Fórmula: `(Valor_Aquisicao - Valor_Residual) / (Vida_Util_Meses * Horas_Efetivas_Maquina)`.
 */
export function calcularDepreciacaoHora(
  valorEquipamento: number,
  valorResidual: number,
  vidaUtilMeses: number,
  horasMesReferencia: number
): number {
  const denominador = vidaUtilMeses * horasMesReferencia;
  if (denominador <= 0 || valorEquipamento <= valorResidual) return 0;
  return round((valorEquipamento - valorResidual) / denominador, 4);
}

function obterPesoCentroPorCriterio(
  centro: CentroCustoRkwInput,
  horasEfetivas: number,
  criterio: CriterioRateioRkw
): number {
  switch (criterio) {
    case "area_m2":
      return Math.max(0, centro.areaM2);
    case "horas_produtivas":
      return Math.max(0, horasEfetivas);
    case "kwh":
      return Math.max(0, centro.consumoKwhInstalado);
    case "funcionarios":
      return Math.max(0, centro.numeroFuncionarios);
    case "peso_produtivo":
    default:
      return Math.max(0, centro.pesoRateioIndireto);
  }
}

/**
 * Executa o mapa completo RKW: apropria despesas diretas, rateia custos de centros auxiliares
 * e despesas globais entre centros produtivos, calcula custo-hora de setor e depreciação/h por máquina.
 */
export function calcularMapaRkw(
  centros: CentroCustoRkwInput[],
  despesas: DespesaMensalRkwInput[],
  maquinas: MaquinaRkwInput[]
): ResultadoMapaRkw {
  const horasMap = new Map<string, number>();
  const diretoMap = new Map<string, number>();
  const indiretoMap = new Map<string, number>();

  for (const c of centros) {
    const horas = c.tipoCentro === "produtivo" ? calcularHorasEfetivas(c.horasDisponiveisMes, c.eficienciaOperacionalPct) : 0;
    horasMap.set(c.id, horas);
    diretoMap.set(c.id, 0);
    indiretoMap.set(c.id, 0);
  }

  const centrosMap = new Map(centros.map((c) => [c.id, c]));
  const produtivos = centros.filter((c) => c.tipoCentro === "produtivo");

  let totalDespesasMensais = 0;
  const indiretosParaRatear: Array<{ valor: number; criterio: CriterioRateioRkw }> = [];

  for (const d of despesas) {
    totalDespesasMensais += d.valorMensal;
    const cc = d.centroCustoId ? centrosMap.get(d.centroCustoId) : undefined;

    if (cc && cc.tipoCentro === "produtivo" && (!d.ratearEntreProdutivos || d.criterioRateio === "direto_cc")) {
      diretoMap.set(cc.id, (diretoMap.get(cc.id) ?? 0) + d.valorMensal);
    } else if (cc && cc.tipoCentro === "auxiliar_rateio") {
      diretoMap.set(cc.id, (diretoMap.get(cc.id) ?? 0) + d.valorMensal);
      indiretosParaRatear.push({
        valor: d.valorMensal,
        criterio: d.criterioRateio === "direto_cc" ? "peso_produtivo" : d.criterioRateio,
      });
    } else {
      indiretosParaRatear.push({
        valor: d.valorMensal,
        criterio: d.criterioRateio === "direto_cc" ? "peso_produtivo" : d.criterioRateio,
      });
    }
  }

  let totalCustosIndiretosRateados = 0;

  if (produtivos.length > 0) {
    for (const item of indiretosParaRatear) {
      totalCustosIndiretosRateados += item.valor;
      const pesos = produtivos.map((p) => obterPesoCentroPorCriterio(p, horasMap.get(p.id) ?? 0, item.criterio));
      const somaPesos = pesos.reduce((acc, p) => acc + p, 0);

      produtivos.forEach((p, idx) => {
        const fracao = somaPesos > 0 ? pesos[idx]! / somaPesos : 1 / produtivos.length;
        indiretoMap.set(p.id, (indiretoMap.get(p.id) ?? 0) + item.valor * fracao);
      });
    }
  }

  const resultadosCentros: ResultadoCentroRkw[] = centros.map((c) => {
    const horas = horasMap.get(c.id) ?? 0;
    const direto = round(diretoMap.get(c.id) ?? 0, 2);

    if (c.tipoCentro === "auxiliar_rateio") {
      return {
        id: c.id,
        codigo: c.codigo,
        nome: c.nome,
        tipoCentro: c.tipoCentro,
        horasEfetivasMes: 0,
        custoDiretoMensal: direto,
        custoIndiretoRateado: round(-direto, 2),
        custoTotalCentro: 0,
        custoHoraBaseSetor: 0,
      };
    }

    const indireto = round(indiretoMap.get(c.id) ?? 0, 2);
    const total = round(direto + indireto, 2);
    const custoHora = horas > 0 ? round(total / horas, 4) : 0;

    return {
      id: c.id,
      codigo: c.codigo,
      nome: c.nome,
      tipoCentro: c.tipoCentro,
      horasEfetivasMes: horas,
      custoDiretoMensal: direto,
      custoIndiretoRateado: indireto,
      custoTotalCentro: total,
      custoHoraBaseSetor: custoHora,
    };
  });

  const centroResultadoMap = new Map(resultadosCentros.map((c) => [c.id, c]));

  const resultadosMaquinas: ResultadoMaquinaRkw[] = maquinas.map((m) => {
    const centro = m.centroCustoId ? centroResultadoMap.get(m.centroCustoId) : undefined;
    const custoHoraSetorBase = centro ? centro.custoHoraBaseSetor : 0;
    const depreciacaoHora = calcularDepreciacaoHora(
      m.valorEquipamento,
      m.valorResidual,
      m.vidaUtilMeses,
      m.horasMesReferencia
    );
    const especificos = m.custosDiretosEspecificosHora ?? 0;
    const calculado = round(custoHoraSetorBase + depreciacaoHora + especificos, 4);
    const usandoOverride = m.custoHoraManualOverride != null && m.custoHoraManualOverride > 0;
    const efetivo = usandoOverride ? round(m.custoHoraManualOverride!, 4) : calculado;

    return {
      id: m.id,
      nome: m.nome,
      centroCustoId: m.centroCustoId,
      custoHoraSetorBase: round(custoHoraSetorBase, 2),
      depreciacaoHora: round(depreciacaoHora, 2),
      custosDiretosEspecificosHora: round(especificos, 2),
      custoHoraRkwCalculado: round(calculado, 2),
      custoHoraRkwEfetivo: round(efetivo, 2),
      usandoOverrideManual: usandoOverride,
    };
  });

  const totalHorasEfetivasProdutivas = round(
    resultadosCentros.filter((c) => c.tipoCentro === "produtivo").reduce((acc, c) => acc + c.horasEfetivasMes, 0),
    2
  );

  const custoHoraMedioParque =
    resultadosMaquinas.length > 0
      ? round(resultadosMaquinas.reduce((acc, m) => acc + m.custoHoraRkwEfetivo, 0) / resultadosMaquinas.length, 2)
      : totalHorasEfetivasProdutivas > 0
        ? round(totalDespesasMensais / totalHorasEfetivasProdutivas, 2)
        : 0;

  return {
    totalDespesasMensais: round(totalDespesasMensais, 2),
    totalCustosIndiretosRateados: round(totalCustosIndiretosRateados, 2),
    totalHorasEfetivasProdutivas,
    custoHoraMedioParque,
    centros: resultadosCentros,
    maquinas: resultadosMaquinas,
  };
}
