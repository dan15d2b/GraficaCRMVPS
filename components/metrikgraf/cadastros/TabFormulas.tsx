"use client";

import React, { useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, FunctionSquare, Play, Plus } from "lucide-react";
import { useT } from "@/hooks/i18n/useT";
import {
  avaliarFormula,
  parseFormulaAst,
  VARIAVEIS_PADRAO_FORMULA,
} from "@/lib/metrikgraf/engine";
import { formatBRL } from "@/lib/metrikgraf/format";
import {
  FichaActions,
  FichaHeader,
  FieldGroupLabel,
  NumericField,
  SelectField,
  TextField,
} from "./CadastrosShared";
import type { FormulaRecord } from "./types";

const ESCOPO_LABELS: Record<FormulaRecord["escopo"], string> = {
  acabamento: "Acabamento",
  maquina: "Máquina",
  substrato: "Substrato",
  preco: "Formação de Preço",
};

const DEFAULT_SIM_VALUES: Record<string, number> = {
  LARGURA_M: 0.21,
  ALTURA_M: 0.297,
  AREA_M2: 0.0624,
  PERIMETRO_M: 1.014,
  QTD: 500,
  FOLHAS_BRUTAS: 263,
  FOLHAS_ESTOQUE: 66,
  CUSTO_HORA_RKW: 65,
  SETUP_H: 0.17,
  VELOCIDADE: 180,
  CUSTO_INSUMO: 1.8,
  CUSTO_PRODUCAO: 731.61,
  IMPOSTOS_PCT: 14.7,
  MARGEM_PCT: 35,
  TAXA_PGTO_PCT: 0,
};

