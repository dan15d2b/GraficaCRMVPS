import {
  precoParaCentavos,
  type ConfigTecnicaGrafica,
  type Produto,
} from "@/lib/schemas/produtos";

/**
 * EDITAR O PRODUTO PELA TELA — o texto de quem digita vira o corpo do PATCH.
 *
 * ─── Por que isto mora FORA do componente ────────────────────────────────
 *
 * A tela só oferecia criar, importar, desativar e fotos: para corrigir um
 * preço era preciso reimportar a planilha (que de propósito não grava
 * `descricao` nem `ativo`). O `PATCH /api/v1/products/:id` já aceita mudanças
 * parciais desde sempre — faltava quem mandasse.
 *
 * Duas regras vivem aqui, e as duas precisam de teste sem DOM:
 *
 *  1. **Só o que mudou.** O PATCH é parcial, e a rota recusa corpo vazio com
 *     422 ("Nada para alterar."). Mandar o formulário inteiro a cada clique
 *     regravaria `updated_at` e geraria auditoria de mutação que não houve.
 *     Por isso o corpo é um DIFF contra a linha que está na tela — e a única
 *     coisa que não dá pra comparar é o preço em texto, que passa pela mesma
 *     régua fechada de sempre (`precoParaCentavos`).
 *
 *  2. **`origem` manda.** Vocabulário de `origem` é ABERTO (sem CHECK no
 *     banco): "manual" e "planilha" são escritos por quem opera este CRM,
 *     qualquer outra linha veio de uma integração que vai SOBRESCREVER o que
 *     for editado aqui na próxima sincronização. Então origem externa abre o
 *     formulário somente leitura com o aviso de que o lugar de editar é a
 *     origem — e as fotos continuam livres, porque a integração não as toca.
 */

/** O formulário: texto na tela, centavos e booleanos no PATCH. */
export interface RascunhoDaEdicao {
  codigo: string;
  nome: string;
  descricao: string;
  marca: string;
  categoria: string;
  preco: string;
  custo: string;
  quantidade: string;
  controla_estoque: boolean;
  // Aba "Configuração técnica" (MetrikGraf)
  margem_padrao_pct: string;
  impostos_padrao_pct: string;
  largura_padrao_cm: string;
  altura_padrao_cm: string;
  sangria_padrao_mm: string;
  trava_fibra: boolean;
  substrato_padrao_codigo: string;
  maquina_padrao_codigo: string;
  acabamentos_padrao_codigos: string[];
}

/** Origens que ESTE CRM escreve. Todo o resto veio de fora. */
const ORIGENS_DO_CRM = new Set(["manual", "planilha"]);

/**
 * `true` quando a linha é de uma fonte externa e editar aqui não vale.
 *
 * Origem vazia NÃO conta: linha antiga sem `origem` não indica fonte nenhuma,
 * e trancar a edição de catálogo legado por campo em branco seria pior que
 * deixar editar. Já um valor desconhecido CONTA — vocabulário aberto significa
 * que alguém escreveu aquilo de propósito, e o conservador aqui é não prometer
 * edição que a sincronização apaga.
 */
export function sincronizadoDeOrigem(origem: string): boolean {
  const valor = origem.trim().toLowerCase();
  if (valor === "") return false;
  return !ORIGENS_DO_CRM.has(valor);
}

/** Centavos do banco → o texto que a pessoa digita (24990 → "249,90"). */
export function centavosParaTexto(centavos: number | null): string {
  if (centavos === null) return "";
  const inteiro = Math.floor(centavos / 100)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const decimal = (centavos % 100).toString().padStart(2, "0");
  return `${inteiro},${decimal}`;
}

function numeroParaTextoOpcional(val: unknown): string {
  if (typeof val !== "number" || !Number.isFinite(val)) return "";
  return String(val).replace(".", ",");
}

