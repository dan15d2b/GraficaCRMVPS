"use client";

import React, { useMemo, useState } from "react";
import {
  Package,
  Search,
  Plus,
  Edit2,
  Trash2,
  CheckCircle2,
  Sparkles,
  Layers,
  Printer,
  Scissors,
  ExternalLink,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { NumericInput } from "@/components/metrikgraf/ui/NumericInput";
import { SearchableSelect } from "@/components/metrikgraf/ui/SearchableSelect";
import { useT } from "@/hooks/i18n/useT";
import { apiClient } from "@/lib/api/client";
import { MOTORES_ORCAMENTO_OPTIONS, type MotorOrcamentoId } from "@/lib/metrikgraf/orcamentos/compatibilidade";
import { formatBRL } from "@/lib/metrikgraf/format";
import type { MachineRecord, SubstrateRecord, FinishRecord } from "./types";

export interface TipoOrcamentoItem {
  id: string;
  codigo?: string | null;
  nome: string;
  descricao?: string | null;
  categoria: string;
  preco_cents?: number | null;
  ativo: boolean;
  config_tecnica_grafica?: {
    tipo_produto?: string;
    largura_padrao_cm?: number;
    altura_padrao_cm?: number;
    sangria_padrao_mm?: number;
    margem_padrao_pct?: number;
    exige_paginas?: boolean;
    exige_vias?: boolean;
    trava_fibra?: boolean;
    banner_config?: Record<string, unknown>;
    lona_ilhos_config?: Record<string, unknown>;
    planos_padrao_json?: Array<{
      nome: string;
      aplicacao: string;
      largura_mm: number;
      altura_mm: number;
      cores: string;
      familia_maquina: string;
      familia_substrato: string;
      maquina_codigo?: string | null;
      maquina_nome?: string | null;
      substrato_codigo?: string | null;
      substrato_nome?: string | null;
      observacoes?: string;
    }>;
    acabamentos_padrao_codigos?: string[];
  };
}

interface TabTiposOrcamentoProps {
  items: TipoOrcamentoItem[];
  machines: MachineRecord[];
  substrates: SubstrateRecord[];
  finishes: FinishRecord[];
  onRefresh: () => void;
}

const CATEGORIAS_PRODUTO = [
  { id: "todas", label: "Todas as Categorias" },
  { id: "comunicacao_visual", label: "Comunicação Visual (Banners, Lonas, Adesivos)" },
  { id: "grafica_rapida", label: "Gráfica Rápida (Panfletos, Cartões, Folders)" },
  { id: "chapas_rigidas", label: "Chapas & Rígidos (PVC, Acrílico, XPS)" },
  { id: "fachadas", label: "Fachadas & Serralheria (ACM, Metalon)" },
  { id: "editorial", label: "Editorial & Encadernação (Apostilas, Revistas)" },
  { id: "embalagem_montagem", label: "Embalagens & Corte e Vinco" },
];

export function TabTiposOrcamento({
  items,
  machines,
  substrates,
  finishes,
  onRefresh,
}: TabTiposOrcamentoProps) {
  const t = useT();

  const [searchQ, setSearchQ] = useState("");
  const [selectedCat, setSelectedCat] = useState("todas");
  const [editingItem, setEditingItem] = useState<TipoOrcamentoItem | null>(null);
  const [saving, setSaving] = useState(false);

  const filteredItems = useMemo(() => {
    return items.filter((it) => {
      if (selectedCat !== "todas" && it.categoria !== selectedCat) return false;
      if (!searchQ.trim()) return true;
      const q = searchQ.toLowerCase();
      return (
        it.nome.toLowerCase().includes(q) ||
        (it.descricao ?? "").toLowerCase().includes(q) ||
        (it.codigo ?? "").toLowerCase().includes(q)
      );
    });
  }, [items, selectedCat, searchQ]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    if (!editingItem.nome.trim()) {
      toast.error(t("Nome do modelo é obrigatório."));
      return;
    }

    setSaving(true);
    try {
      const payload = {
        id: editingItem.id,
        codigo: editingItem.codigo || `PROD-${Date.now().toString(36).toUpperCase()}`,
        nome: editingItem.nome.trim(),
        descricao: editingItem.descricao?.trim() || null,
        categoria: editingItem.categoria,
        ativo: editingItem.ativo,
        config_tecnica_grafica: editingItem.config_tecnica_grafica,
      };

      if (editingItem.id && !editingItem.id.startsWith("novo-")) {
        await apiClient.put(`/api/v1/products/${editingItem.id}`, payload);
        toast.success(t("Modelo de orçamento atualizado com sucesso!"));
      } else {
        await apiClient.post(`/api/v1/products`, payload);
        toast.success(t("Novo modelo de orçamento cadastrado!"));
      }

      setEditingItem(null);
      onRefresh();
    } catch (err) {
      console.error(err);
      toast.error(t("Erro ao salvar modelo de orçamento."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Barra de Filtro e Ação */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4 shadow-xs"
        style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
      >
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div
            className="flex h-10 w-full max-w-sm items-center gap-2 rounded-xl border px-3"
            style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
          >
            <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
            <input
              type="text"
              value={searchQ}
              onChange={(e) => setSearchQ(e.target.value)}
              placeholder={t("Filtrar modelos (ex: Banner, Cartão, Lona, PVC)...")}
              className="w-full bg-transparent text-xs outline-none"
            />
          </div>

          <select
            value={selectedCat}
            onChange={(e) => setSelectedCat(e.target.value)}
            className="h-10 rounded-xl border px-3 text-xs font-bold outline-none"
            style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
          >
            {CATEGORIAS_PRODUTO.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() =>
            setEditingItem({
              id: `novo-${Date.now()}`,
              codigo: "",
              nome: "",
              descricao: "",
              categoria: "comunicacao_visual",
              ativo: true,
              config_tecnica_grafica: {
                largura_padrao_cm: 80,
                altura_padrao_cm: 120,
                sangria_padrao_mm: 5,
                margem_padrao_pct: 40,
                planos_padrao_json: [
                  {
                    nome: "Plano Padrão",
                    aplicacao: "comunicacao_visual",
                    largura_mm: 800,
                    altura_mm: 1200,
                    cores: "4x0",
                    familia_maquina: "grande_formato",
                    familia_substrato: "bobinas_vinis",
                  },
                ],
              },
            })
          }
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold shadow-xs transition hover:opacity-90"
          style={{ backgroundColor: "var(--crm-accent)", color: "var(--crm-accent-fg)" }}
        >
          <Plus className="h-4 w-4" />
          {t("Novo Tipo de Orçamento")}
        </button>
      </div>

      {/* Grid de Modelos Cadastrados */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
        {filteredItems.map((item) => {
          const cfg = item.config_tecnica_grafica;
          const plano = cfg?.planos_padrao_json?.[0];
          const w = cfg?.largura_padrao_cm ?? (plano ? plano.largura_mm / 10 : 21);
          const h = cfg?.altura_padrao_cm ?? (plano ? plano.altura_mm / 10 : 29.7);

          return (
            <div
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border p-4 shadow-xs transition hover:border-[var(--crm-accent)]"
              style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
            >
              <div>
                <div className="mb-2 flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl font-bold"
                      style={{ backgroundColor: "var(--crm-accent-soft)", color: "var(--crm-accent)" }}
                    >
                      <Package className="h-4 w-4" />
                    </div>
                    <div>
                      <h4 className="font-bold text-sm leading-tight" style={{ color: "var(--crm-text)" }}>
                        {item.nome}
                      </h4>
                      <span className="text-[10.5px] font-mono text-muted-foreground">
                        {item.codigo || "PROD-GEN"}
                      </span>
                    </div>
                  </div>

                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                    style={{
                      backgroundColor: item.ativo ? "rgba(16,185,129,0.12)" : "rgba(239,68,68,0.12)",
                      color: item.ativo ? "#10b981" : "#ef4444",
                    }}
                  >
                    {item.ativo ? t("Ativo") : t("Inativo")}
                  </span>
                </div>

                <p className="mb-3 line-clamp-2 text-xs text-muted-foreground">
                  {item.descricao || t("Sem descrição técnica informada.")}
                </p>

                {/* Badges de Configuração Técnica */}
                <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span
                    className="rounded-md border px-2 py-0.5 font-bold"
                    style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
                  >
                    {w} × {h} cm
                  </span>
                  {plano?.cores && (
                    <span
                      className="rounded-md border px-2 py-0.5 font-semibold"
                      style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
                    >
                      {plano.cores}
                    </span>
                  )}
                  {cfg?.margem_padrao_pct && (
                    <span
                      className="rounded-md border px-2 py-0.5 font-semibold text-[var(--crm-accent)]"
                      style={{ backgroundColor: "var(--crm-accent-soft)", borderColor: "var(--crm-accent-soft)" }}
                    >
                      {cfg.margem_padrao_pct}% {t("margem")}
                    </span>
                  )}
                  {plano?.maquina_nome && (
                    <span
                      className="rounded-md border px-2 py-0.5 font-semibold truncate max-w-[200px]"
                      style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
                    >
                      {plano.maquina_nome}
                    </span>
                  )}
                </div>
              </div>

              {/* Rodapé do Card */}
              <div className="flex items-center justify-between border-t pt-3" style={{ borderColor: "var(--crm-border)" }}>
                <span className="text-xs font-bold" style={{ color: "var(--crm-text)" }}>
                  {item.preco_cents ? formatBRL(item.preco_cents / 100) : t("Cálculo Dinâmico")}
                </span>

                <button
                  type="button"
                  onClick={() => setEditingItem(item)}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold transition hover:bg-[var(--crm-surface-muted)]"
                  style={{ borderColor: "var(--crm-border)", color: "var(--crm-accent)" }}
                >
                  <Edit2 className="h-3.5 w-3.5" />
                  {t("Editar Modelo")}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {filteredItems.length === 0 && (
        <div
          className="flex flex-col items-center justify-center rounded-2xl border p-12 text-center"
          style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
        >
          <Package className="h-10 w-10 text-muted-foreground mb-2" />
          <h4 className="text-sm font-bold">{t("Nenhum modelo de orçamento encontrado")}</h4>
          <p className="text-xs text-muted-foreground mt-1">
            {t("Tente mudar o termo da busca ou a categoria selecionada.")}
          </p>
        </div>
      )}

      {/* MODAL DE EDIÇÃO DE TIPO DE ORÇAMENTO */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border shadow-2xl"
            style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border-strong)" }}
          >
            <div className="flex items-center justify-between border-b px-5 py-4" style={{ borderColor: "var(--crm-border)" }}>
              <div className="flex items-center gap-2">
                <Package className="h-5 w-5" style={{ color: "var(--crm-accent)" }} />
                <h3 className="text-base font-bold" style={{ color: "var(--crm-text)" }}>
                  {editingItem.id.startsWith("novo-")
                    ? t("Novo Tipo de Orçamento (Produto Técnico)")
                    : `${t("Editar:")} ${editingItem.nome}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-[var(--crm-surface-muted)]"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-8">
                  <label className="mb-1 block text-xs font-semibold">{t("Nome do Modelo / Produto")} *</label>
                  <input
                    type="text"
                    required
                    value={editingItem.nome}
                    onChange={(e) => setEditingItem({ ...editingItem, nome: e.target.value })}
                    placeholder="Ex: Banner Promocional com Bastão e Cordão"
                    className="h-10 w-full rounded-xl border px-3 text-xs font-bold outline-none"
                    style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border-strong)" }}
                  />
                </div>

                <div className="sm:col-span-4">
                  <label className="mb-1 block text-xs font-semibold">{t("Código / SKU")}</label>
                  <input
                    type="text"
                    value={editingItem.codigo ?? ""}
                    onChange={(e) => setEditingItem({ ...editingItem, codigo: e.target.value })}
                    placeholder="PROD-CV-01"
                    className="h-10 w-full rounded-xl border px-3 text-xs font-mono outline-none"
                    style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold">{t("Descrição Técnica Comercial")}</label>
                <textarea
                  rows={2}
                  value={editingItem.descricao ?? ""}
                  onChange={(e) => setEditingItem({ ...editingItem, descricao: e.target.value })}
                  placeholder="Descreva detalhes como materiais, acabamentos inclusos e orientações..."
                  className="w-full rounded-xl border p-3 text-xs outline-none"
                  style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">{t("Motor de Cálculo (Compatibilidade)")}</label>
                  <select
                    value={(editingItem.config_tecnica_grafica as Record<string, unknown> | undefined)?.motor_calculo as string ?? "impressos"}
                    onChange={(e) =>
                      setEditingItem({
                        ...editingItem,
                        config_tecnica_grafica: {
                          ...editingItem.config_tecnica_grafica,
                          motor_calculo: e.target.value as MotorOrcamentoId,
                        } as TipoOrcamentoItem["config_tecnica_grafica"],
                      })
                    }
                    className="h-10 w-full rounded-xl border px-3 text-sm font-bold outline-none"
                    style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-accent)" }}
                  >
                    {MOTORES_ORCAMENTO_OPTIONS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.grupo} — {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold">{t("Categoria")}</label>
                  <select
                    value={editingItem.categoria}
                    onChange={(e) => setEditingItem({ ...editingItem, categoria: e.target.value })}
                    className="h-10 w-full rounded-xl border px-3 text-sm font-bold outline-none"
                    style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
                  >
                    {CATEGORIAS_PRODUTO.filter((c) => c.id !== "todas").map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">{t("Largura Padrão (cm)")}</label>
                  <NumericInput
                    min={0.5}
                    step={0.1}
                    value={editingItem.config_tecnica_grafica?.largura_padrao_cm ?? 80}
                    onValueChange={(val) =>
                      setEditingItem({
                        ...editingItem,
                        config_tecnica_grafica: {
                          ...editingItem.config_tecnica_grafica,
                          largura_padrao_cm: val,
                        },
                      })
                    }
                    className="h-10 w-full rounded-xl border px-3 text-xs font-bold tabular-nums outline-none"
                    style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border-strong)" }}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold">{t("Altura Padrão (cm)")}</label>
                  <NumericInput
                    min={0.5}
                    step={0.1}
                    value={editingItem.config_tecnica_grafica?.altura_padrao_cm ?? 120}
                    onValueChange={(val) =>
                      setEditingItem({
                        ...editingItem,
                        config_tecnica_grafica: {
                          ...editingItem.config_tecnica_grafica,
                          altura_padrao_cm: val,
                        },
                      })
                    }
                    className="h-10 w-full rounded-xl border px-3 text-xs font-bold tabular-nums outline-none"
                    style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border-strong)" }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold">{t("Margem de Lucro Padrão (%)")}</label>
                  <NumericInput
                    min={0}
                    max={100}
                    value={editingItem.config_tecnica_grafica?.margem_padrao_pct ?? 40}
                    onValueChange={(val) =>
                      setEditingItem({
                        ...editingItem,
                        config_tecnica_grafica: {
                          ...editingItem.config_tecnica_grafica,
                          margem_padrao_pct: val,
                        },
                      })
                    }
                    className="h-10 w-full rounded-xl border px-3 text-xs font-bold tabular-nums outline-none"
                    style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold">{t("Sangria / Sobra Técnica (mm)")}</label>
                  <NumericInput
                    min={0}
                    max={150}
                    value={editingItem.config_tecnica_grafica?.sangria_padrao_mm ?? 5}
                    onValueChange={(val) =>
                      setEditingItem({
                        ...editingItem,
                        config_tecnica_grafica: {
                          ...editingItem.config_tecnica_grafica,
                          sangria_padrao_mm: val,
                        },
                      })
                    }
                    className="h-10 w-full rounded-xl border px-3 text-xs font-bold tabular-nums outline-none"
                    style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 border-t pt-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold">
                  <input
                    type="checkbox"
                    checked={editingItem.ativo}
                    onChange={(e) => setEditingItem({ ...editingItem, ativo: e.target.checked })}
                    className="accent-[var(--crm-accent)]"
                  />
                  {t("Modelo Ativo no Catálogo de Orçamentos")}
                </label>
              </div>

              <div className="flex items-center justify-end gap-2 border-t pt-4" style={{ borderColor: "var(--crm-border)" }}>
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="rounded-xl border px-4 py-2 text-xs font-bold transition hover:bg-[var(--crm-surface-muted)]"
                  style={{ borderColor: "var(--crm-border)" }}
                >
                  {t("Cancelar")}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl px-5 py-2 text-xs font-bold shadow-xs transition hover:opacity-90 disabled:opacity-50"
                  style={{ backgroundColor: "var(--crm-accent)", color: "var(--crm-accent-fg)" }}
                >
                  {saving ? t("Salvando...") : t("Salvar Modelo")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
