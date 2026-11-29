/**
 * Utilitários numéricos determinísticos para o Motor de Cálculo.
 * Evita imprecisões binárias de ponto flutuante em arredondamentos financeiros e técnicos.
 */

/** Arredonda um número para `decimals` casas decimais usando compensação de epsilon. */
export function round(value: number, decimals = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round((value + Math.sign(value) * Number.EPSILON) * factor) / factor;
}

/** Garante que `value` permaneça dentro do intervalo `[min, max]`. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
