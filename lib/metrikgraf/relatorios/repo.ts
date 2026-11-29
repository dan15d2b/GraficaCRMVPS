import type { SupabaseClient } from "@supabase/supabase-js";
import { RepoError } from "@/lib/metrikgraf/cadastros/repo";
import { buscaEmLotes } from "@/lib/supabase/em-lotes";

export interface DashboardMaquinaOcupacao {
  id: string;
  nome: string;
  categoria: string;
  horasAlocadas: number;
  horasMesReferencia: number;
  ocupacaoPct: number;
  osCount: number;
}

export interface DashboardAlertaEstoque {
  id: string;
  entidade: "substrato" | "insumo";
  nome: string;
  unidade: string;
  estoqueAtual: number;
  estoqueMinimo: number;
}

export interface DashboardFinanceiroResumo {
  boletosVencidosCount: number;
  boletosVencidosValor: number;
  boletosVencendo7dCount: number;
  boletosVencendo7dValor: number;
  aReceberAberto: number;
  aPagarAberto: number;
  saldoMes: number;
  margemMediaPct: number;
}

export interface DashboardGraficaResumo {
  ordensServico: {
    ativas: number;
    atrasadas: number;
    porEtapa: Record<string, number>;
    valorEmProducao: number;
  };
  maquinasOcupacao: DashboardMaquinaOcupacao[];
  orcamentos: {
    emAbertoCount: number;
    rascunhoCount: number;
    enviadoCount: number;
    valorEmAberto: number;
  };
  alertasEstoque: DashboardAlertaEstoque[];
  financeiro: DashboardFinanceiroResumo | null;
}

export interface RelatoriosGraficaFiltros {
  de?: string;
  ate?: string;
}

export interface RelatoriosGraficaPayload {
  periodo: {
    de: string | null;
    ate: string | null;
  };
  resumoComercial: {
    totalOrcamentos: number;
    aprovadosCount: number;
    convertidosCount: number;
    taxaConversaoPct: number;
    faturamentoAprovado: number;
    custoTotalAprovado: number;
    lucroLiquidoAprovado: number;
    margemMediaPct: number;
  };
  orcamentosLista: Array<{
    id: string;
    codigoExibicao: string;
    clienteNome: string;
    vendedorNome: string;
    status: string;
    custoTotal: number;
    valorTotal: number;
    lucroLiquido: number;
    margemPct: number;
    criadoEm: string;
  }>;
  margemPorProduto: Array<{
    produto: string;
    orcamentosCount: number;
    quantidadeTotal: number;
    faturamento: number;
    custoTotal: number;
    lucroLiquido: number;
    margemPct: number;
  }>;
  margemPorVendedor: Array<{
    vendedor: string;
    totalOrcamentos: number;
    aprovadosCount: number;
    faturamento: number;
    custoTotal: number;
    lucroLiquido: number;
    margemPct: number;
  }>;
  producaoResumo: {
    totalOs: number;
    ativasCount: number;
    entreguesCount: number;
    atrasadasCount: number;
    valorTotalOs: number;
    porEtapa: Array<{ etapa: string; count: number; valorTotal: number }>;
    ordensLista: Array<{
      id: string;
      codigoExibicao: string;
      tituloServico: string;
      clienteNome: string;
      etapaKanban: string;
      prazoEntrega: string;
      valorTotal: number;
      atrasada: boolean;
    }>;
  };
  consumoEstoque: Array<{
    entidadeTipo: "substrato" | "insumo" | "retalho";
    itemNome: string;
    quantidadeConsumida: number;
    custoTotal: number;
    movimentacoesCount: number;
  }>;
  rkwMaquinas: {
    totalDespesasMensais: number;
    centrosCusto: Array<{
      id: string;
      codigo: string;
      nome: string;
      tipoCentro: string;
      horasProdutivasMes: number;
      custoDiretoMensal: number;
      custoIndiretoRateado: number;
      custoHoraRkwCalculado: number;
    }>;
    maquinas: Array<{
      id: string;
      nome: string;
      categoria: string;
      custoHoraRkwEfetivo: number;
      horasMesReferencia: number;
      horasAlocadasAtivas: number;
      ocupacaoPct: number;
    }>;
  };
  fluxoCaixa: {
    receberRealizado: number;
    pagarRealizado: number;
    saldoRealizado: number;
    receberPrevisto: number;
    pagarPrevisto: number;
    saldoProjetado: number;
    seriesMensal: Array<{
      competencia: string;
      receberRealizado: number;
      pagarRealizado: number;
      receberPrevisto: number;
      pagarPrevisto: number;
    }>;
  };
  documentosFiscais: {
    totalCount: number;
    valorTotal: number;
    porTipo: Array<{ tipo: string; count: number; valorTotal: number }>;
    recentes: Array<{
      id: string;
      tipoDocumento: string;
      numero: number;
      serie: string;
      clienteNome: string;
      osCodigo: string | null;
      valorTotal: number;
      status: string;
      criadoEm: string;
    }>;
  };
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function normalizeKey(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function parseJsonObject(val: unknown): Record<string, unknown> {
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return {};
    }
  }
  if (val && typeof val === "object" && !Array.isArray(val)) {
    return val as Record<string, unknown>;
  }
  return {};
}

function throwPgError(error: { code?: string; message?: string }, context: string): never {
  throw new RepoError("internal_error", `${context}: ${error.message ?? "erro desconhecido"}`, 500);
}

