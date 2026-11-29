"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  FileSpreadsheet,
  Layers,
  PackageCheck,
  Printer,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { ZeniteImporterPanel } from "@/components/metrikgraf/importador/ZeniteImporterPanel";
import { PillNav } from "@/components/metrikgraf/ui/MotionPrimitives";
import { useT } from "@/hooks/i18n/useT";
import { resolveMachineFamily, resolveSubstrateFamily } from "@/lib/metrikgraf/catalog/categories";
import {
  MG_PRESETS_MAQUINAS,
  MG_PRESETS_PRODUTOS,
  MG_PRESETS_SUBSTRATOS,
} from "@/lib/metrikgraf/presets/catalogData";

type WizardStep = 1 | 2 | 3 | 4;

interface EmpresaFormState {
  nomeFantasia: string;
  razaoSocial: string;
  cnpj: string;
  inscricaoEstadual: string;
  inscricaoMunicipal: string;
  cnae: string;
  regimeTributario: "simples_nacional" | "mei" | "lucro_presumido" | "lucro_real";
  cep: string;
  cidade: string;
  uf: string;
  emailComercial: string;
  fiscalProvedor: "sefaz_a1_direto" | "focus_nfe" | "plugnotas";
  boletoProvedor: "boleto_homologacao_local" | "asaas" | "cora" | "banco_inter" | "efi";
}

const DEFAULT_EMPRESA_FORM: EmpresaFormState = {
  nomeFantasia: "",
  razaoSocial: "",
  cnpj: "",
  inscricaoEstadual: "",
  inscricaoMunicipal: "",
  cnae: "",
  regimeTributario: "simples_nacional",
  cep: "",
  cidade: "",
  uf: "DF",
  emailComercial: "",
  fiscalProvedor: "sefaz_a1_direto",
  boletoProvedor: "boleto_homologacao_local",
};

interface OnboardingStatusPayload {
  onboardingConcluido: boolean;
  empresa: Partial<EmpresaFormState>;
  contagens: {
    maquinas: number;
    substratos: number;
    acabamentos: number;
    produtosGraficos: number;
  };
}

