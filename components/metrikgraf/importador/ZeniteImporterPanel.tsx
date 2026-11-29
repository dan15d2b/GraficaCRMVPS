"use client";

import React, { useMemo, useState } from "react";
import { Check, FileSpreadsheet, Sparkles, Upload } from "lucide-react";
import { toast } from "sonner";
import {
  buildLocalMachinesFromCatalog,
  buildLocalSubstratesFromCatalog,
} from "@/components/metrikgraf/cadastros/types";
import { NumericInput } from "@/components/metrikgraf/ui/NumericInput";
import { useT } from "@/hooks/i18n/useT";
import { formatBRL } from "@/lib/metrikgraf/format";
import {
  buildSubstratePayloadFromImport,
  decodeLegacyCsvBuffer,
  parseZeniteImpressorasCsv,
  parseZeniteSubstratosCsv,
  type ImportedMachineCandidate,
  type ImportedSubstrateCandidate,
  type ZeniteImportDestino,
} from "@/lib/metrikgraf/importador/zeniteParser";
import {
  MG_PRESETS_MAQUINAS,
  MG_PRESETS_SUBSTRATOS,
} from "@/lib/metrikgraf/presets/catalogData";

const FILTROS_DESTINO: ReadonlyArray<"todos" | ZeniteImportDestino> = [
  "todos",
  "substrato_folha",
  "substrato_chapa",
  "substrato_bobina",
  "insumo_estoque",
  "acabamento_extra",
];

const DESTINO_LABELS: Record<ZeniteImportDestino, string> = {
  substrato_folha: "Substrato (Folha)",
  substrato_chapa: "Substrato (Chapa Rígida)",
  substrato_bobina: "Substrato (Bobina / Rolo)",
  insumo_estoque: "Insumo Estoque",
  acabamento_extra: "Acabamento / Custo Extra",
};

