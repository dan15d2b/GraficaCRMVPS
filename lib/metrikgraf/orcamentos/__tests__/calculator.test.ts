import { describe, expect, it } from "vitest";
import {
  MG_PRESETS_ACABAMENTOS,
  MG_PRESETS_MAQUINAS,
  MG_PRESETS_SUBSTRATOS,
} from "@/lib/metrikgraf/presets/catalogData";
import {
  buildLocalFinishesFromCatalog,
  buildLocalMachinesFromCatalog,
  buildLocalSubstratesFromCatalog,
} from "@/lib/metrikgraf/cadastros/defaults";
import { DEFAULT_CLIENTES_SEED, DEFAULT_PRODUTOS_SEED } from "@/lib/metrikgraf/comercial/defaults";
import {
  calcularOrcamentoCompleto,
  calcularSimulacaoMultiQtd,
} from "@/lib/metrikgraf/orcamentos/calculator";
import {
  buildDefaultOrcamentosSeed,
  createBlankOrcamento,
  DEFAULT_CONFIG_FINANCEIRA_COMPLETA,
} from "@/lib/metrikgraf/orcamentos/defaults";

const testCatalog = {
  machines: buildLocalMachinesFromCatalog(
    MG_PRESETS_MAQUINAS as unknown as Array<Record<string, unknown>>
  ),
  substrates: buildLocalSubstratesFromCatalog(
    MG_PRESETS_SUBSTRATOS as unknown as Array<Record<string, unknown>>
  ),
  finishes: buildLocalFinishesFromCatalog(
    MG_PRESETS_ACABAMENTOS as unknown as Array<Record<string, unknown>>
  ),
};