interface MachineAggregate {
  id: string;
  nome: string;
  categoria: string;
  horasMesReferencia: number;
  custoHoraRkwEfetivo: number;
  minutosAlocados: number;
  osIds: Set<string>;
}

function buildMachineOccupancy(
  machineRows: Array<Record<string, unknown>>,
  activeOsRows: Array<Record<string, unknown>>,
): MachineAggregate[] {
  const byId = new Map<string, MachineAggregate>();
  const byCode = new Map<string, MachineAggregate>();
  const byName = new Map<string, MachineAggregate>();

  for (const m of machineRows) {
    const agg: MachineAggregate = {
      id: String(m.id),
      nome: String(m.nome ?? "Máquina"),
      categoria: String(m.categoria ?? "Geral"),
      horasMesReferencia: Math.max(1, Number(m.horas_mes_referencia ?? 160)),
      custoHoraRkwEfetivo: Number(m.custo_hora_rkw_efetivo ?? 0),
      minutosAlocados: 0,
      osIds: new Set<string>(),
    };
    byId.set(agg.id, agg);
    const code = normalizeKey(m.preset_origem_codigo);
    if (code) byCode.set(code, agg);
    const nameKey = normalizeKey(agg.nome);
    if (nameKey) byName.set(nameKey, agg);
  }

  const findOrRegisterMachine = (
    maquinaId: unknown,
    maquinaCodigo: unknown,
    maquinaNome: unknown,
  ): MachineAggregate | null => {
    if (typeof maquinaId === "string" && byId.has(maquinaId)) {
      return byId.get(maquinaId)!;
    }
    const codeKey = normalizeKey(maquinaCodigo);
    if (codeKey && byCode.has(codeKey)) {
      return byCode.get(codeKey)!;
    }
    const nameKey = normalizeKey(maquinaNome);
    if (nameKey && byName.has(nameKey)) {
      return byName.get(nameKey)!;
    }
    return null;
  };

  for (const os of activeOsRows) {
    const osId = String(os.id);
    const snap = parseJsonObject(os.snapshot_producao_json);
    const planos = Array.isArray(snap.planos) ? (snap.planos as Array<Record<string, unknown>>) : [];
    const roteiro = Array.isArray(snap.roteiro)
      ? (snap.roteiro as Array<Record<string, unknown>>)
      : [];

    let planosMinutesSum = 0;
    for (const p of planos) {
      const mins = Math.max(0, Number(p.tempoMin ?? p.tempo_min ?? 0));
      const agg = findOrRegisterMachine(p.maquinaId ?? p.maquina_id, p.maquinaCodigo, p.maquinaNome);
      if (agg) {
        agg.osIds.add(osId);
        if (mins > 0) {
          agg.minutosAlocados += mins;
          planosMinutesSum += mins;
        }
      }
    }

    if (planosMinutesSum === 0) {
      for (const r of roteiro) {
        const mins = Math.max(0, Number(r.tempoMin ?? r.tempo_min ?? 0));
        if (mins <= 0) continue;
        const agg = findOrRegisterMachine(null, null, r.equipamentoProcesso);
        if (agg) {
          agg.osIds.add(osId);
          agg.minutosAlocados += mins;
        }
      }
    }
  }

  return [...byId.values()].sort((a, b) => {
    if (b.minutosAlocados !== a.minutosAlocados) return b.minutosAlocados - a.minutosAlocados;
    if (b.osIds.size !== a.osIds.size) return b.osIds.size - a.osIds.size;
    return a.nome.localeCompare(b.nome, "pt-BR");
  });
}

