/**
 * Utilitários de formatação numérica, monetária (BRL) e percentual no padrão brasileiro (pt-BR).
 * Garante sempre vírgula decimal e 2 casas para valores em reais (`R$ 0,00`).
 */

export function formatNumberBR(value: number, minDecimals = 0, maxDecimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString("pt-BR", {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  });
}

export function formatBRL(value: number, decimals = 2): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `R$ ${formatNumberBR(safe, decimals, decimals)}`;
}

export function formatPercentBR(value: number, maxDecimals = 1): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${formatNumberBR(safe, 0, maxDecimals)}%`;
}

/**
 * Converte string digitada no padrão brasileiro ou decimal ("70.224,50", "4,8", "4.8")
 * para número finito, ou retorna `null` quando vazia/incompleta.
 */
export function parseBRNumberInput(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s+/g, "").replace(/^R\$/i, "");
  if (!trimmed || trimmed === "-") return null;

  let normalized = trimmed;
  if (trimmed.includes(",")) {
    normalized = trimmed.replace(/\./g, "").replace(",", ".");
  } else if ((trimmed.match(/\./g) ?? []).length > 1) {
    normalized = trimmed.replace(/\./g, "");
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}