function parseNumeroOpcional(raw: string | undefined): { empty: true } | { empty: false; value: number | null } {
  const trimmed = (raw ?? "").trim();
  if (trimmed === "") return { empty: true };
  const normalized = trimmed.includes(",") ? trimmed.replace(/\./g, "").replace(",", ".") : trimmed;
  const num = Number(normalized);
  if (!Number.isFinite(num)) return { empty: false, value: null };
  return { empty: false, value: num };
}

function extrairCamposTecnicos(cfg?: ConfigTecnicaGrafica | null) {
  const planos = Array.isArray(cfg?.planos_padrao_json) ? cfg.planos_padrao_json : [];
  const plano0 =
    planos[0] && typeof planos[0] === "object" ? (planos[0] as Record<string, unknown>) : null;

  const larguraCm =
    typeof cfg?.largura_padrao_cm === "number"
      ? cfg.largura_padrao_cm
      : typeof plano0?.largura_mm === "number" && plano0.largura_mm > 0
        ? Math.round((plano0.largura_mm / 10) * 100) / 100
        : null;
  const alturaCm =
    typeof cfg?.altura_padrao_cm === "number"
      ? cfg.altura_padrao_cm
      : typeof plano0?.altura_mm === "number" && plano0.altura_mm > 0
        ? Math.round((plano0.altura_mm / 10) * 100) / 100
        : null;

  const substratoCodigo =
    typeof cfg?.substrato_padrao_codigo === "string" && cfg.substrato_padrao_codigo.trim()
      ? cfg.substrato_padrao_codigo.trim()
      : typeof plano0?.substrato_codigo === "string" && plano0.substrato_codigo.trim()
        ? plano0.substrato_codigo.trim()
        : "";

  const maquinaCodigo =
    typeof cfg?.maquina_padrao_codigo === "string" && cfg.maquina_padrao_codigo.trim()
      ? cfg.maquina_padrao_codigo.trim()
      : typeof plano0?.maquina_codigo === "string" && plano0.maquina_codigo.trim()
        ? plano0.maquina_codigo.trim()
        : "";

  const acabCodigosDirect = Array.isArray(cfg?.acabamentos_padrao_codigos)
    ? cfg.acabamentos_padrao_codigos.map(String).filter(Boolean)
    : [];
  const acabComuns = Array.isArray(cfg?.acabamentos_comuns_json)
    ? cfg.acabamentos_comuns_json
        .map((a) =>
          a && typeof a === "object"
            ? String((a as Record<string, unknown>).acabamento_codigo ?? "")
            : "",
        )
        .filter(Boolean)
    : [];

  return {
    margem_padrao_pct: numeroParaTextoOpcional(cfg?.margem_padrao_pct),
    impostos_padrao_pct: numeroParaTextoOpcional(cfg?.impostos_padrao_pct),
    largura_padrao_cm: numeroParaTextoOpcional(larguraCm),
    altura_padrao_cm: numeroParaTextoOpcional(alturaCm),
    sangria_padrao_mm: numeroParaTextoOpcional(cfg?.sangria_padrao_mm),
    trava_fibra: Boolean(cfg?.trava_fibra),
    substrato_padrao_codigo: substratoCodigo,
    maquina_padrao_codigo: maquinaCodigo,
    acabamentos_padrao_codigos: acabCodigosDirect.length > 0 ? acabCodigosDirect : acabComuns,
  };
}

/** O formulário já preenchido com a linha que está na tela. */
export function rascunhoDaEdicao(produto: Produto): RascunhoDaEdicao {
  const tech = extrairCamposTecnicos(produto.config_tecnica_grafica);
  return {
    codigo: produto.codigo,
    nome: produto.nome,
    descricao: produto.descricao ?? "",
    marca: produto.marca ?? "",
    categoria: produto.categoria ?? "",
    preco: centavosParaTexto(produto.preco_cents),
    custo: centavosParaTexto(produto.custo_cents),
    quantidade: String(produto.quantidade),
    controla_estoque: produto.controla_estoque,
    ...tech,
  };
}