export async function obterResumoPainelGraficaOrg(
  supabase: SupabaseClient,
  orgId: string,
  podeVerFinanceiroCustos: boolean,
): Promise<DashboardGraficaResumo> {
  const orcColumns = podeVerFinanceiroCustos
    ? "id, status, valor_total, custo_total, lucro_liquido, margem_lucro_pct"
    : "id, status, valor_total";

  const QUERY_LIMIT = 5000;

  const [osRes, maqRes, orcRes, insRes, subRes, finRes] = await Promise.all([
    supabase
      .from("mg_ordens_servico")
      .select("id, etapa_kanban, prazo_entrega, valor_total, snapshot_producao_json")
      .eq("organization_id", orgId)
      .eq("ativo", true)
      .limit(QUERY_LIMIT),
    supabase
      .from("mg_maquinas")
      .select("id, preset_origem_codigo, nome, categoria, horas_mes_referencia")
      .eq("organization_id", orgId)
      .eq("ativo", true)
      .order("nome")
      .limit(QUERY_LIMIT),
    supabase
      .from("mg_orcamentos")
      .select(orcColumns)
      .eq("organization_id", orgId)
      .eq("ativo", true)
      .limit(QUERY_LIMIT),
    supabase
      .from("mg_insumos_estoque")
      .select("id, nome, unidade, estoque_atual, estoque_minimo")
      .eq("organization_id", orgId)
      .eq("ativo", true)
      .limit(QUERY_LIMIT),
    supabase
      .from("mg_substratos")
      .select("id, nome, unidade_consumo, estoque_atual, estoque_minimo")
      .eq("organization_id", orgId)
      .eq("ativo", true)
      .limit(QUERY_LIMIT),
    podeVerFinanceiroCustos
      ? supabase
          .from("mg_financeiro_lancamentos")
          .select("id, tipo, status, valor_bruto, valor_liquido, data_emissao, data_vencimento, pago_em")
          .eq("organization_id", orgId)
          .limit(QUERY_LIMIT)
      : Promise.resolve({ data: null, error: null }),
  ]);

  if (osRes.error) throwPgError(osRes.error, "consultar ordens de serviço do painel");
  if (maqRes.error) throwPgError(maqRes.error, "consultar máquinas do painel");
  if (orcRes.error) throwPgError(orcRes.error, "consultar orçamentos do painel");
  if (insRes.error) throwPgError(insRes.error, "consultar insumos do painel");
  if (subRes.error) throwPgError(subRes.error, "consultar substratos do painel");
  if (finRes.error) throwPgError(finRes.error, "consultar financeiro do painel");

  const now = new Date();
  const nowMs = now.getTime();
  const osRows = (osRes.data ?? []) as Array<Record<string, unknown>>;
  const activeOsRows = osRows.filter((o) => String(o.etapa_kanban ?? "") !== "entregue");

  const porEtapa: Record<string, number> = {};
  let atrasadas = 0;
  let valorEmProducao = 0;

  for (const os of activeOsRows) {
    const etapa = String(os.etapa_kanban ?? "aguardando_arte");
    porEtapa[etapa] = (porEtapa[etapa] ?? 0) + 1;
    valorEmProducao += Number(os.valor_total ?? 0);
    const prazoStr = os.prazo_entrega ? String(os.prazo_entrega) : "";
    const prazoMs = prazoStr ? new Date(prazoStr).getTime() : NaN;
    if (Number.isFinite(prazoMs) && prazoMs < nowMs) {
      atrasadas += 1;
    }
  }

  const maqAggs = buildMachineOccupancy(
    (maqRes.data ?? []) as Array<Record<string, unknown>>,
    activeOsRows,
  );

  const maquinasOcupacao: DashboardMaquinaOcupacao[] = maqAggs.map((m) => {
    const horasAlocadas = round2(m.minutosAlocados / 60);
    const ocupacaoPct =
      m.horasMesReferencia > 0
        ? Math.min(999, round1((horasAlocadas / m.horasMesReferencia) * 100))
        : 0;
    return {
      id: m.id,
      nome: m.nome,
      categoria: m.categoria,
      horasAlocadas,
      horasMesReferencia: m.horasMesReferencia,
      ocupacaoPct,
      osCount: m.osIds.size,
    };
  });

  const orcRows = ((orcRes.data ?? []) as unknown) as Array<Record<string, unknown>>;
  let rascunhoCount = 0;
  let enviadoCount = 0;
  let valorEmAberto = 0;

  for (const orc of orcRows) {
    const st = String(orc.status ?? "rascunho");
    if (st === "rascunho") {
      rascunhoCount += 1;
      valorEmAberto += Number(orc.valor_total ?? 0);
    } else if (st === "enviado") {
      enviadoCount += 1;
      valorEmAberto += Number(orc.valor_total ?? 0);
    }
  }

  const alertasEstoque: DashboardAlertaEstoque[] = [];
  for (const s of (subRes.data ?? []) as Array<Record<string, unknown>>) {
    const atual = Number(s.estoque_atual ?? 0);
    const minimo = Number(s.estoque_minimo ?? 0);
    if (minimo > 0 && atual <= minimo) {
      alertasEstoque.push({
        id: String(s.id),
        entidade: "substrato",
        nome: String(s.nome ?? "Substrato"),
        unidade: String(s.unidade_consumo ?? "un"),
        estoqueAtual: atual,
        estoqueMinimo: minimo,
      });
    }
  }
  for (const ins of (insRes.data ?? []) as Array<Record<string, unknown>>) {
    const atual = Number(ins.estoque_atual ?? 0);
    const minimo = Number(ins.estoque_minimo ?? 0);
    if (minimo > 0 && atual <= minimo) {
      alertasEstoque.push({
        id: String(ins.id),
        entidade: "insumo",
        nome: String(ins.nome ?? "Insumo"),
        unidade: String(ins.unidade ?? "un"),
        estoqueAtual: atual,
        estoqueMinimo: minimo,
      });
    }
  }

  let financeiro: DashboardFinanceiroResumo | null = null;
  if (podeVerFinanceiroCustos) {
    const finRows = (finRes.data ?? []) as Array<Record<string, unknown>>;
    const todayIso = now.toISOString().slice(0, 10);
    const in7DaysIso = new Date(nowMs + 7 * 86_400_000).toISOString().slice(0, 10);
    const monthPrefix = todayIso.slice(0, 7);

    let boletosVencidosCount = 0;
    let boletosVencidosValor = 0;
    let boletosVencendo7dCount = 0;
    let boletosVencendo7dValor = 0;
    let aReceberAberto = 0;
    let aPagarAberto = 0;
    let receberMesPago = 0;
    let pagarMesPago = 0;

    for (const f of finRows) {
      const tipo = String(f.tipo ?? "pagar");
      const status = String(f.status ?? "pendente");
      const valor = Number(f.valor_liquido ?? f.valor_bruto ?? 0);
      const venc = String(f.data_vencimento ?? todayIso).slice(0, 10);
      const pagoRef = f.pago_em ? String(f.pago_em).slice(0, 10) : venc;

      if (status === "pendente") {
        if (tipo === "receber") {
          aReceberAberto += valor;
        } else if (tipo === "pagar") {
          aPagarAberto += valor;
          if (venc < todayIso) {
            boletosVencidosCount += 1;
            boletosVencidosValor += valor;
          } else if (venc >= todayIso && venc <= in7DaysIso) {
            boletosVencendo7dCount += 1;
            boletosVencendo7dValor += valor;
          }
        }
      } else if (status === "pago" && pagoRef.startsWith(monthPrefix)) {
        if (tipo === "receber") receberMesPago += valor;
        else if (tipo === "pagar") pagarMesPago += valor;
      }
    }

    const orcAtivos = orcRows.filter((o) => String(o.status ?? "") !== "recusado");
    const sumVenda = orcAtivos.reduce((acc, o) => acc + Number(o.valor_total ?? 0), 0);
    const sumLucro = orcAtivos.reduce((acc, o) => acc + Number(o.lucro_liquido ?? 0), 0);
    const margemMediaPct =
      sumVenda > 0
        ? round1((sumLucro / sumVenda) * 100)
        : orcAtivos.length > 0
          ? round1(
              orcAtivos.reduce((acc, o) => acc + Number(o.margem_lucro_pct ?? 0), 0) /
                orcAtivos.length,
            )
          : 0;

    financeiro = {
      boletosVencidosCount,
      boletosVencidosValor: round2(boletosVencidosValor),
      boletosVencendo7dCount,
      boletosVencendo7dValor: round2(boletosVencendo7dValor),
      aReceberAberto: round2(aReceberAberto),
      aPagarAberto: round2(aPagarAberto),
      saldoMes: round2(receberMesPago - pagarMesPago),
      margemMediaPct,
    };
  }

  return {
    ordensServico: {
      ativas: activeOsRows.length,
      atrasadas,
      porEtapa,
      valorEmProducao: round2(valorEmProducao),
    },
    maquinasOcupacao,
    orcamentos: {
      emAbertoCount: rascunhoCount + enviadoCount,
      rascunhoCount,
      enviadoCount,
      valorEmAberto: round2(valorEmAberto),
    },
    alertasEstoque,
    financeiro,
  };
}