export function ZeniteImporterPanel({
  onImported,
}: {
  onImported?: (summary: {
    machines: number;
    substrates: number;
    insumos: number;
    finishes: number;
  }) => void;
}) {
  const t = useT();
  const catalogPresets = useMemo(
    () => ({
      machines: buildLocalMachinesFromCatalog(
        MG_PRESETS_MAQUINAS as unknown as Array<Record<string, unknown>>
      ),
      substrates: buildLocalSubstratesFromCatalog(
        MG_PRESETS_SUBSTRATOS as unknown as Array<Record<string, unknown>>
      ),
    }),
    []
  );

  const [machines, setMachines] = useState<ImportedMachineCandidate[]>([]);
  const [substrates, setSubstrates] = useState<ImportedSubstrateCandidate[]>([]);
  const [filterDestino, setFilterDestino] = useState<"todos" | ZeniteImportDestino>("todos");
  const [submitting, setSubmitting] = useState(false);

  const handleFileChange = async (
    kind: "auto" | "maquinas" | "substratos",
    files: FileList | null
  ) => {
    if (!files || files.length === 0) return;
    let totalMaq = 0;
    let totalSub = 0;

    for (const file of Array.from(files)) {
      const buf = await file.arrayBuffer();
      const text = decodeLegacyCsvBuffer(buf);
      const isMachineFile =
        kind === "maquinas" ||
        (kind === "auto" &&
          (text.includes("Med.mín") ||
            text.includes("Tipo máq") ||
            text.includes("Med.mancha")));

      if (isMachineFile) {
        const parsed = parseZeniteImpressorasCsv(text, catalogPresets.machines);
        setMachines((prev) => [...prev, ...parsed]);
        totalMaq += parsed.length;
      } else {
        const parsed = parseZeniteSubstratosCsv(text, catalogPresets.substrates);
        setSubstrates((prev) => [...prev, ...parsed]);
        totalSub += parsed.length;
      }
    }

    toast.success(
      `${t("Arquivo lido com codificação Windows-1252/UTF-8:")} ${totalMaq} ${t("máquina(s) e")} ${totalSub} ${t("item(ns) classificados para conferência.")}`
    );
  };

  const applyCatalogPricesToMissing = () => {
    setSubstrates((prev) =>
      prev.map((item) => {
        if (item.custoUnitario && item.custoUnitario > 0) return item;
        const fallbackCost =
          item.custoUnitarioSugerido ??
          (item.destinoClassificado === "substrato_chapa"
            ? 290
            : item.destinoClassificado === "substrato_bobina"
              ? 18.5
              : item.destinoClassificado === "substrato_folha"
                ? 2.4
                : 15);
        return { ...item, custoUnitario: fallbackCost };
      })
    );
    toast.success(t("Custos de referência aplicados nos itens sem valor."));
  };

  const visibleSubstrates = useMemo(() => {
    if (filterDestino === "todos") return substrates;
    return substrates.filter((s) => s.destinoClassificado === filterDestino);
  }, [substrates, filterDestino]);

  const handleCommitImport = async () => {
    const selectedMaq = machines.filter((m) => m.selecionado);
    const selectedSub = substrates.filter((s) => s.selecionado);

    if (selectedMaq.length === 0 && selectedSub.length === 0) {
      toast.error(t("Importe um CSV e selecione ao menos 1 item antes de gravar."));
      return;
    }

    const batchSubstrates = [];
    const batchInsumos = [];
    const batchFinishes = [];

    for (const item of selectedSub) {
      if (
        item.destinoClassificado === "substrato_folha" ||
        item.destinoClassificado === "substrato_chapa" ||
        item.destinoClassificado === "substrato_bobina"
      ) {
        batchSubstrates.push(buildSubstratePayloadFromImport(item));
      } else if (item.destinoClassificado === "insumo_estoque") {
        batchInsumos.push({
          codigo: item.codigo,
          nome: item.nome,
          categoria: "almoxarifado",
          unidade: item.unidadeOriginal || "un",
          estoque_atual: 0,
          estoque_minimo: 5,
          custo_unitario: item.custoUnitario ?? 0,
          fornecedor_padrao_id: null,
          origem_importacao: "zenite_csv" as const,
          ativo: true,
        });
      } else {
        batchFinishes.push({
          preset_origem_codigo: null,
          maquina_id: null,
          formula_id: null,
          nome: item.nome,
          categoria: "corte_acabamento",
          tipo_aplicacao: "comunicacao_visual",
          escala_tiragem: "ambas" as const,
          unidade_calculo: item.unidadeOriginal || "un",
          custo_insumo_unitario: item.custoUnitario ?? 0,
          tempo_setup_min: 10,
          velocidade_hora: 0,
          custo_hora_rkw: 0,
          quebra_variavel_pct: 0,
          parametros_json: { origem_importacao: "zenite_csv", codigo_legado: item.codigo },
          ativo: true,
        });
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/mg/cadastros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "importar_zenite",
          payload: {
            machines: selectedMaq.map((m) => m.machinePayload),
            substrates: batchSubstrates,
            insumos: batchInsumos,
            finishes: batchFinishes,
          },
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { machines: number; substrates: number; insumos: number; finishes: number };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        toast.error(json.error?.message ?? t("Erro ao gravar lote CSV Zênite no servidor."));
        return;
      }

      const d = json.data;
      toast.success(
        `${t("Importação concluída:")} ${d.machines} ${t("máquina(s)")}, ${d.substrates} ${t("substrato(s)")}, ${d.insumos} ${t("insumo(s)")} ${t("e")} ${d.finishes} ${t("acabamento(s)")}.`
      );
      onImported?.(d);
    } catch {
      toast.error(t("Falha de comunicação ao gravar importação Zênite."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div
        className="rounded-xl border border-dashed p-5 text-center"
        style={{
          borderColor: "var(--crm-border-strong)",
          backgroundColor: "var(--crm-surface-muted)",
        }}
      >
        <FileSpreadsheet className="mx-auto h-7 w-7" style={{ color: "var(--crm-accent)" }} />
        <p className="mt-2 text-xs font-bold">
          {t("Envie os arquivos CSV exportados do sistema anterior (ex.: Zênite — Impressoras.csv e Substratos.csv)")}
        </p>
        <p className="mt-1 text-[11px]" style={{ color: "var(--crm-text-muted)" }}>
          {t("Decodifica acentos brasileiros (Windows-1252), remove cabeçalhos misturados e separa automaticamente Papel/Chapa/Bobina de Ferragens e Custos Extras.")}
        </p>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          <label
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition hover:opacity-95"
            style={{ backgroundColor: "var(--crm-accent)", color: "var(--crm-accent-fg)" }}
          >
            <Upload className="h-3.5 w-3.5" />
            {t("Selecionar CSVs (Máquinas e/ou Substratos)")}
            <input
              type="file"
              accept=".csv,.txt"
              multiple
              className="hidden"
              onChange={(e) => void handleFileChange("auto", e.target.files)}
            />
          </label>
        </div>
      </div>

      {machines.length > 0 && (
        <div
          className="rounded-xl border p-4"
          style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider">
              {t("Máquinas Encontradas")} ({machines.length})
            </h4>
          </div>
          <div className="max-h-60 overflow-auto rounded-lg border" style={{ borderColor: "var(--crm-border)" }}>
            <table className="w-full text-left text-xs">
              <thead style={{ backgroundColor: "var(--crm-surface-muted)" }}>
                <tr className="text-[10.5px] uppercase" style={{ color: "var(--crm-text-subtle)" }}>
                  <th className="px-2.5 py-2">{t("Imp.")}</th>
                  <th className="px-2.5 py-2">{t("Nome CSV")}</th>
                  <th className="px-2.5 py-2">{t("Categoria / Alimentação")}</th>
                  <th className="px-2.5 py-2">{t("Formato Máx (mm)")}</th>
                  <th className="px-2.5 py-2 text-right">{t("Custo/Hora")}</th>
                </tr>
              </thead>
              <tbody>
                {machines.map((m, idx) => (
                  <tr key={m.id} className="border-t" style={{ borderColor: "var(--crm-border)" }}>
                    <td className="px-2.5 py-2">
                      <input
                        type="checkbox"
                        checked={m.selecionado}
                        onChange={(e) =>
                          setMachines((prev) =>
                            prev.map((row, rIdx) =>
                              rIdx === idx ? { ...row, selecionado: e.target.checked } : row
                            )
                          )
                        }
                      />
                    </td>
                    <td className="px-2.5 py-2">
                      <div className="font-semibold">{m.nome}</div>
                      {m.matchedPresetNome && (
                        <div className="text-[10px]" style={{ color: "var(--crm-accent)" }}>
                          {t("Preset casado:")} {m.matchedPresetNome}
                        </div>
                      )}
                    </td>
                    <td className="px-2.5 py-2 text-[11px]">
                      {m.categoria} • {m.tipoAlimentacao}
                    </td>
                    <td className="px-2.5 py-2 font-mono text-[11px]">
                      {m.formatoMaxWmm}×{m.formatoMaxHmm || t("Bobina")}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono font-bold">
                      {formatBRL(m.custoHora)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {substrates.length > 0 && (
        <div
          className="rounded-xl border p-4"
          style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider">
                {t("Substratos & Insumos Classificados")} ({substrates.length})
              </h4>
              <p className="text-[11px]" style={{ color: "var(--crm-text-muted)" }}>
                {t("Revise o destino automático e preencha ou aceite os custos sugeridos para os itens sem valor no CSV.")}
              </p>
            </div>
            <button
              type="button"
              onClick={applyCatalogPricesToMissing}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold"
              style={{
                borderColor: "var(--crm-accent)",
                color: "var(--crm-accent)",
                backgroundColor: "var(--crm-accent-soft)",
              }}
            >
              <Sparkles className="h-3.5 w-3.5" /> {t("Sugerir Preços de Referência nos Vazios")}
            </button>
          </div>

          <div className="mb-2 flex flex-wrap gap-1.5">
            {FILTROS_DESTINO.map(
              (f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilterDestino(f)}
                  className="rounded-md border px-2 py-1 text-[10.5px] font-semibold"
                  style={{
                    backgroundColor: filterDestino === f ? "var(--crm-accent)" : "var(--crm-surface-muted)",
                    color: filterDestino === f ? "var(--crm-accent-fg)" : "var(--crm-text-muted)",
                    borderColor: filterDestino === f ? "var(--crm-accent)" : "var(--crm-border)",
                  }}
                >
                  {f === "todos"
                    ? `${t("Todos")} (${substrates.length})`
                    : `${t(DESTINO_LABELS[f])} (${substrates.filter((s) => s.destinoClassificado === f).length})`}
                </button>
              )
            )}
          </div>

          <div className="max-h-80 overflow-auto rounded-lg border" style={{ borderColor: "var(--crm-border)" }}>
            <table className="w-full text-left text-xs">
              <thead style={{ backgroundColor: "var(--crm-surface-muted)" }}>
                <tr className="text-[10px] uppercase" style={{ color: "var(--crm-text-subtle)" }}>
                  <th className="px-2 py-2">{t("Imp.")}</th>
                  <th className="px-2 py-2">{t("Código / Material")}</th>
                  <th className="px-2 py-2">{t("Destino no MetrikGraf")}</th>
                  <th className="px-2 py-2">{t("Largura×Altura (mm)")}</th>
                  <th className="px-2 py-2 w-28">{t("Custo Unit. R$")}</th>
                </tr>
              </thead>
              <tbody>
                {visibleSubstrates.map((item) => (
                  <tr key={item.id} className="border-t" style={{ borderColor: "var(--crm-border)" }}>
                    <td className="px-2 py-1.5">
                      <input
                        type="checkbox"
                        checked={item.selecionado}
                        onChange={(e) =>
                          setSubstrates((prev) =>
                            prev.map((row) =>
                              row.id === item.id ? { ...row, selecionado: e.target.checked } : row
                            )
                          )
                        }
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="font-semibold">
                        <span className="mr-1.5 font-mono text-[10px]" style={{ color: "var(--crm-text-subtle)" }}>
                          {item.codigo}
                        </span>
                        {item.nome}
                      </div>
                      {item.semValorOriginal && (
                        <span className="text-[10px]" style={{ color: "var(--crm-amber-fg)" }}>
                          {t("CSV sem valor")}
                          {item.custoUnitarioSugerido ? ` • ${t("Ref. catálogo:")} ${formatBRL(item.custoUnitarioSugerido)}` : ""}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      <select
                        value={item.destinoClassificado}
                        onChange={(e) => {
                          const dest = e.target.value as ZeniteImportDestino;
                          setSubstrates((prev) =>
                            prev.map((row) =>
                              row.id === item.id
                                ? {
                                    ...row,
                                    destinoClassificado: dest,
                                    formatoTipo:
                                      dest === "substrato_chapa"
                                        ? "chapa"
                                        : dest === "substrato_bobina"
                                          ? "bobina"
                                          : "folha",
                                  }
                                : row
                            )
                          );
                        }}
                        className="h-7 rounded-md border px-1.5 text-[11px]"
                        style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border-strong)" }}
                      >
                        {(Object.keys(DESTINO_LABELS) as ZeniteImportDestino[]).map((k) => (
                          <option key={k} value={k}>
                            {t(DESTINO_LABELS[k])}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5 font-mono text-[11px]">
                      {item.destinoClassificado === "insumo_estoque" ||
                      item.destinoClassificado === "acabamento_extra"
                        ? item.unidadeOriginal
                        : `${item.larguraMm}×${item.alturaMm || t("Rolo")}`}
                    </td>
                    <td className="px-2 py-1.5">
                      <NumericInput
                        value={item.custoUnitario ?? 0}
                        min={0}
                        step={0.1}
                        onValueChange={(v) =>
                          setSubstrates((prev) =>
                            prev.map((row) =>
                              row.id === item.id ? { ...row, custoUnitario: v } : row
                            )
                          )
                        }
                        className="h-7 w-24 rounded-md border px-2 text-right font-mono text-[11px]"
                        style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border-strong)" }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(machines.length > 0 || substrates.length > 0) && (
        <div className="flex justify-end">
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleCommitImport()}
            className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold shadow-xs disabled:opacity-60"
            style={{ backgroundColor: "var(--crm-accent)", color: "var(--crm-accent-fg)" }}
          >
            <Check className="h-4 w-4" />
            {submitting ? t("Gravando no Banco...") : t("Gravar Itens Selecionados no Banco")}
          </button>
        </div>
      )}
    </div>
  );
}