export interface ResultadoDaEdicao {
  /** O corpo do PATCH: vazio quando nada mudou. */
  corpo: Record<string, unknown>;
  /** Motivo para não ir ao servidor, já traduzido para quem lê. */
  erro?: string;
}

type Tradutor = (texto: string) => string;

function assinaturaTecnicaDoRascunho(r: Partial<RascunhoDaEdicao>): string {
  const acab = Array.isArray(r.acabamentos_padrao_codigos)
    ? [...r.acabamentos_padrao_codigos].map((c) => c.trim()).filter(Boolean).sort()
    : [];
  return JSON.stringify({
    margem: (r.margem_padrao_pct ?? "").trim(),
    impostos: (r.impostos_padrao_pct ?? "").trim(),
    largura: (r.largura_padrao_cm ?? "").trim(),
    altura: (r.altura_padrao_cm ?? "").trim(),
    sangria: (r.sangria_padrao_mm ?? "").trim(),
    trava: Boolean(r.trava_fibra),
    sub: (r.substrato_padrao_codigo ?? "").trim(),
    maq: (r.maquina_padrao_codigo ?? "").trim(),
    acab,
  });
}

/**
 * O diff do formulário contra a linha. Só campos DIFERENTES entram — é o que
 * faz "sem mudança" virar `{}` (e a tela avisar) em vez de um PATCH que
 * regrava tudo igual.
 */
