import { round } from "./math";

/** Variáveis padronizadas permitidas nas fórmulas configuráveis do MetrikGraf ERP. */
export const VARIAVEIS_PADRAO_FORMULA = [
  "LARGURA_M",
  "ALTURA_M",
  "AREA_M2",
  "PERIMETRO_M",
  "QTD",
  "FOLHAS_BRUTAS",
  "FOLHAS_ESTOQUE",
  "CUSTO_HORA_RKW",
  "SETUP_H",
  "VELOCIDADE",
  "CUSTO_INSUMO",
  "CUSTO_PRODUCAO",
  "IMPOSTOS_PCT",
  "MARGEM_PCT",
  "TAXA_PGTO_PCT",
] as const;

const FUNCOES_PERMITIDAS: Record<string, { minArgs: number; maxArgs: number; fn: (...args: number[]) => number }> = {
  ceil: { minArgs: 1, maxArgs: 1, fn: (a) => Math.ceil(a) },
  floor: { minArgs: 1, maxArgs: 1, fn: (a) => Math.floor(a) },
  round: {
    minArgs: 1,
    maxArgs: 2,
    fn: (a, d = 0) => round(a, Math.max(0, Math.min(6, Math.trunc(d)))),
  },
  abs: { minArgs: 1, maxArgs: 1, fn: (a) => Math.abs(a) },
  sqrt: {
    minArgs: 1,
    maxArgs: 1,
    fn: (a) => {
      if (a < 0) throw new FormulaExecutionError("Raiz quadrada de número negativo.");
      return Math.sqrt(a);
    },
  },
  min: { minArgs: 2, maxArgs: 10, fn: (...args) => Math.min(...args) },
  max: { minArgs: 2, maxArgs: 10, fn: (...args) => Math.max(...args) },
};

export class FormulaSyntaxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FormulaSyntaxError";
  }
}

export class FormulaExecutionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FormulaExecutionError";
  }
}

type Token =
  | { type: "number"; value: number }
  | { type: "ident"; value: string }
  | { type: "op"; value: "+" | "-" | "*" | "/" | "^" }
  | { type: "lparen" }
  | { type: "rparen" }
  | { type: "comma" };

export type AstNode =
  | { kind: "number"; value: number }
  | { kind: "var"; name: string }
  | { kind: "unary"; op: "+" | "-"; arg: AstNode }
  | { kind: "binary"; op: "+" | "-" | "*" | "/" | "^"; left: AstNode; right: AstNode }
  | { kind: "call"; name: string; args: AstNode[] };

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i]!;
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = "";
      let dotCount = 0;
      while (i < expr.length && /[0-9.]/.test(expr[i]!)) {
        if (expr[i] === ".") dotCount++;
        numStr += expr[i];
        i++;
      }
      if (dotCount > 1 || numStr === ".") {
        throw new FormulaSyntaxError(`Número inválido: "${numStr}"`);
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) throw new FormulaSyntaxError(`Número inválido: "${numStr}"`);
      tokens.push({ type: "number", value: val });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let ident = "";
      while (i < expr.length && /[A-Za-z0-9_]/.test(expr[i]!)) {
        ident += expr[i];
        i++;
      }
      tokens.push({ type: "ident", value: ident });
      continue;
    }
    if (ch === "+" || ch === "-" || ch === "*" || ch === "/" || ch === "^") {
      tokens.push({ type: "op", value: ch });
      i++;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i++;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i++;
      continue;
    }
    if (ch === ",") {
      tokens.push({ type: "comma" });
      i++;
      continue;
    }
    throw new FormulaSyntaxError(`Caractere não permitido na fórmula: "${ch}"`);
  }
  return tokens;
}

/**
 * Faz parsing seguro para AST (sem `eval` nem `Function`), validando sintaxe,
 * funções permitidas e variáveis existentes.
 */