export function OnboardingGraficaView() {
  const t = useT();
  const router = useRouter();

  const [step, setStep] = useState<WizardStep>(1);
  const [submitting, setSubmitting] = useState(false);
  const [empresa, setEmpresa] = useState<EmpresaFormState>(DEFAULT_EMPRESA_FORM);
  const [contagens, setContagens] = useState<OnboardingStatusPayload["contagens"] | null>(null);
  const [alreadyDone, setAlreadyDone] = useState(false);
  const [importAllFinishes, setImportAllFinishes] = useState(true);
  const [seedRkwModel, setSeedRkwModel] = useState(true);

  const [selectedMachines, setSelectedMachines] = useState<string[]>(() =>
    MG_PRESETS_MAQUINAS.slice(0, 6).map((m) => m.codigo)
  );
  const [selectedSubstrates, setSelectedSubstrates] = useState<string[]>(() =>
    MG_PRESETS_SUBSTRATOS.slice(0, 14).map((s) => s.codigo)
  );
  const [selectedProdutos, setSelectedProdutos] = useState<string[]>(() =>
    MG_PRESETS_PRODUTOS.map((p) => p.codigo)
  );

  useEffect(() => {
    let active = true;
    fetch("/api/v1/mg/onboarding", { cache: "no-store" })
      .then(async (res) => {
        const json = (await res.json()) as { ok: boolean; data?: OnboardingStatusPayload };
        if (!active || !res.ok || !json.ok || !json.data) return;
        setAlreadyDone(Boolean(json.data.onboardingConcluido));
        setContagens(json.data.contagens);
        setEmpresa((prev) => ({
          ...prev,
          nomeFantasia: json.data!.empresa.nomeFantasia ?? prev.nomeFantasia,
          razaoSocial: json.data!.empresa.razaoSocial ?? prev.razaoSocial,
          cnpj: json.data!.empresa.cnpj ?? prev.cnpj,
          inscricaoEstadual: json.data!.empresa.inscricaoEstadual ?? prev.inscricaoEstadual,
          inscricaoMunicipal: json.data!.empresa.inscricaoMunicipal ?? prev.inscricaoMunicipal,
          cnae: json.data!.empresa.cnae ?? prev.cnae,
          regimeTributario: json.data!.empresa.regimeTributario ?? prev.regimeTributario,
          cep: json.data!.empresa.cep ?? prev.cep,
          cidade: json.data!.empresa.cidade ?? prev.cidade,
          uf: json.data!.empresa.uf ?? prev.uf,
          emailComercial: json.data!.empresa.emailComercial ?? prev.emailComercial,
          fiscalProvedor: json.data!.empresa.fiscalProvedor ?? prev.fiscalProvedor,
          boletoProvedor: json.data!.empresa.boletoProvedor ?? prev.boletoProvedor,
        }));
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, []);

  const toggleIn = (arr: string[], code: string, set: (next: string[]) => void) => {
    set(arr.includes(code) ? arr.filter((x) => x !== code) : [...arr, code]);
  };

  const applyPresetProfile = (perfil: "rapida" | "cv" | "completa") => {
    if (perfil === "rapida") {
      setSelectedMachines(
        MG_PRESETS_MAQUINAS.filter((m) =>
          ["digital_folha", "guilhotina_dobradeira", "laminadora"].includes(
            resolveMachineFamily(m.categoria)
          )
        ).map((m) => m.codigo)
      );
      setSelectedSubstrates(
        MG_PRESETS_SUBSTRATOS.filter((s) => resolveSubstrateFamily(s.categoria) === "papeis")
          .slice(0, 18)
          .map((s) => s.codigo)
      );
      setSelectedProdutos(
        MG_PRESETS_PRODUTOS.filter(
          (p) => !p.nome.includes("Fachada") && !p.nome.includes("Cavalete")
        ).map((p) => p.codigo)
      );
    } else if (perfil === "cv") {
      setSelectedMachines(
        MG_PRESETS_MAQUINAS.filter((m) =>
          ["grande_formato", "router_cnc", "laser", "plotter_recorte"].includes(
            resolveMachineFamily(m.categoria)
          )
        ).map((m) => m.codigo)
      );
      setSelectedSubstrates(
        MG_PRESETS_SUBSTRATOS.filter((s) => resolveSubstrateFamily(s.categoria) !== "papeis")
          .slice(0, 24)
          .map((s) => s.codigo)
      );
      setSelectedProdutos(
        MG_PRESETS_PRODUTOS.filter((p) =>
          ["Banner", "Adesivo", "Placa", "Fachada", "Cavalete"].some((k) => p.nome.includes(k))
        ).map((p) => p.codigo)
      );
    } else {
      setSelectedMachines(MG_PRESETS_MAQUINAS.slice(0, 18).map((m) => m.codigo));
      setSelectedSubstrates(MG_PRESETS_SUBSTRATOS.slice(0, 35).map((s) => s.codigo));
      setSelectedProdutos(MG_PRESETS_PRODUTOS.map((p) => p.codigo));
    }
  };

  const stepItems = useMemo(
    () => [
      { id: "1", label: t("1. Empresa, Fiscal & Cobrança") },
      {
        id: "2",
        label: `2. ${t("Máquinas")} (${selectedMachines.length}) & ${t("Substratos")} (${selectedSubstrates.length})`,
      },
      {
        id: "3",
        label: `3. ${t("Produtos Técnicos")} (${selectedProdutos.length}/${MG_PRESETS_PRODUTOS.length})`,
      },
      { id: "4", label: t("4. Importar CSV (Zênite / Outro)") },
    ],
    [t, selectedMachines.length, selectedSubstrates.length, selectedProdutos.length]
  );

  const handleFinishCleanSetup = async () => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/v1/mg/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "wizard",
          markCompleted: true,
          empresa,
          selectedMachineCodes: selectedMachines,
          selectedSubstrateCodes: selectedSubstrates,
          importAllFinishes,
          selectedProductCodes: selectedProdutos,
          seedRkwModel,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        data?: {
          machinesImported: number;
          substratesImported: number;
          finishesImported: number;
          productsImported: number;
          rkwSeeded: boolean;
        };
        error?: { message?: string };
      };
      if (!res.ok || !json.ok || !json.data) {
        toast.error(json.error?.message ?? t("Erro ao concluir setup inicial da Gráfica."));
        return;
      }
      const d = json.data;
      toast.success(
        `${t("Gráfica configurada:")} ${d.machinesImported} ${t("máquina(s)")}, ${d.substratesImported} ${t("substrato(s)")}, ${d.finishesImported} ${t("acabamento(s)")} ${t("e")} ${d.productsImported} ${t("produto(s)")}.`
      );
      router.push("/app/orcamentos");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSkipForNow = async () => {
    await fetch("/api/v1/mg/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "skip" }),
    }).catch(() => null);
    router.push("/app/orcamentos");
  };

  return (
    <div className="mx-auto max-w-[1180px] space-y-5">
      <div
        className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5"
        style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
      >
        <div>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase tracking-wider"
            style={{ backgroundColor: "var(--crm-accent-soft)", color: "var(--crm-accent)" }}
          >
            <Sparkles className="h-3 w-3" /> {t("Implantação Limpa • Módulo Gráfica")}
          </span>
          <h1 className="mt-1.5 text-xl font-extrabold tracking-tight">
            {t("Boas-Vindas Gráfica — Configuração Inicial da Sua Empresa")}
          </h1>
          <p className="mt-0.5 text-xs" style={{ color: "var(--crm-text-muted)" }}>
            {t("Escolha seu parque de máquinas, substratos, serviços pré-configurados, modelo RKW ou importe suas tabelas CSV do Zênite.")}
          </p>
          {contagens && (
            <p className="mt-1 text-[11px]" style={{ color: "var(--crm-text-subtle)" }}>
              {alreadyDone ? t("Status: Implantação concluída") : t("Status atual no banco:")}{" "}
              • {contagens.maquinas} {t("máquinas")} • {contagens.substratos} {t("substratos")} •{" "}
              {contagens.acabamentos} {t("acabamentos")} • {contagens.produtosGraficos} {t("produtos técnicos")}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleSkipForNow()}
            className="rounded-lg border px-3 py-2 text-xs font-semibold"
            style={{ borderColor: "var(--crm-border-strong)", color: "var(--crm-text-muted)" }}
          >
            {t("Pular e configurar depois")}
          </button>
        </div>
      </div>

      <PillNav
        value={String(step)}
        onChange={(v) => setStep(Number(v) as WizardStep)}
        className="w-full justify-start overflow-x-auto"
        items={stepItems}
      />

      {step === 1 && (
        <div
          className="grid grid-cols-1 gap-5 rounded-2xl border p-5 lg:grid-cols-2"
          style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
        >
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold">
              <Building2 className="h-4 w-4" style={{ color: "var(--crm-accent)" }} />
              {t("Identidade da Gráfica / Comunicação Visual")}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-[11px] font-semibold">
                {t("Nome Fantasia")}
                <input
                  value={empresa.nomeFantasia}
                  onChange={(e) => setEmpresa({ ...empresa, nomeFantasia: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border px-2.5 text-xs outline-hidden"
                  style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border-strong)" }}
                />
              </label>
              <label className="block text-[11px] font-semibold">
                {t("Razão Social")}
                <input
                  value={empresa.razaoSocial}
                  onChange={(e) => setEmpresa({ ...empresa, razaoSocial: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border px-2.5 text-xs outline-hidden"
                  style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border-strong)" }}
                />
              </label>
              <label className="block text-[11px] font-semibold">
                CNPJ
                <input
                  placeholder="00.000.000/0001-00"
                  value={empresa.cnpj}
                  onChange={(e) => setEmpresa({ ...empresa, cnpj: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border px-2.5 text-xs font-mono outline-hidden"
                  style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border-strong)" }}
                />
              </label>
              <label className="block text-[11px] font-semibold">
                {t("Inscrição Municipal")}
                <input
                  value={empresa.inscricaoMunicipal}
                  onChange={(e) => setEmpresa({ ...empresa, inscricaoMunicipal: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border px-2.5 text-xs font-mono outline-hidden"
                  style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border-strong)" }}
                />
              </label>
              <label className="block text-[11px] font-semibold">
                {t("UF / Estado Sefaz")}
                <input
                  maxLength={2}
                  value={empresa.uf}
                  onChange={(e) => setEmpresa({ ...empresa, uf: e.target.value.toUpperCase() })}
                  className="mt-1 h-9 w-full rounded-lg border px-2.5 text-xs font-mono uppercase outline-hidden"
                  style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border-strong)" }}
                />
              </label>
              <label className="block text-[11px] font-semibold">
                {t("Regime Tributário")}
                <select
                  value={empresa.regimeTributario}
                  onChange={(e) =>
                    setEmpresa({
                      ...empresa,
                      regimeTributario: e.target.value as EmpresaFormState["regimeTributario"],
                    })
                  }
                  className="mt-1 h-9 w-full rounded-lg border px-2 text-xs outline-hidden"
                  style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border-strong)" }}
                >
                  <option value="simples_nacional">Simples Nacional</option>
                  <option value="mei">MEI</option>
                  <option value="lucro_presumido">{t("Lucro Presumido")}</option>
                  <option value="lucro_real">{t("Lucro Real")}</option>
                </select>
              </label>
              <label className="block text-[11px] font-semibold">
                {t("Cidade")}
                <input
                  value={empresa.cidade}
                  onChange={(e) => setEmpresa({ ...empresa, cidade: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border px-2.5 text-xs outline-hidden"
                  style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border-strong)" }}
                />
              </label>
              <label className="block text-[11px] font-semibold">
                {t("CEP")}
                <input
                  value={empresa.cep}
                  onChange={(e) => setEmpresa({ ...empresa, cep: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border px-2.5 text-xs font-mono outline-hidden"
                  style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border-strong)" }}
                />
              </label>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-bold">
              <FileSpreadsheet className="h-4 w-4" style={{ color: "var(--crm-accent)" }} />
              {t("Emissão Fiscal & Cobrança Bancária Padrão")}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block text-[11px] font-semibold">
                {t("Provedor Fiscal Padrão (NF-e / NFS-e)")}
                <select
                  value={empresa.fiscalProvedor}
                  onChange={(e) =>
                    setEmpresa({
                      ...empresa,
                      fiscalProvedor: e.target.value as EmpresaFormState["fiscalProvedor"],
                    })
                  }
                  className="mt-1 h-9 w-full rounded-lg border px-2 text-xs outline-hidden"
                  style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border-strong)" }}
                >
                  <option value="sefaz_a1_direto">{t("Sefaz Direto c/ Certificado A1 (Padrão Local)")}</option>
                  <option value="focus_nfe">{t("Focus NFe API (NF-e + NFS-e Prefeituras)")}</option>
                  <option value="plugnotas">PlugNotas API (NF-e + NFS-e)</option>
                </select>
              </label>

              <label className="block text-[11px] font-semibold">
                {t("Provedor de Boleto / Pix Cobrança")}
                <select
                  value={empresa.boletoProvedor}
                  onChange={(e) =>
                    setEmpresa({
                      ...empresa,
                      boletoProvedor: e.target.value as EmpresaFormState["boletoProvedor"],
                    })
                  }
                  className="mt-1 h-9 w-full rounded-lg border px-2 text-xs outline-hidden"
                  style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border-strong)" }}
                >
                  <option value="boleto_homologacao_local">{t("Homologação Local FEBRABAN + Pix")}</option>
                  <option value="asaas">{t("Asaas API (Boleto + Pix + Baixa Auto)")}</option>
                  <option value="cora">Banco Cora SCD (OAuth2 + mTLS)</option>
                  <option value="banco_inter">Banco Inter PJ (OAuth2 + mTLS)</option>
                  <option value="efi">{t("Efí Pay / Gerencianet")}</option>
                </select>
              </label>

              <label className="block text-[11px] font-semibold">
                {t("E-mail Comercial")}
                <input
                  value={empresa.emailComercial}
                  onChange={(e) => setEmpresa({ ...empresa, emailComercial: e.target.value })}
                  placeholder="orcamentos@grafica.com.br"
                  className="mt-1 h-9 w-full rounded-lg border px-2.5 text-xs outline-hidden"
                  style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border-strong)" }}
                />
              </label>
              <label className="block text-[11px] font-semibold">
                {t("CNAE Principal")}
                <input
                  value={empresa.cnae}
                  onChange={(e) => setEmpresa({ ...empresa, cnae: e.target.value })}
                  placeholder="1813-0/99"
                  className="mt-1 h-9 w-full rounded-lg border px-2.5 text-xs font-mono outline-hidden"
                  style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border-strong)" }}
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {step === 2 && (
        <div
          className="space-y-4 rounded-2xl border p-5"
          style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold">{t("Escolha suas Máquinas e Substratos Pré-Configurados")}</h3>
              <p className="text-xs" style={{ color: "var(--crm-text-muted)" }}>
                {t("Selecione apenas o que sua empresa opera (ou use um perfil rápido). O custo-hora de referência já permite orçar no dia 1.")}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => applyPresetProfile("rapida")}
                className="rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold"
                style={{ borderColor: "var(--crm-border-strong)", backgroundColor: "var(--crm-surface-muted)" }}
              >
                {t("Perfil Gráfica Rápida")}
              </button>
              <button
                type="button"
                onClick={() => applyPresetProfile("cv")}
                className="rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold"
                style={{ borderColor: "var(--crm-border-strong)", backgroundColor: "var(--crm-surface-muted)" }}
              >
                {t("Perfil Comunicação Visual")}
              </button>
              <button
                type="button"
                onClick={() => applyPresetProfile("completa")}
                className="rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold"
                style={{ borderColor: "var(--crm-accent)", color: "var(--crm-accent)" }}
              >
                {t("Perfil Misto Completo")}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="space-y-2 rounded-xl border p-3" style={{ borderColor: "var(--crm-border)" }}>
              <div className="flex items-center gap-2 text-xs font-bold">
                <Printer className="h-3.5 w-3.5" style={{ color: "var(--crm-accent)" }} />
                {t("Máquinas")} ({selectedMachines.length} / {MG_PRESETS_MAQUINAS.length})
              </div>
              <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
                {MG_PRESETS_MAQUINAS.map((m) => (
                  <label
                    key={m.codigo}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--crm-surface-muted)]"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <input
                        type="checkbox"
                        checked={selectedMachines.includes(m.codigo)}
                        onChange={() => toggleIn(selectedMachines, m.codigo, setSelectedMachines)}
                      />
                      <span className="truncate font-medium">{m.nome}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10.5px]" style={{ color: "var(--crm-text-subtle)" }}>
                      {m.velocidade_nominal} {m.unidade_velocidade}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2 rounded-xl border p-3" style={{ borderColor: "var(--crm-border)" }}>
              <div className="flex items-center gap-2 text-xs font-bold">
                <Layers className="h-3.5 w-3.5" style={{ color: "var(--crm-accent)" }} />
                {t("Substratos & Chapas/Bobinas")} ({selectedSubstrates.length} / {MG_PRESETS_SUBSTRATOS.length})
              </div>
              <div className="max-h-72 space-y-1 overflow-y-auto pr-1">
                {MG_PRESETS_SUBSTRATOS.map((s) => (
                  <label
                    key={s.codigo}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-[var(--crm-surface-muted)]"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <input
                        type="checkbox"
                        checked={selectedSubstrates.includes(s.codigo)}
                        onChange={() => toggleIn(selectedSubstrates, s.codigo, setSelectedSubstrates)}
                      />
                      <span className="truncate font-medium">{s.nome}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[10.5px]" style={{ color: "var(--crm-text-subtle)" }}>
                      {s.formato_tipo}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-xs font-semibold"
              style={{ borderColor: "var(--crm-border)", backgroundColor: "var(--crm-surface-muted)" }}
            >
              <input
                type="checkbox"
                checked={importAllFinishes}
                onChange={(e) => setImportAllFinishes(e.target.checked)}
              />
              {t("Importar catálogo completo de acabamentos padrão (72 processos)")}
            </label>
            <label
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border p-3 text-xs font-semibold"
              style={{ borderColor: "var(--crm-border)", backgroundColor: "var(--crm-surface-muted)" }}
            >
              <input
                type="checkbox"
                checked={seedRkwModel}
                onChange={(e) => setSeedRkwModel(e.target.checked)}
              />
              {t("Inicializar Mapa RKW com estrutura modelo (5 centros + 10 despesas)")}
            </label>
          </div>
        </div>
      )}

      {step === 3 && (
        <div
          className="space-y-3 rounded-2xl border p-5"
          style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
        >
          <div className="flex items-center justify-between">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold">
                <PackageCheck className="h-4 w-4" style={{ color: "var(--crm-accent)" }} />
                {t("15 Produtos & Serviços Comuns Pré-Configurados")}
              </h3>
              <p className="text-xs" style={{ color: "var(--crm-text-muted)" }}>
                {t("Já trazem medidas padrão, sangria correta (ex.: Banner 50 mm), NCM/CFOP e acabamentos sugeridos no Catálogo.")}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                setSelectedProdutos(
                  selectedProdutos.length === MG_PRESETS_PRODUTOS.length
                    ? []
                    : MG_PRESETS_PRODUTOS.map((p) => p.codigo)
                )
              }
              className="rounded-lg border px-2.5 py-1 text-xs font-semibold"
              style={{ borderColor: "var(--crm-border-strong)" }}
            >
              {selectedProdutos.length === MG_PRESETS_PRODUTOS.length
                ? t("Desmarcar Todos")
                : t("Marcar Todos")}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {MG_PRESETS_PRODUTOS.map((p) => {
              const checked = selectedProdutos.includes(p.codigo);
              return (
                <label
                  key={p.codigo}
                  className="flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-xs transition"
                  style={{
                    borderColor: checked ? "var(--crm-accent)" : "var(--crm-border)",
                    backgroundColor: checked ? "var(--crm-accent-soft)" : "var(--crm-surface-muted)",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleIn(selectedProdutos, p.codigo, setSelectedProdutos)}
                    className="mt-0.5"
                  />
                  <div className="min-w-0">
                    <div className="font-bold leading-snug">{p.nome}</div>
                    <div className="mt-1 text-[10.5px]" style={{ color: "var(--crm-text-muted)" }}>
                      {t("Sangria:")} {p.sangria_padrao_mm}mm • NCM {p.ncm_padrao ?? "49111090"}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {step === 4 && (
        <div
          className="rounded-2xl border p-5"
          style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
        >
          <h3 className="mb-3 text-sm font-bold">
            {t("Importar Tabelas de Outro Sistema (CSV Zênite / Sem Valores)")}
          </h3>
          <ZeniteImporterPanel />
        </div>
      )}

      <div className="flex items-center justify-between">
        <button
          type="button"
          disabled={step === 1}
          onClick={() => setStep((s) => Math.max(1, s - 1) as WizardStep)}
          className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold disabled:opacity-40"
          style={{ borderColor: "var(--crm-border-strong)", backgroundColor: "var(--crm-surface)" }}
        >
          <ArrowLeft className="h-3.5 w-3.5" /> {t("Etapa Anterior")}
        </button>

        <div className="flex gap-2">
          {step < 4 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(4, s + 1) as WizardStep)}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold"
              style={{ backgroundColor: "var(--crm-accent)", color: "var(--crm-accent-fg)" }}
            >
              {t("Próxima Etapa")} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleFinishCleanSetup()}
              className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold disabled:opacity-60"
              style={{ backgroundColor: "var(--crm-accent)", color: "var(--crm-accent-fg)" }}
            >
              <Check className="h-4 w-4" />
              {submitting ? t("Configurando...") : t("Concluir Implantação e Abrir Orçamentos")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
