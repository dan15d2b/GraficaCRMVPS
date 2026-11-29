"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Activity,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  FileSpreadsheet,
  FunctionSquare,
  Layers,
  Plus,
  RefreshCw,
  Scissors,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { PillNav } from "@/components/metrikgraf/ui/MotionPrimitives";
import { ZeniteImporterPanel } from "@/components/metrikgraf/importador/ZeniteImporterPanel";
import { useT } from "@/hooks/i18n/useT";
import {
  FINISH_CATEGORY_LABELS,
  getFinishCategoryLabel,
  MACHINE_FAMILIES,
  resolveMachineFamily,
  resolveSubstrateFamily,
  SUBSTRATE_FAMILIES,
} from "@/lib/metrikgraf/catalog/categories";
import { formatBRL } from "@/lib/metrikgraf/format";
import {
  FinishSchema,
  FormulaSchema,
  MachineSchema,
  SubstrateSchema,
} from "@/lib/metrikgraf/validators/cadastros";
import { FichaAcabamento } from "./FichaAcabamento";
import { FichaMaquina } from "./FichaMaquina";
import { FichaSubstrato } from "./FichaSubstrato";
import { PresetPickerModal } from "./PresetPickerModal";
import { TabFormulas } from "./TabFormulas";
import {
  createBlankFormula,
  createFinishDefaults,
  createMachineDefaultsForFamily,
  createSubstrateDefaultsForFamily,
  FAMILY_COLORS,
  FORMULA_DEFAULT_SEED,
  type CentroCustoRkwOption,
  type FinishRecord,
  type FormulaRecord,
  type MachineRecord,
  type PresetCatalogItem,
  type SubstrateRecord,
  type TabId,
} from "./types";

type WorkspaceTabId = TabId | "importar";

interface CadastrosApiResponse {
  ok: boolean;
  data?: {
    maquinas: MachineRecord[];
    substratos: SubstrateRecord[];
    acabamentos: FinishRecord[];
    formulas: FormulaRecord[];
    centrosCustoRkw: CentroCustoRkwOption[];
    presets: PresetCatalogItem[];
  };
  error?: { message?: string };
}