function isDateInPeriod(dateVal: unknown, de?: string, ate?: string): boolean {
  if (!de && !ate) return true;
  if (!dateVal) return false;
  const day = String(dateVal).slice(0, 10);
  if (de && day < de) return false;
  if (ate && day > ate) return false;
  return true;
}

export async function obterRelatoriosGraficaOrg(
  supabase: SupabaseClient,
  orgId: string,
  filtros: RelatoriosGraficaFiltros = {},
): Promise<RelatoriosGraficaPayload> {
  const QUERY_LIMIT = 5000;
  const { de, ate } = filtros;
  const deStart = de ? `${de}T00:00:00.000Z` : undefined;
  const ateEnd = ate ? `${ate}T23:59:59.999Z` : undefined;

  let orcQuery = supabase
    .from("mg_orcamentos")
    .select(
      "id, codigo_exibicao, cliente_nome, vendedor_nome, status, custo_total, valor_total, lucro_liquido, margem_lucro_pct, payload_json, created_at",
    )
    .eq("organization_id", orgId)
    .eq("ativo", true);
  if (deStart) orcQuery = orcQuery.gte("created_at", deStart);
  if (ateEnd) orcQuery = orcQuery.lte("created_at", ateEnd);
  orcQuery = orcQuery.order("created_at", { ascending: false }).limit(QUERY_LIMIT);

  let osQuery = supabase
    .from("mg_ordens_servico")
    .select(
      "id, codigo_exibicao, titulo_servico, cliente_snapshot_json, etapa_kanban, prazo_entrega, valor_total, snapshot_producao_json, created_at",
    )
    .eq("organization_id", orgId)
    .eq("ativo", true);
  if (deStart) osQuery = osQuery.gte("created_at", deStart);
  if (ateEnd) osQuery = osQuery.lte("created_at", ateEnd);
  osQuery = osQuery.order("created_at", { ascending: false }).limit(QUERY_LIMIT);

  const osAtivasQuery =
    deStart || ateEnd
      ? supabase
          .from("mg_ordens_servico")
          .select("id, etapa_kanban, snapshot_producao_json")
          .eq("organization_id", orgId)
          .eq("ativo", true)
          .neq("etapa_kanban", "entregue")
          .limit(QUERY_LIMIT)
      : null;

  let movQuery = supabase
    .from("mg_estoque_movimentacoes")
    .select("id, entidade_tipo, item_nome, tipo, quantidade, custo_unitario, created_at")
    .eq("organization_id", orgId);
  if (deStart) movQuery = movQuery.gte("created_at", deStart);
  if (ateEnd) movQuery = movQuery.lte("created_at", ateEnd);
  movQuery = movQuery.order("created_at", { ascending: false }).limit(QUERY_LIMIT);

  let docQuery = supabase
    .from("mg_documentos_fiscais")
    .select(
      "id, tipo_documento, numero, serie, cliente_nome, os_codigo, valor_total, status, created_at",
    )
    .eq("organization_id", orgId);
  if (deStart) docQuery = docQuery.gte("created_at", deStart);
  if (ateEnd) docQuery = docQuery.lte("created_at", ateEnd);
  docQuery = docQuery.order("created_at", { ascending: false }).limit(QUERY_LIMIT);

  const [orcRes, osRes, osAtivasRes, movRes, ccRes, despRes, maqRes, finRes, docRes] =
    await Promise.all([
      orcQuery,
      osQuery,
      osAtivasQuery ?? Promise.resolve({ data: null, error: null }),
      movQuery,
      supabase
        .from("mg_rkw_centros_custo")
        .select(
          "id, codigo, nome, tipo_centro, horas_produtivas_mes, custo_direto_mensal, custo_indireto_rateado, custo_hora_rkw_calculado",
        )
        .eq("organization_id", orgId)
        .eq("ativo", true)
        .order("codigo")
        .limit(QUERY_LIMIT),
      supabase
        .from("mg_rkw_despesas_mensais")
        .select("id, valor_mensal")
        .eq("organization_id", orgId)
        .eq("ativo", true)
        .limit(QUERY_LIMIT),
      supabase
        .from("mg_maquinas")
        .select(
          "id, preset_origem_codigo, nome, categoria, horas_mes_referencia, custo_hora_rkw_efetivo",
        )
        .eq("organization_id", orgId)
        .eq("ativo", true)
        .order("nome")
        .limit(QUERY_LIMIT),
      supabase
        .from("mg_financeiro_lancamentos")
        .select("id, tipo, status, valor_bruto, valor_liquido, data_emissao, data_vencimento, pago_em")
        .eq("organization_id", orgId)
        .order("data_vencimento", { ascending: false })
        .limit(QUERY_LIMIT),
      docQuery,
    ]);

  if (orcRes.error) throwPgError(orcRes.error, "consultar orçamentos do relatório");
  if (osRes.error) throwPgError(osRes.error, "consultar ordens de serviço do relatório");
  if (osAtivasRes.error) throwPgError(osAtivasRes.error, "consultar O.S. ativas do relatório");
  if (movRes.error) throwPgError(movRes.error, "consultar movimentações de estoque do relatório");
  if (ccRes.error) throwPgError(ccRes.error, "consultar centros de custo RKW do relatório");
  if (despRes.error) throwPgError(despRes.error, "consultar despesas RKW do relatório");
  if (maqRes.error) throwPgError(maqRes.error, "consultar máquinas do relatório");
  if (finRes.error) throwPgError(finRes.error, "consultar financeiro do relatório");
  if (docRes.error) throwPgError(docRes.error, "consultar documentos fiscais do relatório");

  const nowMs = Date.now();

  const orcRows = ((orcRes.data ?? []) as Array<Record<string, unknown>>).filter((o) =>
    isDateInPeriod(o.created_at, de, ate),
  );
  const aprovados = orcRows.filter((o) => {
    const st = String(o.status ?? "");
    return st === "aprovado" || st === "convertido_os";
  });
  const convertidosCount = orcRows.filter((o) => String(o.status ?? "") === "convertido_os").length;

  const approvedOrcIds = aprovados.map((o) => String(o.id)).filter(Boolean);
  const itensByOrcId = new Map<string, Array<Record<string, unknown>>>();
  if (approvedOrcIds.length > 0) {
    const { data: orcItensRows, error: orcItensErr } = await buscaEmLotes(
      approvedOrcIds,
      (lote) =>
        supabase
          .from("mg_orcamento_itens")
          .select("orcamento_id, titulo_servico, quantidade, custo_total, valor_total")
          .eq("organization_id", orgId)
          .in("orcamento_id", lote),
    );
    if (orcItensErr) {
      throwPgError(orcItensErr, "consultar itens de orçamentos do relatório");
    }
    for (const row of orcItensRows as Array<Record<string, unknown>>) {
      const orcId = String(row.orcamento_id ?? "");
      if (!orcId) continue;
      const arr = itensByOrcId.get(orcId) ?? [];
      arr.push(row);
      itensByOrcId.set(orcId, arr);
    }
  }

  const faturamentoAprovado = round2(
    aprovados.reduce((acc, o) => acc + Number(o.valor_total ?? 0), 0),
  );
  const custoTotalAprovado = round2(
    aprovados.reduce((acc, o) => acc + Number(o.custo_total ?? 0), 0),
  );
  const lucroLiquidoAprovado = round2(
    aprovados.reduce((acc, o) => acc + Number(o.lucro_liquido ?? 0), 0),
  );
  const margemMediaPct =
    faturamentoAprovado > 0 ? round1((lucroLiquidoAprovado / faturamentoAprovado) * 100) : 0;
  const taxaConversaoPct =
    orcRows.length > 0 ? round1((aprovados.length / orcRows.length) * 100) : 0;

  const orcamentosLista = orcRows.slice(0, 100).map((o) => {
    const venda = Number(o.valor_total ?? 0);
    const lucro = Number(o.lucro_liquido ?? 0);
    return {
      id: String(o.id),
      codigoExibicao: String(o.codigo_exibicao ?? ""),
      clienteNome: String(o.cliente_nome ?? "Cliente"),
      vendedorNome: String(o.vendedor_nome ?? "Atendimento Comercial"),
      status: String(o.status ?? "rascunho"),
      custoTotal: round2(Number(o.custo_total ?? 0)),
      valorTotal: round2(venda),
      lucroLiquido: round2(lucro),
      margemPct: venda > 0 ? round1((lucro / venda) * 100) : Number(o.margem_lucro_pct ?? 0),
      criadoEm: String(o.created_at ?? ""),
    };
  });

  // Margem por produto (prioriza linhas reais de mg_orcamento_itens; fallback para payload_json.itens ou rateio)
  const produtoAgg = new Map<
    string,
    { orcamentosCount: number; quantidadeTotal: number; faturamento: number; custoTotal: number }
  >();
  const addProdutoAgg = (produto: string, qty: number, faturamento: number, custoTotal: number) => {
    const prev = produtoAgg.get(produto) ?? {
      orcamentosCount: 0,
      quantidadeTotal: 0,
      faturamento: 0,
      custoTotal: 0,
    };
    produtoAgg.set(produto, {
      orcamentosCount: prev.orcamentosCount + 1,
      quantidadeTotal: prev.quantidadeTotal + qty,
      faturamento: prev.faturamento + faturamento,
      custoTotal: prev.custoTotal + custoTotal,
    });
  };

  for (const o of aprovados) {
    const orcId = String(o.id);
    const dbItens = itensByOrcId.get(orcId) ?? [];
    if (dbItens.length > 0) {
      for (const it of dbItens) {
        const produto = String(it.titulo_servico ?? "Serviço Gráfico").trim() || "Serviço Gráfico";
        const qty = Math.max(0, Number(it.quantidade ?? 1));
        const itVal = Number(it.valor_total ?? 0);
        const itCusto = Number(it.custo_total ?? 0);
        addProdutoAgg(produto, qty, itVal, itCusto);
      }
      continue;
    }

    const payload = parseJsonObject(o.payload_json);
    const itens = Array.isArray(payload.itens)
      ? (payload.itens as Array<Record<string, unknown>>)
      : [];
    const orcValor = Number(o.valor_total ?? 0);
    const orcCusto = Number(o.custo_total ?? 0);

    if (itens.length === 0) {
      addProdutoAgg("Serviço Gráfico", 1, orcValor, orcCusto);
      continue;
    }

    const hasExplicitTotals = itens.some(
      (it) =>
        Number(it.valorTotal ?? it.valor_total ?? 0) > 0 ||
        Number(it.custoTotal ?? it.custo_total ?? 0) > 0,
    );
    const rateioVal = itens.length > 0 ? orcValor / itens.length : 0;
    const rateioCusto = itens.length > 0 ? orcCusto / itens.length : 0;

    for (const it of itens) {
      const produto =
        String(it.tituloServico ?? it.titulo_servico ?? "Serviço Gráfico").trim() ||
        "Serviço Gráfico";
      const qty = Math.max(0, Number(it.quantidade ?? 1));
      const itVal = hasExplicitTotals ? Number(it.valorTotal ?? it.valor_total ?? 0) : rateioVal;
      const itCusto = hasExplicitTotals
        ? Number(it.custoTotal ?? it.custo_total ?? 0)
        : rateioCusto;
      addProdutoAgg(produto, qty, itVal, itCusto);
    }
  }

  const margemPorProduto = [...produtoAgg.entries()]
    .map(([produto, v]) => {
      const lucroLiquido = round2(v.faturamento - v.custoTotal);
      const margemPct = v.faturamento > 0 ? round1((lucroLiquido / v.faturamento) * 100) : 0;
      return {
        produto,
        orcamentosCount: v.orcamentosCount,
        quantidadeTotal: round2(v.quantidadeTotal),
        faturamento: round2(v.faturamento),
        custoTotal: round2(v.custoTotal),
        lucroLiquido,
        margemPct,
      };
    })
    .sort((a, b) => b.faturamento - a.faturamento);

  // Margem por vendedor
  const vendedorAgg = new Map<
    string,
    {
      totalOrcamentos: number;
      aprovadosCount: number;
      faturamento: number;
      custoTotal: number;
      lucroLiquido: number;
    }
  >();
  for (const o of orcRows) {
    const vendedor = String(o.vendedor_nome ?? "Atendimento Comercial").trim() || "Atendimento Comercial";
    const st = String(o.status ?? "");
    const isApproved = st === "aprovado" || st === "convertido_os";
    const prev = vendedorAgg.get(vendedor) ?? {
      totalOrcamentos: 0,
      aprovadosCount: 0,
      faturamento: 0,
      custoTotal: 0,
      lucroLiquido: 0,
    };
    prev.totalOrcamentos += 1;
    if (isApproved) {
      prev.aprovadosCount += 1;
      prev.faturamento += Number(o.valor_total ?? 0);
      prev.custoTotal += Number(o.custo_total ?? 0);
      prev.lucroLiquido += Number(o.lucro_liquido ?? 0);
    }
    vendedorAgg.set(vendedor, prev);
  }
  const margemPorVendedor = [...vendedorAgg.entries()]
    .map(([vendedor, v]) => ({
      vendedor,
      totalOrcamentos: v.totalOrcamentos,
      aprovadosCount: v.aprovadosCount,
      faturamento: round2(v.faturamento),
      custoTotal: round2(v.custoTotal),
      lucroLiquido: round2(v.lucroLiquido),
      margemPct: v.faturamento > 0 ? round1((v.lucroLiquido / v.faturamento) * 100) : 0,
    }))
    .sort((a, b) => b.faturamento - a.faturamento);

  // Produção (O.S.)
  const allOsRows = (osRes.data ?? []) as Array<Record<string, unknown>>;
  const osFiltered = allOsRows.filter((o) => isDateInPeriod(o.created_at, de, ate));
  const etapaMap = new Map<string, { count: number; valorTotal: number }>();
  let osAtivasCount = 0;
  let osEntreguesCount = 0;
  let osAtrasadasCount = 0;
  let valorTotalOs = 0;

  const ordensLista = osFiltered.slice(0, 100).map((o) => {
    const etapa = String(o.etapa_kanban ?? "aguardando_arte");
    const prazoStr = String(o.prazo_entrega ?? "");
    const prazoMs = prazoStr ? new Date(prazoStr).getTime() : NaN;
    const atrasada = etapa !== "entregue" && Number.isFinite(prazoMs) && prazoMs < nowMs;
    const cli = parseJsonObject(o.cliente_snapshot_json);
    return {
      id: String(o.id),
      codigoExibicao: String(o.codigo_exibicao ?? ""),
      tituloServico: String(o.titulo_servico ?? "Ordem de Serviço"),
      clienteNome: String(cli.nomeRazao ?? cli.nome ?? "Cliente"),
      etapaKanban: etapa,
      prazoEntrega: prazoStr,
      valorTotal: round2(Number(o.valor_total ?? 0)),
      atrasada,
    };
  });

  for (const o of osFiltered) {
    const etapa = String(o.etapa_kanban ?? "aguardando_arte");
    const val = Number(o.valor_total ?? 0);
    valorTotalOs += val;
    if (etapa === "entregue") osEntreguesCount += 1;
    else {
      osAtivasCount += 1;
      const prazoStr = String(o.prazo_entrega ?? "");
      const prazoMs = prazoStr ? new Date(prazoStr).getTime() : NaN;
      if (Number.isFinite(prazoMs) && prazoMs < nowMs) osAtrasadasCount += 1;
    }
    const prev = etapaMap.get(etapa) ?? { count: 0, valorTotal: 0 };
    etapaMap.set(etapa, { count: prev.count + 1, valorTotal: prev.valorTotal + val });
  }

  // Consumo de substratos/insumos via mg_estoque_movimentacoes
  const movFiltered = ((movRes.data ?? []) as Array<Record<string, unknown>>).filter((m) =>
    isDateInPeriod(m.created_at, de, ate),
  );
  const consumoMap = new Map<
    string,
    {
      entidadeTipo: "substrato" | "insumo" | "retalho";
      itemNome: string;
      quantidadeConsumida: number;
      custoTotal: number;
      movimentacoesCount: number;
    }
  >();
  for (const m of movFiltered) {
    const tipo = String(m.tipo ?? "");
    if (tipo !== "baixa_os" && tipo !== "uso_retalho") continue;
    const entRaw = String(m.entidade_tipo ?? "substrato");
    const entidadeTipo: "substrato" | "insumo" | "retalho" =
      entRaw === "insumo" || entRaw === "retalho" ? entRaw : "substrato";
    const itemNome = String(m.item_nome ?? "Material");
    const qty = Math.abs(Number(m.quantidade ?? 0));
    const custoUnit = Number(m.custo_unitario ?? 0);
    const key = `${entidadeTipo}::${itemNome}`;
    const prev = consumoMap.get(key) ?? {
      entidadeTipo,
      itemNome,
      quantidadeConsumida: 0,
      custoTotal: 0,
      movimentacoesCount: 0,
    };
    prev.quantidadeConsumida += qty;
    prev.custoTotal += qty * custoUnit;
    prev.movimentacoesCount += 1;
    consumoMap.set(key, prev);
  }

  const consumoEstoque = [...consumoMap.values()]
    .map((c) => ({
      ...c,
      quantidadeConsumida: round2(c.quantidadeConsumida),
      custoTotal: round2(c.custoTotal),
    }))
    .sort((a, b) => b.custoTotal - a.custoTotal || b.quantidadeConsumida - a.quantidadeConsumida);

  // RKW & Máquinas (usando O.S. ativas para ocupação)
  const activeOsAll =
    osAtivasRes.data !== null
      ? (osAtivasRes.data as Array<Record<string, unknown>>)
      : allOsRows.filter((o) => String(o.etapa_kanban ?? "") !== "entregue");
  const maqAggs = buildMachineOccupancy(
    (maqRes.data ?? []) as Array<Record<string, unknown>>,
    activeOsAll,
  );
  const totalDespesasMensais = round2(
    ((despRes.data ?? []) as Array<Record<string, unknown>>).reduce(
      (acc, d) => acc + Number(d.valor_mensal ?? 0),
      0,
    ),
  );
  const centrosCusto = ((ccRes.data ?? []) as Array<Record<string, unknown>>).map((c) => ({
    id: String(c.id),
    codigo: String(c.codigo ?? ""),
    nome: String(c.nome ?? ""),
    tipoCentro: String(c.tipo_centro ?? "produtivo"),
    horasProdutivasMes: round2(Number(c.horas_produtivas_mes ?? 0)),
    custoDiretoMensal: round2(Number(c.custo_direto_mensal ?? 0)),
    custoIndiretoRateado: round2(Number(c.custo_indireto_rateado ?? 0)),
    custoHoraRkwCalculado: round2(Number(c.custo_hora_rkw_calculado ?? 0)),
  }));

  // Fluxo de caixa realizado & previsto
  const finRows = ((finRes.data ?? []) as Array<Record<string, unknown>>).filter((f) => {
    const refDate =
      String(f.status ?? "") === "pago" && f.pago_em
        ? String(f.pago_em).slice(0, 10)
        : String(f.data_vencimento ?? f.data_emissao ?? "");
    return isDateInPeriod(refDate, de, ate);
  });

  let receberRealizado = 0;
  let pagarRealizado = 0;
  let receberPrevisto = 0;
  let pagarPrevisto = 0;
  const serieMap = new Map<
    string,
    {
      competencia: string;
      receberRealizado: number;
      pagarRealizado: number;
      receberPrevisto: number;
      pagarPrevisto: number;
    }
  >();

  for (const f of finRows) {
    const tipo = String(f.tipo ?? "pagar");
    const status = String(f.status ?? "pendente");
    if (status === "cancelado") continue;
    const val = Number(f.valor_liquido ?? f.valor_bruto ?? 0);
    const refDate =
      status === "pago" && f.pago_em
        ? String(f.pago_em).slice(0, 10)
        : String(f.data_vencimento ?? f.data_emissao ?? new Date().toISOString().slice(0, 10));
    const comp = refDate.slice(0, 7) || "Sem data";
    const row = serieMap.get(comp) ?? {
      competencia: comp,
      receberRealizado: 0,
      pagarRealizado: 0,
      receberPrevisto: 0,
      pagarPrevisto: 0,
    };

    if (status === "pago") {
      if (tipo === "receber") {
        receberRealizado += val;
        row.receberRealizado += val;
      } else {
        pagarRealizado += val;
        row.pagarRealizado += val;
      }
    } else if (status === "pendente") {
      if (tipo === "receber") {
        receberPrevisto += val;
        row.receberPrevisto += val;
      } else {
        pagarPrevisto += val;
        row.pagarPrevisto += val;
      }
    }
    serieMap.set(comp, row);
  }

  const seriesMensal = [...serieMap.values()]
    .map((s) => ({
      competencia: s.competencia,
      receberRealizado: round2(s.receberRealizado),
      pagarRealizado: round2(s.pagarRealizado),
      receberPrevisto: round2(s.receberPrevisto),
      pagarPrevisto: round2(s.pagarPrevisto),
    }))
    .sort((a, b) => a.competencia.localeCompare(b.competencia));

  // Documentos Fiscais
  const docsFiltered = ((docRes.data ?? []) as Array<Record<string, unknown>>).filter((d) =>
    isDateInPeriod(d.created_at, de, ate),
  );
  const docTipoMap = new Map<string, { count: number; valorTotal: number }>();
  let docValorTotal = 0;
  for (const d of docsFiltered) {
    const tipo = String(d.tipo_documento ?? "nfe");
    const val = Number(d.valor_total ?? 0);
    docValorTotal += val;
    const prev = docTipoMap.get(tipo) ?? { count: 0, valorTotal: 0 };
    docTipoMap.set(tipo, { count: prev.count + 1, valorTotal: prev.valorTotal + val });
  }

  return {
    periodo: {
      de: de ?? null,
      ate: ate ?? null,
    },
    resumoComercial: {
      totalOrcamentos: orcRows.length,
      aprovadosCount: aprovados.length,
      convertidosCount,
      taxaConversaoPct,
      faturamentoAprovado,
      custoTotalAprovado,
      lucroLiquidoAprovado,
      margemMediaPct,
    },
    orcamentosLista,
    margemPorProduto,
    margemPorVendedor,
    producaoResumo: {
      totalOs: osFiltered.length,
      ativasCount: osAtivasCount,
      entreguesCount: osEntreguesCount,
      atrasadasCount: osAtrasadasCount,
      valorTotalOs: round2(valorTotalOs),
      porEtapa: [...etapaMap.entries()].map(([etapa, v]) => ({
        etapa,
        count: v.count,
        valorTotal: round2(v.valorTotal),
      })),
      ordensLista,
    },
    consumoEstoque,
    rkwMaquinas: {
      totalDespesasMensais,
      centrosCusto,
      maquinas: maqAggs.map((m) => {
        const horasAlocadasAtivas = round2(m.minutosAlocados / 60);
        return {
          id: m.id,
          nome: m.nome,
          categoria: m.categoria,
          custoHoraRkwEfetivo: round2(m.custoHoraRkwEfetivo),
          horasMesReferencia: m.horasMesReferencia,
          horasAlocadasAtivas,
          ocupacaoPct:
            m.horasMesReferencia > 0
              ? Math.min(999, round1((horasAlocadasAtivas / m.horasMesReferencia) * 100))
              : 0,
        };
      }),
    },
    fluxoCaixa: {
      receberRealizado: round2(receberRealizado),
      pagarRealizado: round2(pagarRealizado),
      saldoRealizado: round2(receberRealizado - pagarRealizado),
      receberPrevisto: round2(receberPrevisto),
      pagarPrevisto: round2(pagarPrevisto),
      saldoProjetado: round2(receberRealizado + receberPrevisto - pagarRealizado - pagarPrevisto),
      seriesMensal,
    },
    documentosFiscais: {
      totalCount: docsFiltered.length,
      valorTotal: round2(docValorTotal),
      porTipo: [...docTipoMap.entries()].map(([tipo, v]) => ({
        tipo,
        count: v.count,
        valorTotal: round2(v.valorTotal),
      })),
      recentes: docsFiltered.slice(0, 50).map((d) => ({
        id: String(d.id),
        tipoDocumento: String(d.tipo_documento ?? "nfe"),
        numero: Number(d.numero ?? 1),
        serie: String(d.serie ?? "1"),
        clienteNome: String(d.cliente_nome ?? ""),
        osCodigo: d.os_codigo ? String(d.os_codigo) : null,
        valorTotal: round2(Number(d.valor_total ?? 0)),
        status: String(d.status ?? "homologacao_emitida"),
        criadoEm: String(d.created_at ?? ""),
      })),
    },
  };
}
