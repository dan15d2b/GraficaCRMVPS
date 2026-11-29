export interface LinhaDigitavelDecoded {
  linhaDigitavelLimpa: string;
  linhaDigitavelFormatada: string;
  codigoBarras44: string;
  bancoCodigo: string;
  bancoNome: string;
  fatorVencimento: number;
  dataVencimento: string | null;
  valor: number;
}

export interface ParsedBoletoPdfResult {
  confianca: "alta" | "media" | "manual_sem_texto";
  valor: number | null;
  dataVencimento: string | null;
  linhaDigitavel: string | null;
  codigoBarras: string | null;
  bancoNome: string | null;
  beneficiarioNome: string | null;
  beneficiarioCnpj: string | null;
  aviso: string | null;
  textoExtraidoPreview: string;
}

export type VencimentoAlertNivel =
  | "pago"
  | "cancelado"
  | "vencido"
  | "vence_hoje"
  | "proximo"
  | "em_dia";

export const BANCO_CODIGO_NOMES: Record<string, string> = {
  "001": "Banco do Brasil S.A.",
  "033": "Banco Santander (Brasil) S.A.",
  "077": "Banco Inter S.A.",
  "104": "Caixa Econômica Federal",
  "208": "Banco BTG Pactual S.A.",
  "237": "Banco Bradesco S.A.",
  "260": "Nu Pagamentos S.A. (Nubank)",
  "341": "Itaú Unibanco S.A.",
  "364": "Efí S.A. (Gerencianet)",
  "403": "Cora Sociedade de Crédito Direto",
  "461": "Asaas Gestão Financeira S.A.",
  "748": "Banco Cooperativo Sicredi",
  "756": "Banco Cooperativo Sicoob",
};

function mod10(digits: string): number {
  let sum = 0;
  let weight = 2;
  for (let i = digits.length - 1; i >= 0; i--) {
    let prod = Number(digits[i]) * weight;
    if (prod > 9) prod = Math.floor(prod / 10) + (prod % 10);
    sum += prod;
    weight = weight === 2 ? 1 : 2;
  }
  const rem = sum % 10;
  return rem === 0 ? 0 : 10 - rem;
}