function GroupedListTable<T extends { id: string; ativo: boolean }>({
  items,
  groups,
  getGroupId,
  columns,
  selectedId,
  onSelect,
  emptyTitle,
  emptyAction,
}: {
  items: T[];
  groups: Array<{ id: string; shortLabel: string }>;
  getGroupId: (item: T) => string;
  columns: Array<{
    key: string;
    label: string;
    align?: "left" | "right";
    render: (item: T) => React.ReactNode;
  }>;
  selectedId: string | null;
  onSelect: (item: T) => void;
  emptyTitle: string;
  emptyAction?: React.ReactNode;
}) {
  const t = useT();
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const grouped = useMemo(() => {
    const map = new Map<string, T[]>();
    for (const g of groups) map.set(g.id, []);
    for (const item of items) {
      const gid = getGroupId(item);
      if (!map.has(gid)) map.set(gid, []);
      map.get(gid)!.push(item);
    }
    return map;
  }, [items, groups, getGroupId]);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
        <Layers className="h-8 w-8" style={{ color: "var(--crm-text-subtle)" }} />
        <p className="max-w-sm text-xs" style={{ color: "var(--crm-text-muted)" }}>
          {emptyTitle}
        </p>
        {emptyAction}
      </div>
    );
  }

  return (
    <div className="space-y-1.5">
      {groups.map((group) => {
        const gItems = grouped.get(group.id) ?? [];
        if (gItems.length === 0) return null;
        const isExpanded = expanded[group.id] ?? true;

        return (
          <div
            key={group.id}
            className="overflow-hidden rounded-xl border"
            style={{ borderColor: "var(--crm-border)" }}
          >
            <button
              type="button"
              onClick={() => setExpanded((prev) => ({ ...prev, [group.id]: !(prev[group.id] ?? true) }))}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11px] font-bold uppercase tracking-wider transition hover:opacity-85"
              style={{
                backgroundColor: "var(--crm-surface-muted)",
                color: "var(--crm-text-muted)",
              }}
            >
              <span className="flex items-center gap-2">
                {isExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                )}
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: FAMILY_COLORS[group.id] ?? "var(--crm-accent)" }}
                />
                <span>{t(group.shortLabel)}</span>
              </span>
              <span
                className="rounded-sm px-1.5 py-0.5 text-[10px]"
                style={{ backgroundColor: "var(--crm-surface)", color: "var(--crm-text-subtle)" }}
              >
                {gItems.length}
              </span>
            </button>

            {isExpanded && (
              <div>
                <table className="w-full table-auto text-xs">
                  <thead>
                    <tr className="border-b" style={{ borderColor: "var(--crm-border)" }}>
                      {columns.map((col, idx) => (
                        <th
                          key={col.key}
                          style={{
                            color: "var(--crm-text-subtle)",
                            textAlign: col.align ?? "left",
                          }}
                          className={`px-2 py-1.5 whitespace-nowrap text-[10px] font-bold uppercase tracking-wider ${
                            idx === 0 ? "w-full" : ""
                          }`}
                        >
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {gItems.map((item) => {
                      const active = selectedId === item.id;
                      return (
                        <tr
                          key={item.id}
                          onClick={() => onSelect(item)}
                          className="cursor-pointer border-b last:border-b-0 transition"
                          style={{
                            borderColor: "var(--crm-border)",
                            backgroundColor: active ? "var(--crm-accent-soft)" : "transparent",
                            opacity: item.ativo ? 1 : 0.6,
                          }}
                        >
                          {columns.map((col, idx) => (
                            <td
                              key={col.key}
                              style={{ textAlign: col.align ?? "left" }}
                              className={`px-3 py-2.5 align-middle ${idx === 0 ? "max-w-0" : "whitespace-nowrap"}`}
                            >
                              {col.render(item)}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

async function fetchCadastrosSnapshot(withInactive: boolean): Promise<{
  ok: boolean;
  data?: NonNullable<CadastrosApiResponse["data"]>;
  errorMessage?: string;
}> {
  const qFlag = withInactive ? "?includeInactive=true" : "";
  const res = await fetch(`/api/v1/mg/cadastros${qFlag}`, { cache: "no-store" });
  const json = (await res.json()) as CadastrosApiResponse;
  if (!res.ok || !json.ok || !json.data) {
    return { ok: false, errorMessage: json.error?.message };
  }
  return { ok: true, data: json.data };
}

function CadastrosWorkspaceInner() {
  const t = useT();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") as WorkspaceTabId | null;
  const activeTab: WorkspaceTabId =
    tabParam === "substratos" ||
    tabParam === "acabamentos" ||
    tabParam === "formulas" ||
    tabParam === "importar"
      ? tabParam
      : "maquinas";

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [importingBatch, setImportingBatch] = useState(false);

  const [searchQ, setSearchQ] = useState("");
  const [showInactive, setShowInactive] = useState(false);
  const [presetModalOpen, setPresetModalOpen] = useState(false);

  const [machines, setMachines] = useState<MachineRecord[]>([]);
  const [substrates, setSubstrates] = useState<SubstrateRecord[]>([]);
  const [finishes, setFinishes] = useState<FinishRecord[]>([]);
  const [formulas, setFormulas] = useState<FormulaRecord[]>(FORMULA_DEFAULT_SEED);
  const [centrosRkw, setCentrosRkw] = useState<CentroCustoRkwOption[]>([]);
  const [presets, setPresets] = useState<{
    maquina: PresetCatalogItem[];
    substrato: PresetCatalogItem[];
    acabamento: PresetCatalogItem[];
  }>({ maquina: [], substrato: [], acabamento: [] });

  const [draftMachine, setDraftMachine] = useState<MachineRecord | null>(null);
  const [draftSubstrate, setDraftSubstrate] = useState<SubstrateRecord | null>(null);
  const [draftFinish, setDraftFinish] = useState<FinishRecord | null>(null);
  const [selectedFormulaId, setSelectedFormulaId] = useState<string | null>(
    FORMULA_DEFAULT_SEED[0]?.id ?? null
  );

  const applyServerSnapshot = useCallback((data: NonNullable<CadastrosApiResponse["data"]>) => {
    const preData = data.presets ?? [];
    setPresets({
      maquina: preData.filter((p) => p.entidade === "maquina"),
      substrato: preData.filter((p) => p.entidade === "substrato"),
      acabamento: preData.filter((p) => p.entidade === "acabamento"),
    });

    const mList = data.maquinas ?? [];
    const sList = data.substratos ?? [];
    const aList = data.acabamentos ?? [];
    const fList = data.formulas && data.formulas.length > 0 ? data.formulas : FORMULA_DEFAULT_SEED;

    setCentrosRkw(data.centrosCustoRkw ?? []);
    setMachines(mList);
    setSubstrates(sList);
    setFinishes(aList);
    setFormulas(fList);

    setDraftMachine((prev) => mList.find((m) => m.id === prev?.id) ?? mList[0] ?? null);
    setDraftSubstrate((prev) => sList.find((s) => s.id === prev?.id) ?? sList[0] ?? null);
    setDraftFinish((prev) => aList.find((a) => a.id === prev?.id) ?? aList[0] ?? null);
    setSelectedFormulaId((prev) => fList.find((f) => f.id === prev)?.id ?? fList[0]?.id ?? null);
  }, []);

  const handleSnapshotResult = useCallback(
    (result: Awaited<ReturnType<typeof fetchCadastrosSnapshot>>) => {
      if (!result.ok || !result.data) {
        const msg = result.errorMessage ?? t("Erro ao carregar cadastros técnicos.");
        setLoadError(msg);
        toast.error(msg);
        return;
      }
      applyServerSnapshot(result.data);
    },
    [applyServerSnapshot, t]
  );

  const loadAll = useCallback(
    async (withInactive = showInactive) => {
      setLoading(true);
      setLoadError(null);
      try {
        handleSnapshotResult(await fetchCadastrosSnapshot(withInactive));
      } catch {
        const msg = t("Falha de rede ao consultar cadastros técnicos.");
        setLoadError(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    },
    [showInactive, handleSnapshotResult, t]
  );

  useEffect(() => {
    let active = true;
    fetchCadastrosSnapshot(false)
      .then((result) => {
        if (active) handleSnapshotResult(result);
      })
      .catch(() => {
        if (!active) return;
        const msg = t("Falha de rede ao consultar cadastros técnicos.");
        setLoadError(msg);
        toast.error(msg);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [handleSnapshotResult, t]);

  const setTab = (tab: WorkspaceTabId) => {
    router.push(`/app/cadastros-tecnicos?tab=${tab}`);
  };

  /* ─── MÁQUINAS ─── */
  const handleNewMachine = () => {
    const base = createMachineDefaultsForFamily("digital_folha");
    setDraftMachine({ ...base, id: `new-maq-${Date.now()}`, isNew: true });
  };

  const handleSaveMachine = async () => {
    if (!draftMachine) return;
    const parsed = MachineSchema.safeParse(draftMachine);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? t("Corrija os campos da máquina."));
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/v1/mg/cadastros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_maquina",
          id: draftMachine.isNew ? undefined : draftMachine.id,
          payload: parsed.data,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: MachineRecord;
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        toast.error(json.error?.message ?? t("Erro ao salvar máquina."));
        return;
      }
      const saved = json.data;
      setMachines((prev) =>
        draftMachine.isNew ? [saved, ...prev] : prev.map((m) => (m.id === saved.id ? saved : m))
      );
      setDraftMachine(saved);
      toast.success(draftMachine.isNew ? t("Máquina cadastrada.") : t("Alterações salvas."));
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateMachine = () => {
    if (!draftMachine) return;
    setDraftMachine({
      ...draftMachine,
      id: `new-maq-${Date.now()}`,
      nome: `${draftMachine.nome} (${t("Cópia")})`,
      preset_origem_codigo: null,
      isNew: true,
    });
    toast.info(t("Cópia preparada na ficha — revise e clique em Cadastrar Registro."));
  };

  const handleDeleteMachine = async () => {
    if (!draftMachine || draftMachine.isNew) return;
    setSaving(true);
    try {
      const res = await fetch("/api/v1/mg/cadastros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_maquina", id: draftMachine.id }),
      });
      const json = (await res.json()) as { ok: boolean; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        toast.error(json.error?.message ?? t("Falha ao inativar máquina."));
        return;
      }
      toast.success(t("Máquina inativada com segurança."));
      await loadAll(showInactive);
    } finally {
      setSaving(false);
    }
  };

  /* ─── SUBSTRATOS ─── */
  const handleNewSubstrate = () => {
    const base = createSubstrateDefaultsForFamily("chapas_rigidas");
    setDraftSubstrate({ ...base, id: `new-sub-${Date.now()}`, isNew: true });
  };

  const handleSaveSubstrate = async () => {
    if (!draftSubstrate) return;
    const parsed = SubstrateSchema.safeParse(draftSubstrate);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? t("Corrija os campos do substrato."));
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/v1/mg/cadastros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_substrato",
          id: draftSubstrate.isNew ? undefined : draftSubstrate.id,
          payload: parsed.data,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: SubstrateRecord;
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        toast.error(json.error?.message ?? t("Erro ao salvar substrato."));
        return;
      }
      const saved = json.data;
      setSubstrates((prev) =>
        draftSubstrate.isNew ? [saved, ...prev] : prev.map((s) => (s.id === saved.id ? saved : s))
      );
      setDraftSubstrate(saved);
      toast.success(draftSubstrate.isNew ? t("Substrato cadastrado.") : t("Substrato atualizado."));
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateSubstrate = () => {
    if (!draftSubstrate) return;
    setDraftSubstrate({
      ...draftSubstrate,
      id: `new-sub-${Date.now()}`,
      nome: `${draftSubstrate.nome} (${t("Cópia")})`,
      preset_origem_codigo: null,
      isNew: true,
    });
    toast.info(t("Cópia preparada na ficha — revise e clique em Cadastrar Registro."));
  };

  const handleDeleteSubstrate = async () => {
    if (!draftSubstrate || draftSubstrate.isNew) return;
    setSaving(true);
    try {
      const res = await fetch("/api/v1/mg/cadastros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_substrato", id: draftSubstrate.id }),
      });
      const json = (await res.json()) as { ok: boolean; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        toast.error(json.error?.message ?? t("Falha ao inativar substrato."));
        return;
      }
      toast.success(t("Substrato inativado com segurança."));
      await loadAll(showInactive);
    } finally {
      setSaving(false);
    }
  };

  /* ─── ACABAMENTOS ─── */
  const handleNewFinish = () => {
    const base = createFinishDefaults("corte_dobra_vinco");
    setDraftFinish({ ...base, id: `new-acab-${Date.now()}`, isNew: true });
  };

  const handleSaveFinish = async () => {
    if (!draftFinish) return;
    const parsed = FinishSchema.safeParse(draftFinish);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? t("Corrija os campos do acabamento."));
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/v1/mg/cadastros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_acabamento",
          id: draftFinish.isNew ? undefined : draftFinish.id,
          payload: parsed.data,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: FinishRecord;
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        toast.error(json.error?.message ?? t("Erro ao salvar acabamento."));
        return;
      }
      const saved = json.data;
      setFinishes((prev) =>
        draftFinish.isNew ? [saved, ...prev] : prev.map((a) => (a.id === saved.id ? saved : a))
      );
      setDraftFinish(saved);
      toast.success(draftFinish.isNew ? t("Acabamento cadastrado.") : t("Acabamento atualizado."));
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateFinish = () => {
    if (!draftFinish) return;
    setDraftFinish({
      ...draftFinish,
      id: `new-acab-${Date.now()}`,
      nome: `${draftFinish.nome} (${t("Cópia")})`,
      preset_origem_codigo: null,
      isNew: true,
    });
    toast.info(t("Cópia preparada na ficha — revise e clique em Cadastrar Registro."));
  };

  const handleDeleteFinish = async () => {
    if (!draftFinish || draftFinish.isNew) return;
    setSaving(true);
    try {
      const res = await fetch("/api/v1/mg/cadastros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_acabamento", id: draftFinish.id }),
      });
      const json = (await res.json()) as { ok: boolean; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        toast.error(json.error?.message ?? t("Falha ao inativar acabamento."));
        return;
      }
      toast.success(t("Acabamento inativado com segurança."));
      await loadAll(showInactive);
    } finally {
      setSaving(false);
    }
  };

  /* ─── FÓRMULAS ─── */
  const currentFormula = formulas.find((f) => f.id === selectedFormulaId) ?? formulas[0] ?? null;

  const handleNewFormula = () => {
    const id = `new-frm-${Date.now()}`;
    const novo: FormulaRecord = {
      ...createBlankFormula(),
      id,
      codigo: `FRM-CUSTOM-${formulas.length + 1}`,
      isNew: true,
    };
    setFormulas((prev) => [novo, ...prev]);
    setSelectedFormulaId(id);
  };

  const handleChangeFormula = (next: FormulaRecord) => {
    setFormulas((prev) => prev.map((f) => (f.id === next.id ? next : f)));
  };

  const handleSaveFormula = async () => {
    if (!currentFormula) return;
    const parsed = FormulaSchema.safeParse(currentFormula);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? t("Fórmula inválida pela verificação AST."));
      return;
    }

    const isLocalSeed = !currentFormula.isNew && currentFormula.id.startsWith("local-");
    setSaving(true);
    try {
      const res = await fetch("/api/v1/mg/cadastros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_formula",
          id: currentFormula.isNew || isLocalSeed ? undefined : currentFormula.id,
          payload: parsed.data,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: FormulaRecord;
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        toast.error(json.error?.message ?? t("Erro ao salvar fórmula."));
        return;
      }
      const saved = json.data;
      setFormulas((prev) => prev.map((f) => (f.id === currentFormula.id ? saved : f)));
      setSelectedFormulaId(saved.id);
      toast.success(`${t("Fórmula salva:")} ${saved.codigo} (v${saved.versao}).`);
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicateFormula = () => {
    if (!currentFormula) return;
    const id = `new-frm-${Date.now()}`;
    const copy: FormulaRecord = {
      ...currentFormula,
      id,
      codigo: `${currentFormula.codigo}_COPIA`,
      nome: `${currentFormula.nome} (${t("Cópia")})`,
      versao: 1,
      isNew: true,
    };
    setFormulas((prev) => [copy, ...prev]);
    setSelectedFormulaId(id);
    toast.info(t("Cópia da fórmula criada para edição."));
  };

  const handleDeleteFormula = async () => {
    if (!currentFormula) return;
    if (currentFormula.isNew || currentFormula.id.startsWith("local-")) {
      const next = formulas.filter((f) => f.id !== currentFormula.id);
      setFormulas(next);
      setSelectedFormulaId(next[0]?.id ?? null);
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/v1/mg/cadastros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "delete_formula", id: currentFormula.id }),
      });
      const json = (await res.json()) as { ok: boolean; error?: { message?: string } };
      if (!res.ok || !json.ok) {
        toast.error(json.error?.message ?? t("Falha ao inativar fórmula."));
        return;
      }
      toast.success(t("Fórmula inativada com segurança."));
      await loadAll(showInactive);
    } finally {
      setSaving(false);
    }
  };

  /* ─── PRESETS ─── */
  const handleImportSinglePreset = (item: PresetCatalogItem) => {
    if (item.entidade === "maquina") {
      const p = item.payload as Omit<MachineRecord, "id">;
      setDraftMachine((prev) => ({
        ...p,
        id: prev?.id ?? `new-maq-${Date.now()}`,
        isNew: prev ? prev.isNew : true,
      }));
    } else if (item.entidade === "substrato") {
      const p = item.payload as Omit<SubstrateRecord, "id">;
      setDraftSubstrate((prev) => ({
        ...p,
        id: prev?.id ?? `new-sub-${Date.now()}`,
        isNew: prev ? prev.isNew : true,
      }));
    } else {
      const p = item.payload as Omit<FinishRecord, "id">;
      setDraftFinish((prev) => ({
        ...p,
        id: prev?.id ?? `new-acab-${Date.now()}`,
        isNew: prev ? prev.isNew : true,
      }));
    }
    toast.success(`${t("Preset carregado na ficha:")} ${item.nome}`);
  };

  const handleBatchImportToDb = async (entidade: "maquina" | "substrato" | "acabamento") => {
    setImportingBatch(true);
    try {
      const res = await fetch("/api/v1/mg/cadastros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "importar_presets", entidade }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: { insertedCount: number };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok) {
        toast.error(json.error?.message ?? t("Erro ao importar presets para o banco."));
        return;
      }
      toast.success(`${json.data?.insertedCount ?? 0} ${t("registros importados do Catálogo Mestre!")}`);
      await loadAll(showInactive);
    } finally {
      setImportingBatch(false);
    }
  };

  const q = searchQ.trim().toLowerCase();
  const filteredMachines = useMemo(() => {
    return machines.filter((m) => {
      if (!showInactive && !m.ativo) return false;
      if (!q) return true;
      return (
        m.nome.toLowerCase().includes(q) ||
        m.categoria.toLowerCase().includes(q) ||
        (m.fabricante ?? "").toLowerCase().includes(q)
      );
    });
  }, [machines, q, showInactive]);

  const filteredSubstrates = useMemo(() => {
    return substrates.filter((s) => {
      if (!showInactive && !s.ativo) return false;
      if (!q) return true;
      return s.nome.toLowerCase().includes(q) || s.categoria.toLowerCase().includes(q);
    });
  }, [substrates, q, showInactive]);

  const filteredFinishes = useMemo(() => {
    return finishes.filter((f) => {
      if (!showInactive && !f.ativo) return false;
      if (!q) return true;
      return (
        f.nome.toLowerCase().includes(q) ||
        getFinishCategoryLabel(f.categoria).toLowerCase().includes(q)
      );
    });
  }, [finishes, q, showInactive]);

  return (
    <div className="mx-auto max-w-[1520px] space-y-5">
      <div className="flex flex-col gap-3.5">
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs"
          style={{
            backgroundColor: loadError ? "var(--crm-coral-soft)" : "var(--crm-surface)",
            borderColor: loadError ? "var(--crm-coral)" : "var(--crm-border)",
            color: loadError ? "var(--crm-coral-fg)" : "var(--crm-text-muted)",
          }}
        >
          <div className="flex items-center gap-2">
            <Database
              className="h-3.5 w-3.5 shrink-0"
              style={{ color: loadError ? "var(--crm-coral)" : "var(--crm-accent)" }}
            />
            {loading ? (
              <span>{t("Carregando Cadastros Técnicos...")}</span>
            ) : loadError ? (
              <span>{loadError}</span>
            ) : (
              <span>
                <strong style={{ color: "var(--crm-text)" }}>{t("Cadastros Técnicos da Gráfica")}</strong>{" "}
                • {t("Persistidos em PostgreSQL com trilha de auditoria")}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => void loadAll(showInactive)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition hover:opacity-85"
            style={{
              backgroundColor: "var(--crm-surface)",
              borderColor: "var(--crm-border-strong)",
              color: "var(--crm-text)",
            }}
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            {t("Atualizar")}
          </button>
        </div>

        <PillNav<WorkspaceTabId>
          variant="underline"
          ariaLabel={t("Abas de cadastros técnicos")}
          value={activeTab}
          onChange={setTab}
          items={[
            {
              id: "maquinas",
              label: t("Máquinas (9 categorias)"),
              shortLabel: t("Máquinas"),
              icon: <Activity className="h-3.5 w-3.5 shrink-0" />,
              badge: (
                <span
                  className="rounded-md px-1.5 py-0.5 text-[10px]"
                  style={{
                    backgroundColor: activeTab === "maquinas" ? "var(--crm-surface)" : "rgba(0,0,0,0.05)",
                    color: activeTab === "maquinas" ? "var(--crm-accent)" : "var(--crm-text-subtle)",
                  }}
                >
                  ({machines.length})
                </span>
              ),
            },
            {
              id: "substratos",
              label: t("Substratos (6 categorias)"),
              shortLabel: t("Substratos"),
              icon: <Layers className="h-3.5 w-3.5 shrink-0" />,
              badge: (
                <span
                  className="rounded-md px-1.5 py-0.5 text-[10px]"
                  style={{
                    backgroundColor: activeTab === "substratos" ? "var(--crm-surface)" : "rgba(0,0,0,0.05)",
                    color: activeTab === "substratos" ? "var(--crm-accent)" : "var(--crm-text-subtle)",
                  }}
                >
                  ({substrates.length})
                </span>
              ),
            },
            {
              id: "acabamentos",
              label: t("Acabamentos & Processos"),
              shortLabel: t("Acabamentos"),
              icon: <Scissors className="h-3.5 w-3.5 shrink-0" />,
              badge: (
                <span
                  className="rounded-md px-1.5 py-0.5 text-[10px]"
                  style={{
                    backgroundColor: activeTab === "acabamentos" ? "var(--crm-surface)" : "rgba(0,0,0,0.05)",
                    color: activeTab === "acabamentos" ? "var(--crm-accent)" : "var(--crm-text-subtle)",
                  }}
                >
                  ({finishes.length})
                </span>
              ),
            },
            {
              id: "formulas",
              label: t("Fórmulas AST"),
              shortLabel: t("Fórmulas"),
              icon: <FunctionSquare className="h-3.5 w-3.5 shrink-0" />,
              badge: (
                <span
                  className="rounded-md px-1.5 py-0.5 text-[10px]"
                  style={{
                    backgroundColor: activeTab === "formulas" ? "var(--crm-surface)" : "rgba(0,0,0,0.05)",
                    color: activeTab === "formulas" ? "var(--crm-accent)" : "var(--crm-text-subtle)",
                  }}
                >
                  ({formulas.length})
                </span>
              ),
            },
            {
              id: "importar",
              label: t("Importar CSV Zênite"),
              shortLabel: t("Importar CSV"),
              icon: <FileSpreadsheet className="h-3.5 w-3.5 shrink-0" />,
            },
          ]}
        />
      </div>

      {activeTab === "importar" ? (
        <div
          className="rounded-2xl border p-5 shadow-xs"
          style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
        >
          <div className="mb-4">
            <h3 className="text-sm font-bold" style={{ color: "var(--crm-text)" }}>
              {t("Importador de Tabelas Zênite (CSV Legado)")}
            </h3>
            <p className="text-[11px]" style={{ color: "var(--crm-text-subtle)" }}>
              {t("Importa máquinas, substratos, chapas, bobinas e insumos diretamente para a sua empresa com idempotência.")}
            </p>
          </div>
          <ZeniteImporterPanel
            onImported={() => {
              void loadAll(showInactive);
            }}
          />
        </div>
      ) : activeTab === "formulas" ? (
        <TabFormulas
          formulas={formulas}
          selectedId={currentFormula?.id ?? null}
          saving={saving}
          onSelect={setSelectedFormulaId}
          onNew={handleNewFormula}
          onChange={handleChangeFormula}
          onSave={() => void handleSaveFormula()}
          onDuplicate={handleDuplicateFormula}
          onDelete={() => void handleDeleteFormula()}
        />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)]">
          <div
            className="flex flex-col rounded-2xl border p-5 shadow-xs xl:sticky xl:top-20 xl:self-start"
            style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold" style={{ color: "var(--crm-text)" }}>
                  {activeTab === "maquinas"
                    ? t("Parque de Máquinas Cadastrado")
                    : activeTab === "substratos"
                      ? t("Substratos & Materiais por Tipo")
                      : t("Acabamentos & Processos Cadastrados")}
                </h3>
                <p className="text-[11px]" style={{ color: "var(--crm-text-subtle)" }}>
                  {activeTab === "maquinas"
                    ? t("Custo-hora sincronizado automaticamente com o Mapa RKW")
                    : activeTab === "substratos"
                      ? t("Tamanhos dinâmicos de folha, bobina, chapa e ACM/Metalon")
                      : t("Processos vinculados a máquinas, setup e fórmulas AST")}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={importingBatch}
                  onClick={() =>
                    void handleBatchImportToDb(
                      activeTab === "maquinas"
                        ? "maquina"
                        : activeTab === "substratos"
                          ? "substrato"
                          : "acabamento"
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition hover:opacity-85"
                  style={{
                    borderColor: "var(--crm-border-strong)",
                    backgroundColor: "var(--crm-surface-muted)",
                    color: "var(--crm-text)",
                  }}
                  title={t("Importar presets faltantes do Catálogo Mestre para o banco")}
                >
                  <Download className="h-3.5 w-3.5" />
                  {importingBatch ? t("Importando...") : t("Importar Catálogo")}
                </button>

                <button
                  type="button"
                  onClick={
                    activeTab === "maquinas"
                      ? handleNewMachine
                      : activeTab === "substratos"
                        ? handleNewSubstrate
                        : handleNewFinish
                  }
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-xs transition hover:opacity-90"
                  style={{ backgroundColor: "var(--crm-accent)", color: "var(--crm-accent-fg)" }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  {activeTab === "maquinas"
                    ? t("Nova Máquina")
                    : activeTab === "substratos"
                      ? t("Novo Substrato")
                      : t("Novo Processo")}
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <div
                className="flex flex-1 min-w-[200px] items-center gap-2 rounded-lg border px-2.5 py-1.5"
                style={{
                  borderColor: "var(--crm-border-strong)",
                  backgroundColor: "var(--crm-surface-muted)",
                }}
              >
                <Search className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--crm-text-subtle)" }} />
                <input
                  type="text"
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder={t("Filtrar por nome ou categoria...")}
                  className="w-full bg-transparent text-xs outline-hidden"
                  style={{ color: "var(--crm-text)" }}
                />
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px]" style={{ color: "var(--crm-text-muted)" }}>
                <input
                  type="checkbox"
                  checked={showInactive}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setShowInactive(next);
                    void loadAll(next);
                  }}
                  className="accent-[#6344f5]"
                />
                {t("Exibir inativos")}
              </label>
            </div>

            <div className="mt-3 max-h-[calc(100vh-16rem)] overflow-y-auto pr-2">
              {activeTab === "maquinas" && (
                <GroupedListTable
                  items={filteredMachines}
                  groups={MACHINE_FAMILIES.map((f) => ({ id: f.id, shortLabel: f.shortLabel }))}
                  getGroupId={(m) => resolveMachineFamily(m.categoria)}
                  selectedId={draftMachine?.id ?? null}
                  onSelect={(m) => setDraftMachine({ ...m, isNew: false })}
                  emptyTitle={t("Nenhuma máquina encontrada com este filtro (ou catálogo ainda vazio).")}
                  emptyAction={
                    machines.length === 0 ? (
                      <button
                        type="button"
                        disabled={importingBatch}
                        onClick={() => void handleBatchImportToDb("maquina")}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
                        style={{ backgroundColor: "var(--crm-accent)", color: "var(--crm-accent-fg)" }}
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t("Importar 58 Máquinas do Catálogo Mestre")}
                      </button>
                    ) : undefined
                  }
                  columns={[
                    {
                      key: "nome",
                      label: t("EQUIPAMENTO"),
                      render: (m) => (
                        <div className="min-w-0">
                          <div className="truncate font-semibold" style={{ color: "var(--crm-text)" }}>
                            {m.nome}
                          </div>
                          <div className="truncate text-[10px]" style={{ color: "var(--crm-text-subtle)" }}>
                            {m.tipo_alimentacao.replace(/_/g, " ")} • {m.velocidade_nominal} {m.unidade_velocidade}
                          </div>
                        </div>
                      ),
                    },
                    {
                      key: "formato",
                      label: t("FORMATO"),
                      render: (m) => (
                        <span className="whitespace-nowrap font-mono text-[11px] tabular-nums">
                          {m.formato_max_w_mm}×{m.formato_max_h_mm}
                        </span>
                      ),
                    },
                    {
                      key: "pinca",
                      label: t("PINÇA"),
                      render: (m) => (
                        <span className="whitespace-nowrap font-mono text-[11px] tabular-nums">
                          {m.pinca_mm}mm
                        </span>
                      ),
                    },
                    {
                      key: "rkw",
                      label: "RKW/H",
                      align: "right",
                      render: (m) => (
                        <span className="whitespace-nowrap font-mono text-[11px] font-bold tabular-nums">
                          {formatBRL(m.custo_hora_rkw_efetivo)}
                        </span>
                      ),
                    },
                  ]}
                />
              )}

              {activeTab === "substratos" && (
                <GroupedListTable
                  items={filteredSubstrates}
                  groups={SUBSTRATE_FAMILIES.map((f) => ({ id: f.id, shortLabel: f.shortLabel }))}
                  getGroupId={(s) => resolveSubstrateFamily(s.categoria)}
                  selectedId={draftSubstrate?.id ?? null}
                  onSelect={(s) => setDraftSubstrate({ ...s, isNew: false })}
                  emptyTitle={t("Nenhum substrato encontrado.")}
                  emptyAction={
                    substrates.length === 0 ? (
                      <button
                        type="button"
                        disabled={importingBatch}
                        onClick={() => void handleBatchImportToDb("substrato")}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
                        style={{ backgroundColor: "var(--crm-accent)", color: "var(--crm-accent-fg)" }}
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t("Importar 99 Substratos do Catálogo Mestre")}
                      </button>
                    ) : undefined
                  }
                  columns={[
                    {
                      key: "nome",
                      label: t("SUBSTRATO"),
                      render: (s) => (
                        <div className="min-w-0">
                          <div className="truncate font-semibold" style={{ color: "var(--crm-text)" }}>
                            {s.nome}
                          </div>
                          <div className="truncate text-[10px]" style={{ color: "var(--crm-text-subtle)" }}>
                            {s.formato_tipo} • {s.unidade_compra} → {s.unidade_consumo}
                          </div>
                        </div>
                      ),
                    },
                    {
                      key: "dim",
                      label: t("MEDIDA"),
                      render: (s) => (
                        <span className="whitespace-nowrap font-mono text-[11px] tabular-nums">
                          {s.formato_tipo === "bobina"
                            ? `${s.largura_mm}×${Math.round(s.altura_mm / 1000)}m`
                            : `${s.largura_mm}×${s.altura_mm}`}
                        </span>
                      ),
                    },
                    {
                      key: "gram",
                      label: "ESP/GR",
                      render: (s) => (
                        <span className="whitespace-nowrap font-mono text-[11px] tabular-nums">
                          {s.gramatura_g ? `${s.gramatura_g}g` : s.espessura_mm ? `${s.espessura_mm}mm` : "—"}
                        </span>
                      ),
                    },
                    {
                      key: "custo",
                      label: t("CUSTO"),
                      align: "right",
                      render: (s) => (
                        <span className="whitespace-nowrap font-mono text-[11px] font-bold tabular-nums">
                          {formatBRL(s.custo_unitario)}
                        </span>
                      ),
                    },
                  ]}
                />
              )}

              {activeTab === "acabamentos" && (
                <GroupedListTable
                  items={filteredFinishes}
                  groups={Object.entries(FINISH_CATEGORY_LABELS).map(([id, label]) => ({
                    id,
                    shortLabel: label,
                  }))}
                  getGroupId={(f) => f.categoria}
                  selectedId={draftFinish?.id ?? null}
                  onSelect={(f) => setDraftFinish({ ...f, isNew: false })}
                  emptyTitle={t("Nenhum acabamento encontrado.")}
                  emptyAction={
                    finishes.length === 0 ? (
                      <button
                        type="button"
                        disabled={importingBatch}
                        onClick={() => void handleBatchImportToDb("acabamento")}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
                        style={{ backgroundColor: "var(--crm-accent)", color: "var(--crm-accent-fg)" }}
                      >
                        <Download className="h-3.5 w-3.5" />
                        {t("Importar 72 Acabamentos do Catálogo Mestre")}
                      </button>
                    ) : undefined
                  }
                  columns={[
                    {
                      key: "nome",
                      label: t("PROCESSO"),
                      render: (f) => (
                        <div className="min-w-0">
                          <div className="truncate font-semibold" style={{ color: "var(--crm-text)" }}>
                            {f.nome}
                          </div>
                          <div className="truncate text-[10px]" style={{ color: "var(--crm-text-subtle)" }}>
                            {f.tipo_aplicacao.replace(/_/g, " ")} • {formatBRL(f.custo_insumo_unitario)}
                          </div>
                        </div>
                      ),
                    },
                    {
                      key: "unidade",
                      label: t("UNID."),
                      render: (f) => (
                        <span className="whitespace-nowrap font-mono text-[11px]">
                          {f.unidade_calculo}
                        </span>
                      ),
                    },
                    {
                      key: "velocidade",
                      label: "VEL./H",
                      render: (f) => (
                        <span className="whitespace-nowrap font-mono text-[11px] tabular-nums">
                          {f.velocidade_hora.toLocaleString("pt-BR")}
                        </span>
                      ),
                    },
                    {
                      key: "custo",
                      label: "RKW/H",
                      align: "right",
                      render: (f) => (
                        <span className="whitespace-nowrap font-mono text-[11px] font-bold tabular-nums">
                          {formatBRL(f.custo_hora_rkw)}
                        </span>
                      ),
                    },
                  ]}
                />
              )}
            </div>
          </div>

          <div
            className="rounded-2xl border p-5 sm:p-6 shadow-xs"
            style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
          >
            {activeTab === "maquinas" &&
              (draftMachine ? (
                <FichaMaquina
                  machine={draftMachine}
                  presets={presets.maquina}
                  centrosRkw={centrosRkw}
                  saving={saving}
                  onChange={setDraftMachine}
                  onSave={() => void handleSaveMachine()}
                  onDuplicate={handleDuplicateMachine}
                  onDelete={() => void handleDeleteMachine()}
                  onImportPreset={handleImportSinglePreset}
                  onOpenPresetModal={() => setPresetModalOpen(true)}
                />
              ) : (
                <EmptyState
                  label={t("Selecione uma máquina na lista ou clique em + Nova Máquina.")}
                  onNew={handleNewMachine}
                  newLabel={t("Nova Máquina")}
                />
              ))}

            {activeTab === "substratos" &&
              (draftSubstrate ? (
                <FichaSubstrato
                  substrate={draftSubstrate}
                  presets={presets.substrato}
                  saving={saving}
                  onChange={setDraftSubstrate}
                  onSave={() => void handleSaveSubstrate()}
                  onDuplicate={handleDuplicateSubstrate}
                  onDelete={() => void handleDeleteSubstrate()}
                  onImportPreset={handleImportSinglePreset}
                  onOpenPresetModal={() => setPresetModalOpen(true)}
                />
              ) : (
                <EmptyState
                  label={t("Selecione um substrato na lista ou clique em + Novo Substrato.")}
                  onNew={handleNewSubstrate}
                  newLabel={t("Novo Substrato")}
                />
              ))}

            {activeTab === "acabamentos" &&
              (draftFinish ? (
                <FichaAcabamento
                  finish={draftFinish}
                  presets={presets.acabamento}
                  machines={machines}
                  formulas={formulas}
                  saving={saving}
                  onChange={setDraftFinish}
                  onSave={() => void handleSaveFinish()}
                  onDuplicate={handleDuplicateFinish}
                  onDelete={() => void handleDeleteFinish()}
                  onImportPreset={handleImportSinglePreset}
                  onOpenPresetModal={() => setPresetModalOpen(true)}
                />
              ) : (
                <EmptyState
                  label={t("Selecione um acabamento na lista ou clique em + Novo Processo.")}
                  onNew={handleNewFinish}
                  newLabel={t("Novo Processo")}
                />
              ))}
          </div>
        </div>
      )}

      {presetModalOpen && (
        <PresetPickerModal
          title={
            activeTab === "maquinas"
              ? t("Catálogo Mestre — 58 Máquinas (100% Editáveis)")
              : activeTab === "substratos"
                ? t("Catálogo Mestre — 99 Substratos (100% Editáveis)")
                : t("Catálogo Mestre — 72 Acabamentos (100% Editáveis)")
          }
          presets={
            activeTab === "maquinas"
              ? presets.maquina
              : activeTab === "substratos"
                ? presets.substrato
                : presets.acabamento
          }
          families={
            activeTab === "maquinas"
              ? MACHINE_FAMILIES.map((f) => ({ id: f.id, label: f.shortLabel }))
              : activeTab === "substratos"
                ? SUBSTRATE_FAMILIES.map((f) => ({ id: f.id, label: f.shortLabel }))
                : Object.entries(FINISH_CATEGORY_LABELS).map(([id, label]) => ({ id, label }))
          }
          initialFamily={
            activeTab === "maquinas" && draftMachine
              ? resolveMachineFamily(draftMachine.categoria)
              : activeTab === "substratos" && draftSubstrate
                ? resolveSubstrateFamily(draftSubstrate.categoria)
                : activeTab === "acabamentos" && draftFinish
                  ? draftFinish.categoria
                  : undefined
          }
          currentCodigo={
            activeTab === "maquinas"
              ? draftMachine?.preset_origem_codigo
              : activeTab === "substratos"
                ? draftSubstrate?.preset_origem_codigo
                : draftFinish?.preset_origem_codigo
          }
          onClose={() => setPresetModalOpen(false)}
          onSelect={handleImportSinglePreset}
        />
      )}
    </div>
  );
}

function EmptyState({
  label,
  onNew,
  newLabel,
}: {
  label: string;
  onNew: () => void;
  newLabel: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-20 text-center">
      <Activity className="h-8 w-8" style={{ color: "var(--crm-text-subtle)" }} />
      <p className="text-xs" style={{ color: "var(--crm-text-muted)" }}>
        {label}
      </p>
      <button
        type="button"
        onClick={onNew}
        className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
        style={{ backgroundColor: "var(--crm-accent)", color: "var(--crm-accent-fg)" }}
      >
        <Plus className="h-3.5 w-3.5" />
        {newLabel}
      </button>
    </div>
  );
}

export function CadastrosWorkspaceView() {
  const t = useT();
  return (
    <Suspense
      fallback={
        <div className="flex items-center justify-center py-20">
          <div className="animate-pulse text-sm" style={{ color: "var(--crm-text-muted)" }}>
            {t("Carregando Cadastros Técnicos...")}
          </div>
        </div>
      }
    >
      <CadastrosWorkspaceInner />
    </Suspense>
  );
}
