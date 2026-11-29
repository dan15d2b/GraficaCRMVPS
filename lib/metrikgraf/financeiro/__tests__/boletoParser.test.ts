import { describe, expect, it } from "vitest";
import {
  classifyVencimentoStatus,
  decodeLinhaDigitavel,
  parseBoletoText,
} from "../boletoParser";

function calcMod10(digits: string): number {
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

function buildValidLinhaDigitavel(params: {
  bankCode: string;
  fatorVencimento: number;
  valorCents: number;
}): string {
  const campo1Base = `${params.bankCode}912345`;
  const campo1 = `${campo1Base}${calcMod10(campo1Base)}`;
  const campo2Base = "0000123456";
  const campo2 = `${campo2Base}${calcMod10(campo2Base)}`;
  const campo3Base = "0000000001";
  const campo3 = `${campo3Base}${calcMod10(campo3Base)}`;
  const dv = "1";
  const fator = String(params.fatorVencimento).padStart(4, "0");
  const valor = String(params.valorCents).padStart(10, "0");
  return `${campo1}${campo2}${campo3}${dv}${fator}${valor}`;
}

describe("Leitor de Boleto Bancário PDF & FEBRABAN (Task 7)", () => {
  it("decodifica Linha Digitável válida pós-22/02/2025 extraindo banco, vencimento exato e valor em R$", () => {
    // 2025-02-22 = fator 1000; 2026-12-08 = +654 dias = fator 1654
    const ld = buildValidLinhaDigitavel({
      bankCode: "077",
      fatorVencimento: 1654,
      valorCents: 148950,
    });

    const decoded = decodeLinhaDigitavel(ld, new Date("2026-11-28T12:00:00Z"));
    expect(decoded).not.toBeNull();
    expect(decoded!.bancoCodigo).toBe("077");
    expect(decoded!.bancoNome).toContain("Inter");
    expect(decoded!.valor).toBe(1489.5);
    expect(decoded!.dataVencimento).toBe("2026-12-08");
  });

  it("interpreta texto completo de PDF de boleto com beneficiário, CNPJ e fallback textual", () => {
    const ld = buildValidLinhaDigitavel({
      bankCode: "341",
      fatorVencimento: 1650,
      valorCents: 82500,
    });

    const fakePdfText = `
      ITAÚ UNIBANCO S.A.   341-7
      ${ld.slice(0, 5)}.${ld.slice(5, 10)} ${ld.slice(10, 15)}.${ld.slice(15, 21)} ${ld.slice(21, 26)}.${ld.slice(26, 32)} ${ld[32]} ${ld.slice(33)}
      Beneficiário: Suzano Papel e Celulose Distribuidora Ltda
      CNPJ: 16.404.287/0001-55
      Vencimento: 04/12/2026
      Valor do Documento: R$ 825,00
    `;

    const parsed = parseBoletoText(fakePdfText, new Date("2026-11-28T12:00:00Z"));
    expect(parsed.confianca).toBe("alta");
    expect(parsed.valor).toBe(825.0);
    expect(parsed.dataVencimento).toBe("2026-12-04");
    expect(parsed.beneficiarioCnpj).toBe("16.404.287/0001-55");
    expect(parsed.beneficiarioNome).toContain("Suzano");
  });

  it("sinaliza PDF escaneado sem camada de texto sem inventar valor ou data", () => {
    const parsed = parseBoletoText("   \n  ");
    expect(parsed.confianca).toBe("manual_sem_texto");
    expect(parsed.valor).toBeNull();
    expect(parsed.linhaDigitavel).toBeNull();
  });

  it("classifica alertas de vencimento corretamente usando data local do calendário sem drift UTC após 21h", () => {
    const refLocal = new Date(2026, 10, 28, 23, 30, 0); // 28/11/2026 23:30 horário local
    expect(classifyVencimentoStatus("2026-11-25", "pendente", 3, refLocal).nivel).toBe("vencido");
    expect(classifyVencimentoStatus("2026-11-28", "pendente", 3, refLocal).nivel).toBe("vence_hoje");
    expect(classifyVencimentoStatus("2026-11-30", "pendente", 3, refLocal).nivel).toBe("proximo");
    expect(classifyVencimentoStatus("2026-12-10", "pendente", 3, refLocal).nivel).toBe("em_dia");
    expect(classifyVencimentoStatus("2026-11-20", "pago", 3, refLocal).nivel).toBe("pago");
  });
});