describe("Orcamentos Calculator Engine (Passo 5)", () => {
  it("calculates seeded quotes cleanly across paper, ACM+Metalon and banner", () => {
    const seeded = buildDefaultOrcamentosSeed({
      clientes: DEFAULT_CLIENTES_SEED,
      produtos: DEFAULT_PRODUTOS_SEED,
      catalog: testCatalog,
      configFinanceira: DEFAULT_CONFIG_FINANCEIRA_COMPLETA,
    });

    expect(seeded).toHaveLength(3);
    for (const q of seeded) {
      expect(q.custoTotalCalculado).toBeGreaterThan(0);
      expect(q.valorTotalCalculado).toBeGreaterThan(q.custoTotalCalculado);
      expect(q.codigoExibicao).toMatch(/^\d{6}\.\d{2}$/);
    }
    const fachada = calcularOrcamentoCompleto(
      seeded[1]!,
      testCatalog,
      DEFAULT_CONFIG_FINANCEIRA_COMPLETA
    );
    expect(fachada.itens[0]!.custoMetalonTotal).toBeGreaterThan(0);
  });

  it("supports manual price overrides on Substrate, Machine RKW and Finishes uniformly", () => {
    const base = createBlankOrcamento({
      nextNumeroSeq: 1010,
      cliente: DEFAULT_CLIENTES_SEED[0]!,
      produto: DEFAULT_PRODUTOS_SEED[0]!,
      catalog: testCatalog,
    });

    const autoRes = calcularOrcamentoCompleto(
      base,
      testCatalog,
      DEFAULT_CONFIG_FINANCEIRA_COMPLETA
    );

    const modified = structuredClone(base);
    modified.itens[0]!.planos[0]!.custoUnitarioSubstratoOverride = 5.0;
    modified.itens[0]!.planos[0]!.custoHoraRkwOverride = 220.0;
    modified.itens[0]!.acabamentos[0]!.custoManualOverride = 199.5;

    const ovRes = calcularOrcamentoCompleto(
      modified,
      testCatalog,
      DEFAULT_CONFIG_FINANCEIRA_COMPLETA
    );

    expect(ovRes.itens[0]!.acabamentos[0]!.custoAplicado).toBe(199.5);
    expect(ovRes.itens[0]!.acabamentos[0]!.hasManualOverride).toBe(true);
    expect(ovRes.custoTotal).not.toBe(autoRes.custoTotal);
    expect(ovRes.overridesDetectados.length).toBeGreaterThanOrEqual(3);
    expect(
      ovRes.overridesDetectados.some((o) => o.campo === "custo_unitario_substrato")
    ).toBe(true);
    expect(ovRes.overridesDetectados.some((o) => o.campo === "custo_hora_rkw")).toBe(true);
  });

  it("back-computes margin & semaphore on totalManualOverride and scales Multi-Qtd", () => {
    const base = createBlankOrcamento({
      nextNumeroSeq: 1015,
      cliente: DEFAULT_CLIENTES_SEED[0]!,
      produto: DEFAULT_PRODUTOS_SEED[0]!,
      catalog: testCatalog,
    });

    const normal = calcularOrcamentoCompleto(
      base,
      testCatalog,
      DEFAULT_CONFIG_FINANCEIRA_COMPLETA
    );

    const lowPrice = {
      ...base,
      totalManualOverride: Math.max(10, Math.round(normal.custoTotal * 0.9)),
    };
    const lowRes = calcularOrcamentoCompleto(
      lowPrice,
      testCatalog,
      DEFAULT_CONFIG_FINANCEIRA_COMPLETA
    );
    expect(lowRes.hasTotalManualOverride).toBe(true);
    expect(lowRes.margemRealSobreVendaPct).toBeLessThan(0);
    expect(lowRes.semaforoMargem).toBe("coral_abaixo_minimo");

    const tiers = calcularSimulacaoMultiQtd(
      base,
      0,
      [250, 500, 1000, 2500],
      testCatalog,
      DEFAULT_CONFIG_FINANCEIRA_COMPLETA
    );
    expect(tiers.length).toBeGreaterThanOrEqual(4);
    expect(tiers[0]!.valorUnitario).toBeGreaterThan(tiers[tiers.length - 1]!.valorUnitario);
  });

  it("tests multiple substrate formats automatically for the same material/gramatura and handles payment conditions", () => {
    const base = createBlankOrcamento({
      nextNumeroSeq: 1020,
      cliente: DEFAULT_CLIENTES_SEED[0]!,
      produto: DEFAULT_PRODUTOS_SEED[0]!,
      catalog: testCatalog,
    });

    const modified = {
      ...base,
      formaPagamento: "BoletoPJ" as const,
      condicaoPagamento: "faturado" as const,
      entradaPct: 0,
      prazoFaturamentoDias: 30,
      itens: [
        {
          ...base.itens[0]!,
          planos: [
            {
              ...base.itens[0]!.planos[0]!,
              substratoPerfilKey: "papel-couche",
              substratoEspecificacao: "150g",
              substratoFormatoModo: "auto_melhor" as const,
              substratoCodigo: null,
            },
          ],
        },
      ],
    };

    const res = calcularOrcamentoCompleto(
      modified,
      testCatalog,
      DEFAULT_CONFIG_FINANCEIRA_COMPLETA
    );

    expect(res.exigeEntrada).toBe(false);
    expect(res.valorEntrada).toBe(0);
    expect(res.valorSaldo).toBe(res.valorFinalComTaxas);
    expect(res.itens[0]!.planos[0]!.substratoOpcoesTestadas.length).toBeGreaterThanOrEqual(2);
    expect(
      res.itens[0]!.planos[0]!.substratoOpcoesTestadas.filter((o) => o.escolhido).length
    ).toBe(1);
  });

  it("applies base_clique equivalente_a4 vs folha_maquina on SRA3 and defaults Banner sangria to 50mm", () => {
    const seeded = buildDefaultOrcamentosSeed({
      clientes: DEFAULT_CLIENTES_SEED,
      produtos: DEFAULT_PRODUTOS_SEED,
      catalog: testCatalog,
      configFinanceira: DEFAULT_CONFIG_FINANCEIRA_COMPLETA,
    });
    const bannerOrc = seeded.find((o) => o.itens[0]?.tipoOrcamentoId?.endsWith("0505"))!;
    expect(bannerOrc).toBeDefined();
    expect(bannerOrc.itens[0]!.sangriaMm).toBe(50);

    const folderOrc = seeded[0]!;
    const digitalMachine = testCatalog.machines.find((m) =>
      String((m.custo_insumo_json as Record<string, unknown> | undefined)?.tipo) === "clique_digital"
    )!;
    expect(digitalMachine).toBeDefined();

    const catFolha = {
      ...testCatalog,
      machines: testCatalog.machines.map((m) =>
        m.id === digitalMachine.id
          ? { ...m, parametros_especificos_json: { ...m.parametros_especificos_json, base_clique: "folha_maquina" } }
          : m
      ),
    };
    const catA4 = {
      ...testCatalog,
      machines: testCatalog.machines.map((m) =>
        m.id === digitalMachine.id
          ? { ...m, parametros_especificos_json: { ...m.parametros_especificos_json, base_clique: "equivalente_a4" } }
          : m
      ),
    };

    const quoteSra3 = {
      ...folderOrc,
      itens: [
        {
          ...folderOrc.itens[0]!,
          quantidade: 100,
          planos: [
            {
              ...folderOrc.itens[0]!.planos[0]!,
              maquinaCodigo: digitalMachine.preset_origem_codigo || digitalMachine.id,
              substratoFormatoModo: "auto_melhor" as const,
            },
          ],
        },
      ],
    };

    const resFolha = calcularOrcamentoCompleto(quoteSra3, catFolha, DEFAULT_CONFIG_FINANCEIRA_COMPLETA);
    const resA4 = calcularOrcamentoCompleto(quoteSra3, catA4, DEFAULT_CONFIG_FINANCEIRA_COMPLETA);

    expect(resA4.itens[0]!.custoImpressaoTotal).toBeGreaterThan(
      resFolha.itens[0]!.custoImpressaoTotal
    );
    expect(resA4.itens[0]!.planos[0]!.insumoDetalhe).toContain("Eq. A4");
  });
});