function addUtcDaysIso(baseIso: string, days: number): string {
  const dt = new Date(`${baseIso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/**
 * Resolve o fator de vencimento FEBRABAN (reiniciado em 22/02/2025 com fator 1000).
 */
export function resolveFebrabanFatorVencimento(
  fator: number,
  refDate: Date = new Date(),
): string | null {
  if (!Number.isFinite(fator) || fator <= 0) return null;

  const legacyIso = addUtcDaysIso("1997-10-07", fator);
  if (fator < 1000) return legacyIso;

  const reset2025Iso = addUtcDaysIso("2025-02-22", fator - 1000);
  const legacyDiff = Math.abs(new Date(`${legacyIso}T12:00:00Z`).getTime() - refDate.getTime());
  const resetDiff = Math.abs(new Date(`${reset2025Iso}T12:00:00Z`).getTime() - refDate.getTime());

  return resetDiff <= legacyDiff ? reset2025Iso : legacyIso;
}

export function formatLinhaDigitavel(digits47: string): string {
  const d = digits47.replace(/\D/g, "");
  if (d.length !== 47) return digits47;
  return `${d.slice(0, 5)}.${d.slice(5, 10)} ${d.slice(10, 15)}.${d.slice(15, 21)} ${d.slice(21, 26)}.${d.slice(26, 32)} ${d[32]} ${d.slice(33)}`;
}

export function decodeLinhaDigitavel(
  rawInput: string,
  refDate: Date = new Date(),
): LinhaDigitavelDecoded | null {
  const digits = rawInput.replace(/\D/g, "");
  if (digits.length !== 47) return null;

  const c1Valid = mod10(digits.slice(0, 9)) === Number(digits[9]);
  const c2Valid = mod10(digits.slice(10, 20)) === Number(digits[20]);
  const c3Valid = mod10(digits.slice(21, 31)) === Number(digits[31]);
  if (!c1Valid || !c2Valid || !c3Valid) return null;

  const bancoCodigo = digits.slice(0, 3);
  const moeda = digits[3] ?? "9";
  const dvGeral = digits[32] ?? "1";
  const fator = Number(digits.slice(33, 37));
  const valorCents = Number(digits.slice(37, 47));
  const campoLivre = `${digits.slice(4, 9)}${digits.slice(10, 20)}${digits.slice(21, 31)}`;
  const codigoBarras44 = `${bancoCodigo}${moeda}${dvGeral}${digits.slice(33, 47)}${campoLivre}`;

  return {
    linhaDigitavelLimpa: digits,
    linhaDigitavelFormatada: formatLinhaDigitavel(digits),
    codigoBarras44,
    bancoCodigo,
    bancoNome: BANCO_CODIGO_NOMES[bancoCodigo] ?? `Banco ${bancoCodigo}`,
    fatorVencimento: fator,
    dataVencimento: resolveFebrabanFatorVencimento(fator, refDate),
    valor: Math.round(valorCents) / 100,
  };
}

function parseBrDateToIso(brDate: string): string | null {
  const m = brDate.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!m) return null;
  return `${m[3]}-${m[2]}-${m[1]}`;
}

function parseBrCurrency(raw: string): number | null {
  const normalized = raw.replace(/\./g, "").replace(",", ".");
  const n = Number(normalized);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

export function parseBoletoText(
  rawText: string,
  refDate: Date = new Date(),
): ParsedBoletoPdfResult {
  const trimmed = rawText.trim();
  if (trimmed.length < 20) {
    return {
      confianca: "manual_sem_texto",
      valor: null,
      dataVencimento: null,
      linhaDigitavel: null,
      codigoBarras: null,
      bancoNome: null,
      beneficiarioNome: null,
      beneficiarioCnpj: null,
      aviso:
        "PDF escaneado ou sem camada de texto selecionável. O arquivo foi preservado — informe o Valor e Vencimento manualmente.",
      textoExtraidoPreview: trimmed.slice(0, 300),
    };
  }

  let decodedLinha: LinhaDigitavelDecoded | null = null;
  const febrabanPattern =
    /\d{5}\.?\d{5}[\s.]+\d{5}\.?\d{6}[\s.]+\d{5}\.?\d{6}[\s.]+\d[\s.]+\d{14}/g;
  const explicitMatches = trimmed.match(febrabanPattern) ?? [];
  const lineCandidates = trimmed
    .split(/\r?\n/)
    .map((l) => l.replace(/\D/g, ""))
    .filter((d) => d.length === 47);

  for (const candidate of [...explicitMatches, ...lineCandidates]) {
    const dec = decodeLinhaDigitavel(candidate, refDate);
    if (dec) {
      decodedLinha = dec;
      break;
    }
  }

  const vencMatch = trimmed.match(
    /(?:vencimento|data\s+de\s+vencimento|venc\.?)[^\d\n]{0,18}(\d{2}\/\d{2}\/\d{4})/i,
  );
  const valorMatch = trimmed.match(
    /(?:valor\s+do\s+documento|valor\s+cobrado|valor\s+a\s+pagar|total\s+a\s+pagar)[^\d\n]{0,20}(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/i,
  );
  const cnpjMatch = trimmed.match(/\b(\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})\b/);
  const benefMatch = trimmed.match(
    /(?:benefici[áa]rio|cedente|favorecido)\s*[:\-]\s*([^\n\r]{3,90})/i,
  );

  const valorTexto = valorMatch ? parseBrCurrency(valorMatch[1]!) : null;
  const vencTexto = vencMatch ? parseBrDateToIso(vencMatch[1]!) : null;

  const valor = decodedLinha && decodedLinha.valor > 0 ? decodedLinha.valor : valorTexto;
  const dataVencimento = decodedLinha?.dataVencimento ?? vencTexto;

  const confianca: ParsedBoletoPdfResult["confianca"] = decodedLinha
    ? "alta"
    : valor !== null || dataVencimento !== null
      ? "media"
      : "manual_sem_texto";

  return {
    confianca,
    valor,
    dataVencimento,
    linhaDigitavel: decodedLinha?.linhaDigitavelFormatada ?? null,
    codigoBarras: decodedLinha?.codigoBarras44 ?? null,
    bancoNome: decodedLinha?.bancoNome ?? null,
    beneficiarioNome: benefMatch ? benefMatch[1]!.replace(/\s+CNPJ.*$/i, "").trim() : null,
    beneficiarioCnpj: cnpjMatch ? cnpjMatch[1]! : null,
    aviso:
      confianca === "alta"
        ? null
        : confianca === "media"
          ? "Extraído do texto do PDF sem linha digitável validada; confira os valores."
          : "Não foi possível identificar Valor/Vencimento automaticamente no PDF. Confira os campos manualmente.",
    textoExtraidoPreview: trimmed.replace(/\s+/g, " ").slice(0, 280),
  };
}

/**
 * Classifica vencimento comparando YYYY-MM-DD do título contra a data LOCAL do calendário de `refDate`
 * (evita mudança de dia antes da meia-noite local após 21h BRT).
 */
export function classifyVencimentoStatus(
  dataVencimentoIso: string | null | undefined,
  status: string,
  alertWindowDays = 3,
  refDate: Date = new Date(),
): { nivel: VencimentoAlertNivel; diasRestantes: number | null; label: string } {
  if (status === "pago") {
    return { nivel: "pago", diasRestantes: null, label: "Pago" };
  }
  if (status === "cancelado") {
    return { nivel: "cancelado", diasRestantes: null, label: "Cancelado" };
  }
  if (!dataVencimentoIso) {
    return { nivel: "em_dia", diasRestantes: null, label: "Em aberto" };
  }

  const y = refDate.getFullYear();
  const m = String(refDate.getMonth() + 1).padStart(2, "0");
  const d = String(refDate.getDate()).padStart(2, "0");
  const refIso = `${y}-${m}-${d}`;
  const dueMs = new Date(`${dataVencimentoIso.slice(0, 10)}T12:00:00Z`).getTime();
  const refMs = new Date(`${refIso}T12:00:00Z`).getTime();
  const dias = Math.round((dueMs - refMs) / 86_400_000);

  if (dias < 0) {
    return {
      nivel: "vencido",
      diasRestantes: dias,
      label: `Vencido há ${Math.abs(dias)} dia(s)`,
    };
  }
  if (dias === 0) {
    return { nivel: "vence_hoje", diasRestantes: 0, label: "Vence HOJE" };
  }
  if (dias <= alertWindowDays) {
    return {
      nivel: "proximo",
      diasRestantes: dias,
      label: `Vence em ${dias} dia(s)`,
    };
  }
  return { nivel: "em_dia", diasRestantes: dias, label: `Em ${dias} dia(s)` };
}