export function TabFormulas({
  formulas,
  selectedId,
  saving,
  onSelect,
  onNew,
  onChange,
  onSave,
  onDuplicate,
  onDelete,
}: {
  formulas: FormulaRecord[];
  selectedId: string | null;
  saving: boolean;
  onSelect: (id: string) => void;
  onNew: () => void;
  onChange: (next: FormulaRecord) => void;
  onSave: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  const exprRef = useRef<HTMLTextAreaElement | null>(null);
  const [simValues, setSimValues] = useState<Record<string, number>>(DEFAULT_SIM_VALUES);

  const selected = formulas.find((f) => f.id === selectedId) ?? formulas[0] ?? null;

  const variaveisPermitidas = useMemo(() => {
    if (!selected) return [...VARIAVEIS_PADRAO_FORMULA];
    return Array.from(
      new Set([...VARIAVEIS_PADRAO_FORMULA, ...(selected.variaveis_aceitas_json ?? [])])
    );
  }, [selected]);

  const astCheck = useMemo(() => {
    if (!selected) return null;
    try {
      const { variaveisUsadas } = parseFormulaAst(selected.expressao, variaveisPermitidas);
      return { ok: true as const, variaveisUsadas };
    } catch (err) {
      return {
        ok: false as const,
        erro: err instanceof Error ? err.message : t("Erro de sintaxe AST."),
      };
    }
  }, [selected, variaveisPermitidas, t]);

  const simResult = useMemo(() => {
    if (!selected || !astCheck?.ok) return null;
    const ctx: Record<string, number> = {};
    for (const v of astCheck.variaveisUsadas) {
      ctx[v] = simValues[v] ?? 1;
    }
    return avaliarFormula(selected.expressao, ctx, variaveisPermitidas, 2);
  }, [selected, astCheck, simValues, variaveisPermitidas]);

  const insertVariable = (varName: string) => {
    if (!selected) return;
    const el = exprRef.current;
    if (!el) {
      onChange({ ...selected, expressao: `${selected.expressao} ${varName}`.trim() });
      return;
    }
    const start = el.selectionStart ?? selected.expressao.length;
    const end = el.selectionEnd ?? selected.expressao.length;
    const before = selected.expressao.slice(0, start);
    const after = selected.expressao.slice(end);
    const padLeft = before.length > 0 && !/[\s(+\-*/^,]$/.test(before) ? " " : "";
    const nextExpr = `${before}${padLeft}${varName}${after}`;
    onChange({ ...selected, expressao: nextExpr });
    requestAnimationFrame(() => {
      el.focus();
      const cursor = start + padLeft.length + varName.length;
      el.setSelectionRange(cursor, cursor);
    });
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
      <div
        className="rounded-2xl border p-4 shadow-xs"
        style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold" style={{ color: "var(--crm-text)" }}>
              {t("Fórmulas Configuráveis (AST Seguro)")}
            </h3>
            <p className="text-[11px]" style={{ color: "var(--crm-text-subtle)" }}>
              {t("Validação sintática em tempo real sem eval")} • {formulas.length} {t("fórmulas")}
            </p>
          </div>
          <button
            type="button"
            onClick={onNew}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-xs transition hover:opacity-90"
            style={{ backgroundColor: "var(--crm-accent)", color: "var(--crm-accent-fg)" }}
          >
            <Plus className="h-3.5 w-3.5" />
            {t("Nova Fórmula")}
          </button>
        </div>

        <div className="mt-4 space-y-2">
          {formulas.map((f) => {
            const active = selected?.id === f.id;
            let validAst = true;
            try {
              parseFormulaAst(
                f.expressao,
                Array.from(new Set([...VARIAVEIS_PADRAO_FORMULA, ...f.variaveis_aceitas_json]))
              );
            } catch {
              validAst = false;
            }

            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onSelect(f.id)}
                className="flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left text-xs transition"
                style={{
                  borderColor: active ? "var(--crm-accent)" : "var(--crm-border)",
                  backgroundColor: active ? "var(--crm-accent-soft)" : "var(--crm-surface)",
                }}
              >
                <FunctionSquare
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: validAst ? "var(--crm-accent)" : "var(--crm-coral)" }}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-bold" style={{ color: "var(--crm-text)" }}>
                      {f.nome}
                    </span>
                    <span
                      className="shrink-0 rounded-sm px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                      style={{
                        backgroundColor: "var(--crm-surface-muted)",
                        color: "var(--crm-accent)",
                      }}
                    >
                      v{f.versao}
                    </span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]" style={{ color: "var(--crm-text-subtle)" }}>
                    <span className="font-mono">{f.codigo}</span>
                    <span>•</span>
                    <span>{t(ESCOPO_LABELS[f.escopo])}</span>
                  </div>
                  <div
                    className="mt-1.5 truncate rounded-md border px-2 py-1 font-mono text-[10.5px]"
                    style={{
                      backgroundColor: "var(--crm-surface-muted)",
                      borderColor: "var(--crm-border)",
                      color: "var(--crm-text-muted)",
                    }}
                  >
                    {f.expressao}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div
        className="rounded-2xl border p-4 shadow-xs"
        style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
      >
        {selected ? (
          <div className="space-y-4">
            <FichaHeader
              title={t("Editor de Fórmula & Simulador AST")}
              categoryLabel={`${t(ESCOPO_LABELS[selected.escopo])} • v${selected.versao}`}
              isNew={selected.isNew}
              ativo={selected.ativo}
              onToggleAtivo={() => onChange({ ...selected, ativo: !selected.ativo })}
            />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <TextField
                label={t("Código Único (Slug)")}
                value={selected.codigo}
                onChange={(codigo) => onChange({ ...selected, codigo: codigo.toUpperCase() })}
                placeholder="FRM-ACAB-CUSTOM"
              />
              <SelectField
                label={t("Escopo da Fórmula")}
                value={selected.escopo}
                onChange={(escopo) =>
                  onChange({ ...selected, escopo: escopo as FormulaRecord["escopo"] })
                }
                options={[
                  { value: "acabamento", label: t("Acabamento") },
                  { value: "maquina", label: t("Máquina / Impressão") },
                  { value: "substrato", label: t("Substrato") },
                  { value: "preco", label: t("Formação de Preço") },
                ]}
              />
              <TextField
                label={t("Nome da Fórmula")}
                value={selected.nome}
                onChange={(nome) => onChange({ ...selected, nome })}
                colSpan={2}
              />
              <TextField
                label={t("Descrição / Aplicação")}
                value={selected.descricao ?? ""}
                onChange={(descricao) => onChange({ ...selected, descricao })}
                placeholder={t("Ex.: Usado para corte/vinco, laminação m², etc.")}
                colSpan={2}
              />
            </div>

            <FieldGroupLabel label={t("Expressão Matemática (Funções: ceil, floor, round, abs, sqrt, min, max)")} />
            <div className="space-y-2">
              <textarea
                ref={exprRef}
                rows={3}
                value={selected.expressao}
                onChange={(e) => onChange({ ...selected, expressao: e.target.value })}
                className="w-full rounded-xl border p-3 font-mono text-xs leading-relaxed outline-hidden transition focus:ring-1"
                style={{
                  backgroundColor: "var(--crm-surface-muted)",
                  borderColor: astCheck?.ok ? "var(--crm-border-strong)" : "var(--crm-coral)",
                  color: "var(--crm-text)",
                }}
              />

              {astCheck && (
                <div
                  className="flex items-start gap-2 rounded-lg border px-3 py-2 text-xs"
                  style={{
                    borderColor: astCheck.ok ? "var(--crm-accent)" : "var(--crm-coral)",
                    backgroundColor: astCheck.ok ? "var(--crm-accent-soft)" : "var(--crm-coral-soft)",
                    color: astCheck.ok ? "var(--crm-accent)" : "var(--crm-coral-fg)",
                  }}
                >
                  {astCheck.ok ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  )}
                  <div>
                    {astCheck.ok ? (
                      <>
                        <strong>{t("AST válido")}</strong> — {astCheck.variaveisUsadas.length}{" "}
                        {t("variável(is) utilizada(s):")}{" "}
                        <span className="font-mono">
                          {astCheck.variaveisUsadas.join(", ") || t("constante")}
                        </span>
                      </>
                    ) : (
                      <>
                        <strong>{t("Erro AST:")}</strong> {astCheck.erro}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            <FieldGroupLabel label={t("Clique em uma Variável para Inserir na Expressão")} />
            <div className="flex flex-wrap gap-1.5">
              {VARIAVEIS_PADRAO_FORMULA.map((v) => {
                const used = astCheck?.ok && astCheck.variaveisUsadas.includes(v);
                return (
                  <button
                    key={v}
                    type="button"
                    onClick={() => insertVariable(v)}
                    className="rounded-md border px-2 py-1 font-mono text-[10.5px] font-semibold transition hover:opacity-85"
                    style={{
                      borderColor: used ? "var(--crm-accent)" : "var(--crm-border-strong)",
                      backgroundColor: used ? "var(--crm-accent-soft)" : "var(--crm-surface-muted)",
                      color: used ? "var(--crm-accent)" : "var(--crm-text-muted)",
                    }}
                  >
                    + {v}
                  </button>
                );
              })}
            </div>

            <FieldGroupLabel label={t("Simulador ao Vivo (Teste Antes de Salvar)")} />
            <div
              className="space-y-3 rounded-xl border p-3.5"
              style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
            >
              {astCheck?.ok && astCheck.variaveisUsadas.length > 0 ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {astCheck.variaveisUsadas.map((varName) => (
                    <NumericField
                      key={varName}
                      label={varName}
                      value={simValues[varName] ?? 1}
                      step={0.1}
                      onValueChange={(val) =>
                        setSimValues((prev) => ({ ...prev, [varName]: val }))
                      }
                    />
                  ))}
                </div>
              ) : (
                <p className="text-xs" style={{ color: "var(--crm-text-muted)" }}>
                  {astCheck?.ok
                    ? t("Expressão constante (sem variáveis).")
                    : t("Corrija a sintaxe da expressão acima para simular.")}
                </p>
              )}

              {simResult && (
                <div
                  className="flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5"
                  style={{
                    borderColor: simResult.ok ? "var(--crm-accent)" : "var(--crm-coral)",
                    backgroundColor: "var(--crm-surface)",
                  }}
                >
                  <div className="flex items-center gap-2 text-xs font-semibold">
                    <Play
                      className="h-3.5 w-3.5"
                      style={{ color: simResult.ok ? "var(--crm-accent)" : "var(--crm-coral)" }}
                    />
                    <span>{simResult.ok ? t("Resultado Calculado (AST):") : t("Erro na Execução:")}</span>
                  </div>
                  {simResult.ok ? (
                    <span
                      className="font-mono text-base font-bold tabular-nums"
                      style={{ color: "var(--crm-accent)" }}
                    >
                      {formatBRL(simResult.valor)}
                    </span>
                  ) : (
                    <span className="text-xs font-semibold" style={{ color: "var(--crm-coral-fg)" }}>
                      {simResult.erro}
                    </span>
                  )}
                </div>
              )}
            </div>

            <FichaActions
              isNew={selected.isNew}
              saving={saving}
              onSave={onSave}
              onDuplicate={onDuplicate}
              onDelete={onDelete}
            />
          </div>
        ) : (
          <div className="py-16 text-center text-xs" style={{ color: "var(--crm-text-muted)" }}>
            {t("Selecione uma fórmula ou clique em Nova Fórmula.")}
          </div>
        )}
      </div>
    </div>
  );
}
