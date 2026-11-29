import { describe, expect, it } from "vitest";
import {
  MG_PRESETS_ACABAMENTOS,
  MG_PRESETS_MAQUINAS,
  MG_PRESETS_SUBSTRATOS,
} from "@/lib/metrikgraf/presets/catalogData";
import {
  calcularDepreciacaoHora,
  getMachineFamilyMeta,
  getSubstrateFamilyMeta,
  MACHINE_FAMILIES,
  mapPresetToFinishPayload,
  mapPresetToMachinePayload,
  mapPresetToSubstratePayload,
  SUBSTRATE_FAMILIES,
} from "@/lib/metrikgraf/catalog/categories";
import {
  FinishSchema,
  FormulaSchema,
  MachineSchema,
  SubstrateSchema,
} from "@/lib/metrikgraf/validators/cadastros";
import { avaliarFormula } from "@/lib/metrikgraf/engine";
import {
  createBlankFormula,
  createFinishDefaults,
  createMachineDefaultsForFamily,
  createSubstrateDefaultsForFamily,
  FORMULA_DEFAULT_SEED,
} from "@/lib/metrikgraf/cadastros/defaults";

describe("Catálogo Mestre & Validadores Técnicos (Passo 2)", () => {
  it("mapeia todas as 58 máquinas do catálogo para as 9 famílias e valida no MachineSchema", () => {
    const maquinas = MG_PRESETS_MAQUINAS as unknown as Array<Record<string, unknown>>;
    expect(maquinas).toHaveLength(58);

    const familiasCobertas = new Set<string>();
    for (const raw of maquinas) {
      const payload = mapPresetToMachinePayload(raw);
      const parsed = MachineSchema.safeParse(payload);
      expect(parsed.success, `Falha no preset ${String(raw.codigo)}`).toBe(true);
      familiasCobertas.add(getMachineFamilyMeta(payload.categoria).id);
    }

    expect(MACHINE_FAMILIES).toHaveLength(9);
    expect(familiasCobertas.size).toBe(9);

    const uvFlatbed = maquinas.find((m) => String(m.categoria) === "flatbed_uv");
    expect(uvFlatbed).toBeDefined();
    if (uvFlatbed) {
      const mapped = mapPresetToMachinePayload(uvFlatbed);
      expect(mapped.parametros_especificos_json.tipo_tinta).toBe("UV LED");
    }
  });

  it("mapeia todos os 99 substratos para as 6 famílias (inclui bobina, chapa ACM e papéis) e valida no SubstrateSchema", () => {
    const substratos = MG_PRESETS_SUBSTRATOS as unknown as Array<Record<string, unknown>>;
    expect(substratos).toHaveLength(99);

    const familiasCobertas = new Set<string>();
    for (const raw of substratos) {
      const payload = mapPresetToSubstratePayload(raw);
      const parsed = SubstrateSchema.safeParse(payload);
      expect(parsed.success, `Falha no preset ${String(raw.codigo)}`).toBe(true);
      familiasCobertas.add(getSubstrateFamilyMeta(payload.categoria).id);
    }

    expect(SUBSTRATE_FAMILIES).toHaveLength(6);
    expect(familiasCobertas.size).toBe(6);
  });

  it("mapeia todos os 72 acabamentos e valida no FinishSchema", () => {
    const acabamentos = MG_PRESETS_ACABAMENTOS as unknown as Array<Record<string, unknown>>;
    expect(acabamentos).toHaveLength(72);

    for (const raw of acabamentos) {
      const payload = mapPresetToFinishPayload(raw);
      const parsed = FinishSchema.safeParse(payload);
      expect(parsed.success, `Falha no acabamento ${String(raw.codigo)}`).toBe(true);
    }
  });

  it("valida cálculo de depreciação por hora e valida/rejeita expressões no FormulaSchema AST", () => {
    expect(calcularDepreciacaoHora(180000, 19200, 60, 160)).toBe(16.75);

    const valid = FormulaSchema.safeParse({
      codigo: "FRM-TESTE-01",
      nome: "Laminação m²",
      escopo: "acabamento",
      expressao: "(SETUP_H * CUSTO_HORA_RKW) + (AREA_M2 * QTD * CUSTO_INSUMO)",
    });
    expect(valid.success).toBe(true);

    const invalidVar = FormulaSchema.safeParse({
      codigo: "FRM-ERR",
      nome: "Variável desconhecida",
      escopo: "acabamento",
      expressao: "AREA_M2 * WINDOW_ALERT",
    });
    expect(invalidVar.success).toBe(false);

    const syntaxErr = FormulaSchema.safeParse({
      codigo: "FRM-ERR-2",
      nome: "Sintaxe quebrada",
      escopo: "acabamento",
      expressao: "AREA_M2 * (QTD +",
    });
    expect(syntaxErr.success).toBe(false);
  });

  it("valida todos os templates padrão das 9 famílias de máquinas, 6 de substratos, acabamentos e 4 fórmulas AST", () => {
    for (const fam of MACHINE_FAMILIES) {
      const m = createMachineDefaultsForFamily(fam.id);
      const res = MachineSchema.safeParse(m);
      expect(res.success, `Template inválido para máquina ${fam.id}`).toBe(true);
    }

    for (const fam of SUBSTRATE_FAMILIES) {
      const s = createSubstrateDefaultsForFamily(fam.id);
      const res = SubstrateSchema.safeParse(s);
      expect(res.success, `Template inválido para substrato ${fam.id}`).toBe(true);
    }

    expect(FinishSchema.safeParse(createFinishDefaults("ilhos")).success).toBe(true);
    expect(FormulaSchema.safeParse(createBlankFormula()).success).toBe(true);

    for (const f of FORMULA_DEFAULT_SEED) {
      expect(FormulaSchema.safeParse(f).success, `Fórmula padrão inválida: ${f.codigo}`).toBe(true);
    }

    const precoDoc02 = avaliarFormula(FORMULA_DEFAULT_SEED[3]!.expressao, {
      CUSTO_PRODUCAO: 731.61,
      IMPOSTOS_PCT: 14.7,
      MARGEM_PCT: 35,
      TAXA_PGTO_PCT: 0,
    });
    expect(precoDoc02.ok).toBe(true);
    if (precoDoc02.ok) {
      expect(precoDoc02.valor).toBe(1454.49);
    }
  });
});
