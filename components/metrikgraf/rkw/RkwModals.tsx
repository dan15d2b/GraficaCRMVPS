"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Calculator,
  Check,
  History,
  Info,
  Power,
  RotateCcw,
  Save,
  Trash2,
  X,
} from "lucide-react";
import {
  CheckboxField,
  CurrencyField,
  FieldGroupLabel,
  NumericField,
  PercentField,
  SelectField,
  TextField,
} from "@/components/metrikgraf/cadastros/CadastrosShared";
import { useTagDeIdioma } from "@/hooks/i18n/useLocaleDeData";
import { useT } from "@/hooks/i18n/useT";
import {
  calcularDepreciacaoHora,
  calcularHorasEfetivas,
  type CriterioRateioRkw,
  type ResultadoMapaRkw,
} from "@/lib/metrikgraf/engine";
import { formatBRL, formatNumberBR } from "@/lib/metrikgraf/format";
import type {
  RkwCentroRecord,
  RkwDespesaRecord,
  RkwMaquinaRecord,
  RkwVersaoRecord,
} from "@/lib/metrikgraf/rkw/defaults";
import { CRITERIOS_RATEIO_RKW, NATUREZAS_DESPESA_RKW } from "@/lib/metrikgraf/validators/rkw";

function ModalShell({
  title,
  subtitle,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const t = useT();
  return (
    <div
      className="crm-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className={`crm-modal-panel max-h-[90vh] w-full overflow-y-auto rounded-2xl border p-6 shadow-2xl ${
          wide ? "max-w-3xl" : "max-w-xl"
        }`}
        style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border-strong)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-3 border-b pb-3.5" style={{ borderColor: "var(--crm-border)" }}>
          <div>
            <h3 className="text-sm font-bold" style={{ color: "var(--crm-text)" }}>
              {title}
            </h3>
            {subtitle && (
              <p className="mt-0.5 text-[11px]" style={{ color: "var(--crm-text-subtle)" }}>
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border p-1.5 transition hover:opacity-80"
            style={{ borderColor: "var(--crm-border)", color: "var(--crm-text-muted)" }}
            title={t("Fechar")}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/* ─── MODAL 1: CENTRO DE CUSTO RKW ─── */
export function CentroCustoModal({
  initial,
  isNew,
  saving,
  onClose,
  onSave,
  onDelete,
}: {
  initial: RkwCentroRecord;
  isNew: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: (draft: RkwCentroRecord) => void;
  onDelete?: (id: string) => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState<RkwCentroRecord>(initial);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const horasEfetivas =
    draft.tipo_centro === "produtivo"
      ? calcularHorasEfetivas(draft.horas_disponiveis_mes, draft.eficiencia_operacional_pct)
      : 0;

  return (
    <ModalShell
      title={isNew ? t("Novo Centro de Custo RKW") : `${t("Editar Centro:")} ${draft.codigo}`}
      subtitle={t("Defina capacidade mensal, eficiência operacional (%) e parâmetros de rateio indireto.")}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
          <TextField
            label={t("Código")}
            value={draft.codigo}
            onChange={(val) => setDraft({ ...draft, codigo: val.toUpperCase() })}
            placeholder="Ex.: CC-DIG"
          />
          <div className="sm:col-span-2">
            <TextField
              label={t("Nome do Setor / Centro")}
              value={draft.nome}
              onChange={(nome) => setDraft({ ...draft, nome })}
              placeholder={t("Ex.: Impressão Digital")}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <SelectField
            label={t("Tipo de Centro")}
            value={draft.tipo_centro}
            onChange={(val) =>
              setDraft({
                ...draft,
                tipo_centro: val === "auxiliar_rateio" ? "auxiliar_rateio" : "produtivo",
              })
            }
            options={[
              { value: "produtivo", label: t("Produtivo (absorve custos e gera Custo/h)") },
              { value: "auxiliar_rateio", label: t("Auxiliar / Rateio (Admin, Comercial)") },
            ]}
          />
          <div className="flex items-end">
            <div
              className="flex h-10 w-full items-center justify-between rounded-lg border px-3 text-xs"
              style={{
                backgroundColor: "var(--crm-accent-soft)",
                borderColor: "var(--crm-accent)",
                color: "var(--crm-accent)",
              }}
            >
              <span className="font-semibold">{t("Horas Efetivas/Mês:")}</span>
              <strong className="font-mono tabular-nums">{formatNumberBR(horasEfetivas, 0, 2)} h</strong>
            </div>
          </div>
        </div>

        {draft.tipo_centro === "produtivo" && (
          <>
            <FieldGroupLabel label={t("Capacidade Produtiva Mensal")} badge={t("Horas × Eficiência%")} />
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <NumericField
                label={t("Horas Disponíveis / Mês")}
                value={draft.horas_disponiveis_mes}
                min={0}
                max={744}
                step={5}
                onValueChange={(v) => setDraft({ ...draft, horas_disponiveis_mes: v })}
              />
              <PercentField
                label={t("Eficiência Operacional")}
                value={draft.eficiencia_operacional_pct}
                step={1}
                onValueChange={(v) => setDraft({ ...draft, eficiencia_operacional_pct: v })}
              />
            </div>
          </>
        )}

        <FieldGroupLabel label={t("Parâmetros para Critérios de Rateio")} />
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <PercentField
            label={t("Peso Rateio Indireto")}
            value={draft.peso_rateio_indireto}
            step={1}
            onValueChange={(v) => setDraft({ ...draft, peso_rateio_indireto: v })}
          />
          <NumericField
            label={t("Área Física (m²)")}
            value={draft.area_m2}
            min={0}
            step={1}
            onValueChange={(v) => setDraft({ ...draft, area_m2: v })}
          />
          <NumericField
            label={t("Consumo (kWh)")}
            value={draft.consumo_kwh_instalado}
            min={0}
            step={1}
            onValueChange={(v) => setDraft({ ...draft, consumo_kwh_instalado: v })}
          />
          <NumericField
            label={t("Nº Funcionários")}
            value={draft.numero_funcionarios}
            integer
            min={0}
            onValueChange={(v) => setDraft({ ...draft, numero_funcionarios: v })}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4" style={{ borderColor: "var(--crm-border)" }}>
          <div>
            {!isNew && onDelete && (
              confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onDelete(draft.id)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
                    style={{ backgroundColor: "var(--crm-coral)" }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t("Confirmar Inativação")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg border px-2 py-1.5 text-xs"
                    style={{ borderColor: "var(--crm-border)", color: "var(--crm-text-muted)" }}
                  >
                    {t("Cancelar")}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium"
                  style={{ borderColor: "var(--crm-border)", color: "var(--crm-coral-fg)" }}
                >
                  <Power className="h-3.5 w-3.5" />
                  {t("Inativar Centro")}
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border px-3.5 py-2 text-xs font-medium"
              style={{ borderColor: "var(--crm-border-strong)", color: "var(--crm-text-muted)" }}
            >
              {t("Cancelar")}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => onSave(draft)}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold shadow-xs disabled:opacity-60"
              style={{ backgroundColor: "var(--crm-accent)", color: "var(--crm-accent-fg)" }}
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? t("Salvando...") : isNew ? t("Criar Centro") : t("Salvar Centro")}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

/* ─── MODAL 2: DESPESA MENSAL RKW ─── */
export function DespesaModal({
  initial,
  isNew,
  centros,
  saving,
  onClose,
  onSave,
  onDelete,
}: {
  initial: RkwDespesaRecord;
  isNew: boolean;
  centros: RkwCentroRecord[];
  saving: boolean;
  onClose: () => void;
  onSave: (draft: RkwDespesaRecord) => void;
  onDelete?: (id: string) => void;
}) {
  const t = useT();
  const isCustomNature = !NATUREZAS_DESPESA_RKW.includes(
    initial.categoria as (typeof NATUREZAS_DESPESA_RKW)[number]
  );
  const [draft, setDraft] = useState<RkwDespesaRecord>(initial);
  const [customCategory, setCustomCategory] = useState(isCustomNature ? initial.categoria : "");
  const [useCustomCategory, setUseCustomCategory] = useState(isCustomNature);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selectedCentro = centros.find((c) => c.id === draft.centro_custo_id);
  const criterioMeta = CRITERIOS_RATEIO_RKW.find((c) => c.id === draft.criterio_rateio);

  const handleConfirm = () => {
    const finalCategoria = useCustomCategory
      ? customCategory.trim() || "Outros Custos Personalizados"
      : draft.categoria;
    onSave({ ...draft, categoria: finalCategoria });
  };

  return (
    <ModalShell
      title={isNew ? t("Lançar Despesa Mensal RKW") : t("Editar Despesa Mensal RKW")}
      subtitle={t("As 12 naturezas do método RKW + alocação direta ou rateio entre centros produtivos.")}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <SelectField
            label={t("Natureza do Custo")}
            value={useCustomCategory ? "__custom__" : draft.categoria}
            onChange={(val) => {
              if (val === "__custom__") {
                setUseCustomCategory(true);
              } else {
                setUseCustomCategory(false);
                setDraft({ ...draft, categoria: val });
              }
            }}
            options={[
              ...NATUREZAS_DESPESA_RKW.map((_, idx) => ({
                value: NATUREZAS_DESPESA_RKW[idx]!,
                label: t(NATUREZAS_DESPESA_RKW[idx]!),
              })),
              { value: "__custom__", label: t("Personalizada (digitar abaixo)...") },
            ]}
          />
          <CurrencyField
            label={t("Valor Mensal")}
            value={draft.valor_mensal}
            step={50}
            onValueChange={(v) => setDraft({ ...draft, valor_mensal: v })}
          />
        </div>

        {useCustomCategory && (
          <TextField
            label={t("Nome da Natureza Personalizada")}
            value={customCategory}
            onChange={setCustomCategory}
            placeholder={t("Ex.: Terceirização de Limpeza / Seguro")}
          />
        )}

        <TextField
          label={t("Descrição Operacional")}
          value={draft.descricao}
          onChange={(descricao) => setDraft({ ...draft, descricao })}
          placeholder={t("Ex.: Equipe produção + arte-final")}
        />

        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <SelectField
            label={t("Centro de Custo Alvo")}
            value={draft.centro_custo_id ?? ""}
            onChange={(val) => {
              const ccId = val || null;
              const target = centros.find((c) => c.id === ccId);
              const nextRatear = !target || target.tipo_centro === "auxiliar_rateio";
              const nextCriterio: CriterioRateioRkw =
                target?.tipo_centro === "produtivo"
                  ? "direto_cc"
                  : draft.criterio_rateio === "direto_cc"
                    ? "peso_produtivo"
                    : draft.criterio_rateio;
              setDraft({
                ...draft,
                centro_custo_id: ccId,
                ratear_entre_produtivos: nextRatear,
                criterio_rateio: nextCriterio,
              });
            }}
            options={[
              { value: "", label: t("Global da Empresa (Ratear entre produtivos)") },
              ...centros
                .filter((c) => c.ativo)
                .map((c) => ({
                  value: c.id,
                  label: `${c.codigo} • ${c.nome} (${c.tipo_centro === "produtivo" ? t("Produtivo") : t("Auxiliar")})`,
                })),
            ]}
          />

          <SelectField
            label={t("Critério de Rateio")}
            value={draft.criterio_rateio}
            onChange={(val) => {
              const nextCrit = val as CriterioRateioRkw;
              setDraft({
                ...draft,
                criterio_rateio: nextCrit,
                ratear_entre_produtivos: nextCrit !== "direto_cc",
              });
            }}
            options={CRITERIOS_RATEIO_RKW.map((c) => ({ value: c.id, label: t(c.label) }))}
          />
        </div>

        {selectedCentro?.tipo_centro === "produtivo" && (
          <CheckboxField
            label={t("Ratear mesmo estando em centro produtivo")}
            sublabel={t("Se desmarcado, 100% do valor vai direto para o centro escolhido.")}
            checked={draft.ratear_entre_produtivos}
            onChange={(checked) =>
              setDraft({
                ...draft,
                ratear_entre_produtivos: checked,
                criterio_rateio: checked
                  ? draft.criterio_rateio === "direto_cc"
                    ? "peso_produtivo"
                    : draft.criterio_rateio
                  : "direto_cc",
              })
            }
          />
        )}

        {criterioMeta && (
          <div
            className="flex items-start gap-2 rounded-xl border p-3 text-[11px]"
            style={{
              backgroundColor: "var(--crm-surface-muted)",
              borderColor: "var(--crm-border)",
              color: "var(--crm-text-muted)",
            }}
          >
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: "var(--crm-accent)" }} />
            <span>
              <strong>{t(criterioMeta.label)}:</strong> {t(criterioMeta.desc)}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-4" style={{ borderColor: "var(--crm-border)" }}>
          <div>
            {!isNew && onDelete && (
              confirmDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onDelete(draft.id)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white"
                    style={{ backgroundColor: "var(--crm-coral)" }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {t("Confirmar Remoção")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="rounded-lg border px-2 py-1.5 text-xs"
                    style={{ borderColor: "var(--crm-border)", color: "var(--crm-text-muted)" }}
                  >
                    {t("Cancelar")}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium"
                  style={{ borderColor: "var(--crm-border)", color: "var(--crm-coral-fg)" }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {t("Inativar Despesa")}
                </button>
              )
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border px-3.5 py-2 text-xs font-medium"
              style={{ borderColor: "var(--crm-border-strong)", color: "var(--crm-text-muted)" }}
            >
              {t("Cancelar")}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold shadow-xs disabled:opacity-60"
              style={{ backgroundColor: "var(--crm-accent)", color: "var(--crm-accent-fg)" }}
            >
              <Save className="h-3.5 w-3.5" />
              {saving ? t("Salvando...") : isNew ? t("Lançar Despesa") : t("Salvar Alterações")}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

/* ─── MODAL 3: COMPOSIÇÃO & OVERRIDE DA MÁQUINA ─── */
export function MaquinaRkwModal({
  maquina,
  centros,
  resultadoCalculado,
  saving,
  onClose,
  onSave,
}: {
  maquina: RkwMaquinaRecord;
  centros: RkwCentroRecord[];
  resultadoCalculado: ResultadoMapaRkw;
  saving: boolean;
  onClose: () => void;
  onSave: (draft: RkwMaquinaRecord) => void;
}) {
  const t = useT();
  const [draft, setDraft] = useState<RkwMaquinaRecord>(maquina);
  const [usarManual, setUsarManual] = useState(
    maquina.custo_hora_rkw_manual !== null && maquina.custo_hora_rkw_manual > 0
  );

  const centroRes = resultadoCalculado.centros.find((c) => c.id === draft.rkw_centro_custo_id);
  const baseSetor = centroRes?.custoHoraBaseSetor ?? 0;
  const depHora = calcularDepreciacaoHora(
    draft.valor_equipamento,
    draft.valor_residual,
    draft.vida_util_meses,
    draft.horas_mes_referencia
  );
  const calculado = Math.round((baseSetor + depHora + draft.custos_diretos_especificos_hora) * 100) / 100;
  const efetivo = usarManual && (draft.custo_hora_rkw_manual ?? 0) > 0 ? draft.custo_hora_rkw_manual! : calculado;

  return (
    <ModalShell
      title={`${t("Composição RKW")} • ${draft.nome}`}
      subtitle={t("Vincule a máquina ao setor produtivo, revise depreciação horária ou aplique override manual.")}
      onClose={onClose}
    >
      <div className="space-y-4">
        <SelectField
          label={t("Centro de Custo Produtivo Vinculado")}
          value={draft.rkw_centro_custo_id ?? ""}
          onChange={(val) => setDraft({ ...draft, rkw_centro_custo_id: val || null })}
          options={[
            { value: "", label: t("Sem vínculo (Base Setor = R$ 0,00/h)") },
            ...centros
              .filter((c) => c.ativo && c.tipo_centro === "produtivo")
              .map((c) => {
                const rc = resultadoCalculado.centros.find((x) => x.id === c.id);
                return {
                  value: c.id,
                  label: `${c.codigo} • ${c.nome} (${formatBRL(rc?.custoHoraBaseSetor ?? c.custo_hora_rkw_calculado)}/h)`,
                };
              }),
          ]}
        />

        <FieldGroupLabel label={t("Parâmetros de Depreciação Horária")} badge={`${t("Depreciação:")} ${formatBRL(depHora)}/h`} />
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <CurrencyField
            label={t("Aquisição")}
            value={draft.valor_equipamento}
            step={1000}
            onValueChange={(v) => setDraft({ ...draft, valor_equipamento: v })}
          />
          <CurrencyField
            label={t("Residual")}
            value={draft.valor_residual}
            step={500}
            onValueChange={(v) => setDraft({ ...draft, valor_residual: v })}
          />
          <NumericField
            label={t("Vida Útil (meses)")}
            value={draft.vida_util_meses}
            integer
            min={1}
            max={600}
            onValueChange={(v) => setDraft({ ...draft, vida_util_meses: v })}
          />
          <NumericField
            label={t("Horas/Mês Ref.")}
            value={draft.horas_mes_referencia}
            min={1}
            max={744}
            onValueChange={(v) => setDraft({ ...draft, horas_mes_referencia: v })}
          />
        </div>

        <div
          className="space-y-1.5 rounded-xl border p-3.5 text-xs"
          style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
        >
          <div className="flex items-center justify-between">
            <span style={{ color: "var(--crm-text-muted)" }}>{t("Base do Setor")} ({centroRes?.codigo ?? "—"}):</span>
            <strong className="font-mono tabular-nums">{formatBRL(baseSetor)} / h</strong>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span style={{ color: "var(--crm-text-muted)" }}>
              {t("Depreciação Horária")} (({formatBRL(draft.valor_equipamento)} − {formatBRL(draft.valor_residual)}) ÷ ({draft.vida_util_meses} × {draft.horas_mes_referencia}h)):
            </span>
            <strong className="shrink-0 font-mono tabular-nums">{formatBRL(depHora)} / h</strong>
          </div>
          {draft.custos_diretos_especificos_hora > 0 && (
            <div className="flex items-center justify-between">
              <span style={{ color: "var(--crm-text-muted)" }}>{t("Custos Específicos/h:")}</span>
              <strong className="font-mono tabular-nums">{formatBRL(draft.custos_diretos_especificos_hora)} / h</strong>
            </div>
          )}
          <div className="flex items-center justify-between border-t pt-1.5" style={{ borderColor: "var(--crm-border)" }}>
            <span className="font-semibold">{t("Total Calculado RKW:")}</span>
            <strong className="font-mono text-sm tabular-nums" style={{ color: "var(--crm-accent)" }}>
              {formatBRL(calculado)} / h
            </strong>
          </div>
        </div>

        <div
          className="space-y-2.5 rounded-xl border p-3.5"
          style={{
            backgroundColor: usarManual ? "var(--crm-amber-soft)" : "var(--crm-surface)",
            borderColor: usarManual ? "var(--crm-amber)" : "var(--crm-border)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={usarManual}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setUsarManual(checked);
                  setDraft({
                    ...draft,
                    custo_hora_rkw_manual: checked ? draft.custo_hora_rkw_manual ?? calculado : null,
                  });
                }}
                className="h-4 w-4 accent-[var(--crm-accent)]"
              />
              <span>{t("Sobrescrever com Custo-Hora Manual (Override Rastreável)")}</span>
            </label>
            {usarManual && (
              <button
                type="button"
                onClick={() => {
                  setUsarManual(false);
                  setDraft({ ...draft, custo_hora_rkw_manual: null });
                }}
                className="inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-[10.5px] font-semibold"
                style={{ color: "var(--crm-amber-fg)" }}
              >
                <RotateCcw className="h-3 w-3" />
                {t("Voltar ao Auto")}
              </button>
            )}
          </div>

          {usarManual && (
            <CurrencyField
              label={t("Custo-Hora Efetivo Manual (R$/h)")}
              value={draft.custo_hora_rkw_manual ?? calculado}
              min={0.01}
              step={1}
              onValueChange={(v) => setDraft({ ...draft, custo_hora_rkw_manual: v })}
            />
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t pt-4" style={{ borderColor: "var(--crm-border)" }}>
          <div className="text-xs">
            <span style={{ color: "var(--crm-text-muted)" }}>{t("Efetivo nos Orçamentos:")} </span>
            <strong className="font-mono text-sm" style={{ color: usarManual ? "var(--crm-amber-fg)" : "var(--crm-accent)" }}>
              {formatBRL(efetivo)} / h
            </strong>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border px-3.5 py-2 text-xs font-medium"
              style={{ borderColor: "var(--crm-border-strong)", color: "var(--crm-text-muted)" }}
            >
              {t("Cancelar")}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                onSave({
                  ...draft,
                  depreciacao_hora: depHora,
                  custo_hora_rkw_manual: usarManual ? draft.custo_hora_rkw_manual ?? calculado : null,
                  custo_hora_rkw_efetivo: efetivo,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold shadow-xs disabled:opacity-60"
              style={{ backgroundColor: "var(--crm-accent)", color: "var(--crm-accent-fg)" }}
            >
              <Check className="h-3.5 w-3.5" />
              {saving ? t("Salvando...") : t("Aplicar na Máquina")}
            </button>
          </div>
        </div>
      </div>
    </ModalShell>
  );
}

/* ─── MODAL 4: HISTÓRICO DE VERSÕES RKW ─── */
export function HistoricoVersoesModal({
  versoes,
  onClose,
}: {
  versoes: RkwVersaoRecord[];
  onClose: () => void;
}) {
  const t = useT();
  const tagIdioma = useTagDeIdioma();
  const [selectedId, setSelectedId] = useState<string | null>(versoes[0]?.id ?? null);
  const selected = versoes.find((v) => v.id === selectedId) ?? versoes[0];
  const snapshot = selected?.snapshot_json as ResultadoMapaRkw | undefined;

  return (
    <ModalShell
      title={t("Histórico de Versões RKW")}
      subtitle={t("Snapshots imutáveis de cada reprocessamento. Orçamentos antigos mantêm o custo histórico.")}
      onClose={onClose}
      wide
    >
      {versoes.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
          <History className="h-8 w-8" style={{ color: "var(--crm-text-subtle)" }} />
          <p className="text-xs" style={{ color: "var(--crm-text-muted)" }}>
            {t("Nenhuma versão gravada ainda. Clique em Reprocessar Custos RKW para criar a v1.")}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-5">
          <div className="space-y-1.5 md:col-span-2">
            {versoes.map((v) => {
              const active = v.id === selected?.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedId(v.id)}
                  className="w-full rounded-xl border p-2.5 text-left transition"
                  style={{
                    backgroundColor: active ? "var(--crm-accent-soft)" : "var(--crm-surface-muted)",
                    borderColor: active ? "var(--crm-accent)" : "var(--crm-border)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold" style={{ color: "var(--crm-accent)" }}>
                      v{v.versao_numero}
                    </span>
                    <span className="text-[10px]" style={{ color: "var(--crm-text-subtle)" }}>
                      {new Date(v.criado_em).toLocaleString(tagIdioma)}
                    </span>
                  </div>
                  <div className="mt-1 truncate text-xs font-medium">{v.observacao || t("Reprocessamento RKW")}</div>
                  <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums" style={{ color: "var(--crm-text-muted)" }}>
                    <span>{formatBRL(v.total_despesas_mensais)}</span>
                    <strong>{formatBRL(v.custo_hora_medio_parque)}/h</strong>
                  </div>
                </button>
              );
            })}
          </div>

          <div
            className="rounded-xl border p-3.5 md:col-span-3"
            style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
          >
            {selected && (
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: "var(--crm-border)" }}>
                  <div>
                    <div className="text-xs font-bold">{t("Versão")} v{selected.versao_numero}</div>
                    <div className="text-[11px]" style={{ color: "var(--crm-text-subtle)" }}>
                      {selected.observacao ?? t("Reprocessamento padrão")}
                    </div>
                  </div>
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[10.5px] font-bold"
                    style={{ backgroundColor: "var(--crm-accent-soft)", color: "var(--crm-accent)" }}
                  >
                    {t("Média")} {formatBRL(selected.custo_hora_medio_parque)}/h
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border p-2" style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}>
                    <div className="text-[10px]" style={{ color: "var(--crm-text-subtle)" }}>{t("Despesas Totais")}</div>
                    <div className="font-mono font-bold">{formatBRL(selected.total_despesas_mensais)}</div>
                  </div>
                  <div className="rounded-lg border p-2" style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}>
                    <div className="text-[10px]" style={{ color: "var(--crm-text-subtle)" }}>{t("Horas Efetivas")}</div>
                    <div className="font-mono font-bold">{formatNumberBR(selected.total_horas_efetivas, 0, 2)} h / {t("mês")}</div>
                  </div>
                </div>

                {snapshot?.centros && snapshot.centros.length > 0 ? (
                  <div className="space-y-1.5">
                    <div className="text-[10.5px] font-bold uppercase" style={{ color: "var(--crm-text-subtle)" }}>
                      {t("Custos por Setor nesta Versão")}
                    </div>
                    {snapshot.centros
                      .filter((c) => c.tipoCentro === "produtivo")
                      .map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs"
                          style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
                        >
                          <span className="font-medium">
                            {c.codigo} • {c.nome}
                          </span>
                          <strong className="font-mono tabular-nums" style={{ color: "var(--crm-accent)" }}>
                            {formatBRL(c.custoHoraBaseSetor)} / h
                          </strong>
                        </div>
                      ))}
                  </div>
                ) : (
                  <p className="text-[11px]" style={{ color: "var(--crm-text-subtle)" }}>
                    {t("Snapshot completo disponível a partir dos próximos reprocessamentos no banco.")}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </ModalShell>
  );
}

/* ─── MODAL 5: FÓRMULAS E MEMÓRIA DE CÁLCULO AUDITÁVEL ─── */
export function FormulaMemoriaModal({
  resultado,
  onClose,
}: {
  resultado: ResultadoMapaRkw;
  onClose: () => void;
}) {
  const t = useT();
  const firstProd = resultado.centros.find((c) => c.tipoCentro === "produtivo");
  const formulas = [
    {
      titulo: t("1. Horas Produtivas Efetivas do Centro"),
      formula: "Horas_Efetivas = Horas_Disponiveis_Mes × (Eficiencia_Operacional_Pct / 100)",
      exemplo: `${t("Total do parque produtivo:")} ${formatNumberBR(resultado.totalHorasEfetivasProdutivas, 0, 2)} ${t("h efetivas/mês")}`,
    },
    {
      titulo: t("2. Rateio de Custos Indiretos para o Centro Produtivo"),
      formula: "Custo_Indireto_i = Total_Custos_Auxiliares × (Peso_Criterio_i / Soma_Pesos_Produtivos)",
      exemplo: `${t("Total rateado nesta competência:")} ${formatBRL(resultado.totalCustosIndiretosRateados)}`,
    },
    {
      titulo: t("3. Custo-Hora Base do Setor"),
      formula: "Custo_Hora_Setor_i = (Custo_Direto_i + Custo_Indireto_i) / Horas_Efetivas_i",
      exemplo: firstProd
        ? `${firstProd.codigo}: (${formatBRL(firstProd.custoDiretoMensal)} + ${formatBRL(firstProd.custoIndiretoRateado)}) / ${formatNumberBR(firstProd.horasEfetivasMes, 0, 2)}h = ${formatBRL(firstProd.custoHoraBaseSetor)}/h`
        : t("Nenhum centro produtivo ativo"),
    },
    {
      titulo: t("4. Depreciação Horária da Máquina"),
      formula: "Depreciacao_Hora_m = (Valor_Aquisicao - Valor_Residual) / (Vida_Util_Meses × Horas_Efetivas_Maquina)",
      exemplo: resultado.maquinas[0]
        ? `${resultado.maquinas[0].nome}: ${formatBRL(resultado.maquinas[0].depreciacaoHora)} / h`
        : t("Nenhuma máquina vinculada"),
    },
    {
      titulo: t("5. Custo-Hora RKW Efetivo da Máquina"),
      formula: "Custo_Hora_RKW_m = Custo_Hora_Setor_i + Depreciacao_Hora_m + Custos_Diretos_Especificos_Hora_m",
      exemplo: `${t("Custo-hora médio do parque:")} ${formatBRL(resultado.custoHoraMedioParque)} / h`,
    },
  ];

  return (
    <ModalShell
      title={t("Memória Auditável do Método RKW")}
      subtitle={t("Fórmulas puras verificáveis sem parâmetros ocultos.")}
      onClose={onClose}
      wide
    >
      <div className="space-y-3">
        {formulas.map((f) => (
          <div
            key={f.titulo}
            className="rounded-xl border p-3.5"
            style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              <Calculator className="h-3.5 w-3.5" style={{ color: "var(--crm-accent)" }} />
              <span>{f.titulo}</span>
            </div>
            <pre
              className="mt-1.5 overflow-x-auto rounded-lg border px-2.5 py-1.5 font-mono text-[11px]"
              style={{
                backgroundColor: "var(--crm-surface)",
                borderColor: "var(--crm-border)",
                color: "var(--crm-text)",
              }}
            >
              {f.formula}
            </pre>
            <div className="mt-1.5 text-[11px]" style={{ color: "var(--crm-text-muted)" }}>
              {f.exemplo}
            </div>
          </div>
        ))}

        <div
          className="flex items-start gap-2 rounded-xl border p-3 text-[11px]"
          style={{
            backgroundColor: "var(--crm-amber-soft)",
            borderColor: "var(--crm-amber)",
            color: "var(--crm-amber-fg)",
          }}
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            {t("Ao clicar em Reprocessar Custos RKW, o sistema grava uma nova versão no histórico e atualiza o custo_hora_rkw_efetivo das máquinas ativas para novos orçamentos, preservando os snapshots históricos.")}
          </span>
        </div>
      </div>
    </ModalShell>
  );
}