export function corpoDaEdicao(
  rascunho: RascunhoDaEdicao,
  produto: Produto,
  t: Tradutor,
): ResultadoDaEdicao {
  // Preço e custo falham FECHADO, como na criação: texto que não dá pra ler é
  // erro com motivo, não um número chutado.
  const preco = precoParaCentavos(rascunho.preco);
  if (preco === null) return { corpo: {}, erro: t("Preço inválido. Escreva assim: 5.499,00") };
  const custo = rascunho.custo.trim() === "" ? null : precoParaCentavos(rascunho.custo);
  if (rascunho.custo.trim() !== "" && custo === null) {
    return { corpo: {}, erro: t("Custo inválido.") };
  }

  // O código é identidade: mesma normalização do schema (espaço duplo vira
  // um), senão "IP15  " pareceria mudança e a rota devolveria 409.
  const codigo = rascunho.codigo.trim().replace(/\s+/g, " ");
  const nome = rascunho.nome.trim();
  const descricao = rascunho.descricao.trim();
  const marca = rascunho.marca.trim();
  const categoria = rascunho.categoria.trim();
  const quantidade = Math.max(0, Math.trunc(Number(rascunho.quantidade.replace(",", ".")) || 0));

  const corpo: Record<string, unknown> = {};
  if (codigo !== produto.codigo) corpo.codigo = codigo;
  if (nome !== produto.nome) corpo.nome = nome;
  if (descricao !== (produto.descricao ?? "")) corpo.descricao = descricao;
  if (marca !== (produto.marca ?? "")) corpo.marca = marca;
  if (categoria !== (produto.categoria ?? "")) corpo.categoria = categoria;
  if (preco !== produto.preco_cents) corpo.preco_cents = preco;
  if (custo !== produto.custo_cents) corpo.custo_cents = custo;
  if (rascunho.controla_estoque !== produto.controla_estoque) {
    corpo.controla_estoque = rascunho.controla_estoque;
  }
  if (quantidade !== produto.quantidade) corpo.quantidade = quantidade;

  const inicial = rascunhoDaEdicao(produto);
  if (assinaturaTecnicaDoRascunho(rascunho) !== assinaturaTecnicaDoRascunho(inicial)) {
    const margemParsed = parseNumeroOpcional(rascunho.margem_padrao_pct);
    if (!margemParsed.empty && (margemParsed.value === null || margemParsed.value < 0 || margemParsed.value > 95)) {
      return { corpo: {}, erro: t("Margem padrão (%) inválida (use 0 a 95).") };
    }
    const impostosParsed = parseNumeroOpcional(rascunho.impostos_padrao_pct);
    if (!impostosParsed.empty && (impostosParsed.value === null || impostosParsed.value < 0 || impostosParsed.value > 95)) {
      return { corpo: {}, erro: t("Impostos padrão (%) inválidos (use 0 a 95).") };
    }
    const mVal = margemParsed.empty ? 0 : (margemParsed.value ?? 0);
    const iVal = impostosParsed.empty ? 0 : (impostosParsed.value ?? 0);
    if (mVal + iVal >= 95) {
      return { corpo: {}, erro: t("A soma de margem e impostos padrão deve ser menor que 95%.") };
    }

    const larguraParsed = parseNumeroOpcional(rascunho.largura_padrao_cm);
    if (!larguraParsed.empty && (larguraParsed.value === null || larguraParsed.value <= 0 || larguraParsed.value > 5000)) {
      return { corpo: {}, erro: t("Largura padrão (cm) deve ser maior que zero.") };
    }
    const alturaParsed = parseNumeroOpcional(rascunho.altura_padrao_cm);
    if (!alturaParsed.empty && (alturaParsed.value === null || alturaParsed.value <= 0 || alturaParsed.value > 5000)) {
      return { corpo: {}, erro: t("Altura padrão (cm) deve ser maior que zero.") };
    }
    const sangriaParsed = parseNumeroOpcional(rascunho.sangria_padrao_mm);
    if (!sangriaParsed.empty && (sangriaParsed.value === null || sangriaParsed.value < 0 || sangriaParsed.value > 150)) {
      return { corpo: {}, erro: t("Sangria padrão (mm) deve estar entre 0 e 150.") };
    }

    const substratoCodigo = (rascunho.substrato_padrao_codigo ?? "").trim() || null;
    const maquinaCodigo = (rascunho.maquina_padrao_codigo ?? "").trim() || null;
    const acabCodigos = [...new Set((rascunho.acabamentos_padrao_codigos ?? []).map((s) => s.trim()).filter(Boolean))];

    const prevCfg = produto.config_tecnica_grafica ?? {};
    const prevPlanos = Array.isArray(prevCfg.planos_padrao_json) ? [...prevCfg.planos_padrao_json] : [];

    const wMm = larguraParsed.empty ? null : Math.round((larguraParsed.value ?? 0) * 100) / 10;
    const hMm = alturaParsed.empty ? null : Math.round((alturaParsed.value ?? 0) * 100) / 10;

    if (prevPlanos.length > 0 && prevPlanos[0] && typeof prevPlanos[0] === "object") {
      const p0 = { ...(prevPlanos[0] as Record<string, unknown>) };
      if (wMm !== null) p0.largura_mm = wMm;
      if (hMm !== null) p0.altura_mm = hMm;
      p0.substrato_codigo = substratoCodigo;
      p0.maquina_codigo = maquinaCodigo;
      prevPlanos[0] = p0;
    }

    const nextConfig: ConfigTecnicaGrafica = {
      ...prevCfg,
      margem_padrao_pct: margemParsed.empty ? null : margemParsed.value,
      impostos_padrao_pct: impostosParsed.empty ? null : impostosParsed.value,
      largura_padrao_cm: larguraParsed.empty ? null : larguraParsed.value,
      altura_padrao_cm: alturaParsed.empty ? null : alturaParsed.value,
      sangria_padrao_mm: sangriaParsed.empty ? null : sangriaParsed.value,
      trava_fibra: Boolean(rascunho.trava_fibra),
      substrato_padrao_codigo: substratoCodigo,
      maquina_padrao_codigo: maquinaCodigo,
      acabamentos_padrao_codigos: acabCodigos,
      ...(prevPlanos.length > 0 ? { planos_padrao_json: prevPlanos } : {}),
    };

    corpo.config_tecnica_grafica = nextConfig;
  }

  return { corpo };
}