export function parseFormulaAst(
  expressao: string,
  variaveisPermitidas: readonly string[] = VARIAVEIS_PADRAO_FORMULA
): { ast: AstNode; variaveisUsadas: string[] } {
  const trimmed = expressao.trim();
  if (!trimmed) throw new FormulaSyntaxError("A expressão da fórmula não pode estar vazia.");

  const tokens = tokenize(trimmed);
  let pos = 0;
  const permitidasSet = new Set(variaveisPermitidas);
  const usadasSet = new Set<string>();

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression(): AstNode {
    return parseAdditive();
  }

  function parseAdditive(): AstNode {
    let node = parseMultiplicative();
    while (peek()?.type === "op" && (peek() as { type: "op"; value: string }).value.match(/^[+-]$/)) {
      const op = (consume() as { type: "op"; value: "+" | "-" }).value;
      const right = parseMultiplicative();
      node = { kind: "binary", op, left: node, right };
    }
    return node;
  }

  function parseMultiplicative(): AstNode {
    let node = parsePower();
    while (peek()?.type === "op" && (peek() as { type: "op"; value: string }).value.match(/^[*/]$/)) {
      const op = (consume() as { type: "op"; value: "*" | "/" }).value;
      const right = parsePower();
      node = { kind: "binary", op, left: node, right };
    }
    return node;
  }

  function parsePower(): AstNode {
    let node = parseUnary();
    if (peek()?.type === "op" && (peek() as { type: "op"; value: string }).value === "^") {
      consume();
      const right = parsePower();
      node = { kind: "binary", op: "^", left: node, right };
    }
    return node;
  }

  function parseUnary(): AstNode {
    const t = peek();
    if (t?.type === "op" && (t.value === "+" || t.value === "-")) {
      consume();
      return { kind: "unary", op: t.value, arg: parseUnary() };
    }
    return parsePrimary();
  }

  function parsePrimary(): AstNode {
    const t = peek();
    if (!t) throw new FormulaSyntaxError("Fim inesperado da expressão.");

    if (t.type === "number") {
      consume();
      return { kind: "number", value: t.value };
    }

    if (t.type === "ident") {
      consume();
      if (peek()?.type === "lparen") {
        const fnName = t.value.toLowerCase();
        const spec = FUNCOES_PERMITIDAS[fnName];
        if (!spec) {
          throw new FormulaSyntaxError(`Função não permitida: "${t.value}". Permitidas: ${Object.keys(FUNCOES_PERMITIDAS).join(", ")}`);
        }
        consume();
        const args: AstNode[] = [];
        if (peek()?.type !== "rparen") {
          args.push(parseExpression());
          while (peek()?.type === "comma") {
            consume();
            args.push(parseExpression());
          }
        }
        if (peek()?.type !== "rparen") {
          throw new FormulaSyntaxError(`Esperado ")" após argumentos de ${t.value}()`);
        }
        consume();
        if (args.length < spec.minArgs || args.length > spec.maxArgs) {
          throw new FormulaSyntaxError(`Função ${t.value}() espera entre ${spec.minArgs} e ${spec.maxArgs} argumento(s).`);
        }
        return { kind: "call", name: fnName, args };
      }

      if (!permitidasSet.has(t.value)) {
        throw new FormulaSyntaxError(`Variável desconhecida ou não permitida: "${t.value}"`);
      }
      usadasSet.add(t.value);
      return { kind: "var", name: t.value };
    }

    if (t.type === "lparen") {
      consume();
      const inner = parseExpression();
      if (peek()?.type !== "rparen") {
        throw new FormulaSyntaxError('Parêntese "(" sem fechamento ")".');
      }
      consume();
      return inner;
    }

    throw new FormulaSyntaxError("Token inesperado na expressão.");
  }

  const ast = parseExpression();
  if (pos < tokens.length) {
    throw new FormulaSyntaxError("Tokens sobrando após o término da expressão.");
  }

  return { ast, variaveisUsadas: [...usadasSet] };
}

function evalAstNode(node: AstNode, contexto: Record<string, number>): number {
  switch (node.kind) {
    case "number":
      return node.value;
    case "var": {
      const val = contexto[node.name];
      if (val === undefined || !Number.isFinite(val)) {
        throw new FormulaExecutionError(`Valor ausente ou inválido para a variável "${node.name}".`);
      }
      return val;
    }
    case "unary": {
      const arg = evalAstNode(node.arg, contexto);
      return node.op === "-" ? -arg : arg;
    }
    case "binary": {
      const l = evalAstNode(node.left, contexto);
      const r = evalAstNode(node.right, contexto);
      switch (node.op) {
        case "+":
          return l + r;
        case "-":
          return l - r;
        case "*":
          return l * r;
        case "/":
          if (Math.abs(r) < 1e-12) {
            throw new FormulaExecutionError("Divisão por zero detectada ao avaliar a fórmula.");
          }
          return l / r;
        case "^":
          return l ** r;
      }
    }
    case "call": {
      const spec = FUNCOES_PERMITIDAS[node.name]!;
      const evaluated = node.args.map((a) => evalAstNode(a, contexto));
      return spec.fn(...evaluated);
    }
  }
}

/** Valida e executa uma fórmula configurável sobre variáveis reais, retornando valor arredondado. */
export function avaliarFormula(
  expressao: string,
  contexto: Record<string, number>,
  variaveisPermitidas: readonly string[] = VARIAVEIS_PADRAO_FORMULA,
  casasDecimais = 2
): { ok: true; valor: number; variaveisUsadas: string[] } | { ok: false; erro: string } {
  try {
    const { ast, variaveisUsadas } = parseFormulaAst(expressao, variaveisPermitidas);
    const bruto = evalAstNode(ast, contexto);
    if (!Number.isFinite(bruto)) {
      return { ok: false, erro: "O resultado da fórmula não é um número finito." };
    }
    return { ok: true, valor: round(bruto, casasDecimais), variaveisUsadas };
  } catch (err) {
    return {
      ok: false,
      erro: err instanceof Error ? err.message : "Erro desconhecido ao validar fórmula.",
    };
  }
}
