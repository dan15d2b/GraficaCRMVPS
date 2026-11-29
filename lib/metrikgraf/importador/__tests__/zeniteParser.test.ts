import { describe, expect, it } from "vitest";
import { MG_PRESETS_MAQUINAS, MG_PRESETS_SUBSTRATOS } from "@/lib/metrikgraf/presets/catalogData";
import {
  buildLocalMachinesFromCatalog,
  buildLocalSubstratesFromCatalog,
} from "@/lib/metrikgraf/cadastros/defaults";
import {
  decodeLegacyCsvBuffer,
  parseZeniteMachinesCsv,
  parseZeniteSubstratesCsv,
} from "../zeniteParser";

const presetMachines = buildLocalMachinesFromCatalog(
  MG_PRESETS_MAQUINAS as unknown as Array<Record<string, unknown>>
);
const presetSubstrates = buildLocalSubstratesFromCatalog(
  MG_PRESETS_SUBSTRATOS as unknown as Array<Record<string, unknown>>
);

describe("Importador Zênite (Windows-1252, ';' e Triagem Inteligente)", () => {
  it("decodifica buffer Windows-1252 preservando acentos brasileiros sem caracteres corrompidos", () => {
    const win1252Bytes = Buffer.from([
      0x44, 0x65, 0x73, 0x63, 0x72, 0x69, 0xe7, 0xe3, 0x6f, 0x20, 0x6d, 0xed,
      0x6e, 0x69, 0x6d, 0x61, 0x20, 0x41, 0x63, 0x72, 0xed, 0x6c, 0x69, 0x63,
      0x6f, 0x20, 0x30, 0x32, 0x6d, 0x6d,
    ]);
    const text = decodeLegacyCsvBuffer(win1252Bytes);
    expect(text).toBe("Descrição mínima Acrílico 02mm");
  });

  it("interpreta CSV real de Impressoras separando seções, custos e dimensões (incluindo bobina 1600/3200)", () => {
    const csvSample = [
      "Descrição interna            ;     Custo;Unid.;Med.mín.(mm);Med.máx.(mm);Med.mancha;Gr.mín.;Gr.máx.;Tempo mín.",
      "Tipo máq/cálculo: Copiadora      ",
      "Xerox Versant 180 Press HQ   ;     74,12;h    ;98x146      ;330x660     ;325x655   ;      0;      0;         0",
      "Tipo máq/cálculo: Digital        ",
      "Mimaki CJV 150-160 1080dpi   ;     34,19;h    ;            ;1600        ;          ;      0;      0;         0",
      "Sem Impressão                ;      0,00;h    ;            ;50000x50000 ;          ;      0;      0;         0",
      "Tipo máq/cálculo: Offset Plana   ",
      "Impressão de Terceiros       ;      0,00;h    ;50x50       ;480x660     ;480x660   ;      0;      0;         0",
    ].join("\n");

    const parsed = parseZeniteMachinesCsv(csvSample, presetMachines);
    expect(parsed).toHaveLength(4);

    const versant = parsed.find((m) => m.nome.includes("Xerox Versant"))!;
    expect(versant.custoHora).toBe(74.12);
    expect(versant.formatoMaxWmm).toBe(330);
    expect(versant.formatoMaxHmm).toBe(660);
    expect(versant.matchedPresetCodigo).toBe("MAQ-DIG-VERSANT180");

    const mimaki = parsed.find((m) => m.nome.includes("Mimaki CJV"))!;
    expect(mimaki.tipoAlimentacao).toBe("bobina_rolo");
    expect(mimaki.formatoMaxWmm).toBe(1600);
    expect(mimaki.custoHora).toBe(34.19);
  });

  it("faz triagem inteligente no CSV de Substratos sem valores (Folha vs Chapa em Unidade vs Insumo F8 vs Extra)", () => {
    const csvText = [
      "Código;Descrição interna;Descrição na carta;Tipo de substrato;Dt.últ.ajuste;Últ.ajuste por;Un.cálculo;Contador",
      "Tipo de substrato: Bobina digital",
      "LOFRBR;Lona Front Brilho 440G;Lona Front Brilho;Bobina digital;11/09/2026;DANIEL;mts;1",
      "VELCRO;Fita Velcro Multiuso 25M;Fita Velcro 25MM;Bobina digital;06/11/2026;DANIEL;mts;2",
      "Tipo de substrato: Folha",
      "ABR;Abraçadeira;Abraçadeira;Folha;28/05/2026;ZENITE;un;3",
      "ACRIG;Acrilico 3MM 150x250cm;;Folha;;;un;4",
      "CESERR;Custos Extras Serralheria;;Folha;14/08/2020;ZENITE;un;5",
      "COLORPLUS;Colorplus Cores;Colorplus Cores;Folha;26/05/2026;ZENITE;fl;6",
      "Tipo de substrato: Unidade",
      "PVCEX03MM;Chapa PVC Expandido 03MM;PVC Epandido 03MM;Unidade;27/05/2026;ZENITE;un;7",
      "SACOLA;Sacola Plastica;;Unidade;;;un;8",
    ].join("\n");

    const items = parseZeniteSubstratesCsv(csvText, presetSubstrates);
    expect(items.length).toBeGreaterThanOrEqual(8);

    const abr = items.find((i) => i.codigo === "ABR")!;
    expect(abr.destinoClassificado).toBe("insumo_estoque");

    const serralheria = items.find((i) => i.codigo === "CESERR")!;
    expect(serralheria.destinoClassificado).toBe("acabamento_extra");

    const acrilico = items.find((i) => i.codigo === "ACRIG")!;
    expect(acrilico.destinoClassificado).toBe("substrato_chapa");
    expect(acrilico.larguraMm).toBe(1500);
    expect(acrilico.alturaMm).toBe(2500);
    expect(acrilico.espessuraMm).toBe(3);

    const pvc3 = items.find((i) => i.codigo === "PVCEX03MM")!;
    expect(pvc3.destinoClassificado).toBe("substrato_chapa");
    expect(pvc3.espessuraMm).toBe(3);

    const lona = items.find((i) => i.codigo === "LOFRBR")!;
    expect(lona.destinoClassificado).toBe("substrato_bobina");
    expect(lona.gramaturaG).toBe(440);
  });
});
