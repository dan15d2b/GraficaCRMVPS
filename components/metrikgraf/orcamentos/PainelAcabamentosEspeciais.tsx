"use client";

import React, { useState } from "react";
import {
  Layers,
  Sparkles,
  Scissors,
  BookOpen,
  StickyNote,
  Ruler,
  ShieldCheck,
  Check,
  Info,
  Wrench,
  FileText,
} from "lucide-react";
import { NumericInput } from "@/components/metrikgraf/ui/NumericInput";
import { useT } from "@/hooks/i18n/useT";
import { formatBRL } from "@/lib/metrikgraf/format";
import type {
  BannerConfig,
  LonaIlhosConfig,
  FitaDuplaFaceConfig,
  AdesivoConfig,
  EditorialConfig,
} from "@/lib/metrikgraf/validators/orcamentos";

interface PainelAcabamentosEspeciaisProps {
  larguraCm: number;
  alturaCm: number;
  quantidade: number;
  bannerConfig?: BannerConfig;
  lonaIlhosConfig?: LonaIlhosConfig;
  fitaDuplaFaceConfig?: FitaDuplaFaceConfig;
  adesivoConfig?: AdesivoConfig;
  editorialConfig?: EditorialConfig;
  onChangeBannerConfig: (patch: Partial<BannerConfig>) => void;
  onChangeLonaConfig: (patch: Partial<LonaIlhosConfig>) => void;
  onChangeFitaConfig: (patch: Partial<FitaDuplaFaceConfig>) => void;
  onChangeAdesivoConfig: (patch: Partial<AdesivoConfig>) => void;
  onChangeEditorialConfig: (patch: Partial<EditorialConfig>) => void;
  onApplyQuickDimensions: (w: number, h: number) => void;
  podeVerCustos?: boolean;
  /** Quando definido, mostra somente o painel contextual deste tipo de orçamento (sem poluir com 5 abas soltas). */
  allowedTab?: TabAcabamento | null;
}

type TabAcabamento = "banner" | "lona" | "fita" | "adesivo" | "editorial";

export function PainelAcabamentosEspeciais({
  larguraCm,
  alturaCm,
  quantidade,
  bannerConfig,
  lonaIlhosConfig,
  fitaDuplaFaceConfig,
  adesivoConfig,
  editorialConfig,
  onChangeBannerConfig,
  onChangeLonaConfig,
  onChangeFitaConfig,
  onChangeAdesivoConfig,
  onChangeEditorialConfig,
  onApplyQuickDimensions,
  podeVerCustos = true,
  allowedTab,
}: PainelAcabamentosEspeciaisProps) {
  const t = useT();
  const [showAllTabs, setShowAllTabs] = useState(false);

  // Determinar aba ativa inicial conforme configurações habilitadas
  const [manualTab, setManualTab] = useState<TabAcabamento>(() => {
    if (allowedTab) return allowedTab;
    if (editorialConfig?.enabled) return "editorial";
    if (adesivoConfig?.enabled) return "adesivo";
    if (fitaDuplaFaceConfig?.enabled) return "fita";
    if (lonaIlhosConfig?.enabled) return "lona";
    return "banner";
  });

  const activeTab: TabAcabamento = !showAllTabs && allowedTab ? allowedTab : manualTab;
  const setActiveTab = (tab: TabAcabamento) => setManualTab(tab);

  const qty = Math.max(1, quantidade);

  /* ── 1. BANNER ── */
  const bCfg: BannerConfig = bannerConfig ?? {
    enabled: true,
    tipoBolsa: "cima_baixo",
    sobraBolsaCm: 10,
    incluirBastao: true,
    tipoBastao: "madeira",
    custoBastaoMetro: 1.2,
    incluirCordao: true,
    custoCordaoMetro: 0.4,
    incluirPonteiras: true,
    custoPonteiraPar: 0.8,
  };

  let ladoBastaoCm = larguraCm;
  if (bCfg.tipoBolsa === "laterais") ladoBastaoCm = alturaCm;
  else if (bCfg.tipoBolsa === "lado_maior") ladoBastaoCm = Math.max(larguraCm, alturaCm);
  else if (bCfg.tipoBolsa === "lado_menor") ladoBastaoCm = Math.min(larguraCm, alturaCm);

  const bastaoComprimentoCm = ladoBastaoCm + 4; // 2cm de folga em cada ponta
  const bastaoMetrosPorPeca = (bastaoComprimentoCm * 2) / 100;
  const bastaoTotalMetros = bastaoMetrosPorPeca * qty;
  const custoBastaoTotal = bCfg.incluirBastao ? bastaoTotalMetros * bCfg.custoBastaoMetro : 0;

  const ponteirasParesPorPeca = 2; // 2 pares = 4 pontas
  const custoPonteirasTotal = bCfg.incluirPonteiras ? ponteirasParesPorPeca * bCfg.custoPonteiraPar * qty : 0;

  const cordaoMetrosPorPeca = (ladoBastaoCm + 50) / 100;
  const cordaoTotalMetros = cordaoMetrosPorPeca * qty;
  const custoCordaoTotal = bCfg.incluirCordao ? cordaoTotalMetros * bCfg.custoCordaoMetro : 0;
  const custoTotalBanner = custoBastaoTotal + custoPonteirasTotal + custoCordaoTotal;

  /* ── 2. LONA COM ILHÓS ── */
  const lCfg: LonaIlhosConfig = lonaIlhosConfig ?? {
    enabled: false,
    reforcoBainha: true,
    sobraBainhaCm: 4,
    incluirCordaoReforco: true,
    custoCordaoMetro: 0.4,
    modoIlhos: "espacamento",
    espacamentoCm: 30,
    quantidadeManual: 4,
    custoIlhosUnitario: 0.08,
    incluirAbracadeiras: false,
    custoAbracadeiraUnitario: 0.15,
  };

  const perimetroTotalCm = 2 * (larguraCm + alturaCm);
  let ilhosPorPeca = 4;
  if (lCfg.modoIlhos === "espacamento") {
    const esp = Math.max(10, lCfg.espacamentoCm || 30);
    ilhosPorPeca = Math.max(4, Math.ceil(perimetroTotalCm / esp));
  } else if (lCfg.modoIlhos === "cantos") {
    ilhosPorPeca = 4;
  } else if (lCfg.modoIlhos === "manual") {
    ilhosPorPeca = Math.max(0, lCfg.quantidadeManual || 4);
  }

  const custoIlhosTotal = ilhosPorPeca * lCfg.custoIlhosUnitario * qty;
  const metrosCordaoLonaPorPeca = perimetroTotalCm / 100;
  const custoCordaoLonaTotal = lCfg.incluirCordaoReforco ? metrosCordaoLonaPorPeca * lCfg.custoCordaoMetro * qty : 0;
  const custoAbracadeirasTotal = lCfg.incluirAbracadeiras ? ilhosPorPeca * (lCfg.custoAbracadeiraUnitario || 0.15) * qty : 0;
  const custoTotalLona = custoIlhosTotal + custoCordaoLonaTotal + custoAbracadeirasTotal;

  /* ── 3. FITA DUPLA FACE ── */
  const fCfg: FitaDuplaFaceConfig = fitaDuplaFaceConfig ?? {
    enabled: false,
    modo: "perimetro",
    espacamentoTirasCm: 30,
    metragemManual: 0,
    custoMetroLinear: 1.8,
  };

  let metrosFitaPorPeca = 0;
  if (fCfg.modo === "perimetro") {
    metrosFitaPorPeca = perimetroTotalCm / 100;
  } else if (fCfg.modo === "tiras_verticais") {
    const esp = Math.max(10, fCfg.espacamentoTirasCm || 30);
    const tiras = Math.ceil(larguraCm / esp) + 1;
    metrosFitaPorPeca = (tiras * alturaCm) / 100;
  } else if (fCfg.modo === "topo_base") {
    metrosFitaPorPeca = (2 * larguraCm) / 100;
  } else if (fCfg.modo === "manual") {
    metrosFitaPorPeca = fCfg.metragemManual || 0;
  }
  const custoTotalFita = metrosFitaPorPeca * fCfg.custoMetroLinear * qty;

  /* ── 4. ADESIVOS VINIL ── */
  const aCfg: AdesivoConfig = adesivoConfig ?? {
    enabled: false,
    tipoCorte: "meio_corte_digital",
    laminacao: "sem_laminacao",
    custoLaminacaoM2: 8.5,
    depilacaoManual: false,
    custoDepilacaoM2: 6.0,
    mascaraTransferencia: false,
    custoMascaraM2: 9.0,
    instalacaoLocal: false,
    custoInstalacaoM2: 25.0,
  };

  const areaM2PorPeca = (larguraCm * alturaCm) / 10000;
  const areaM2Total = areaM2PorPeca * qty;
  const custoLaminacaoTotal = aCfg.laminacao !== "sem_laminacao" ? areaM2Total * aCfg.custoLaminacaoM2 : 0;
  const custoDepilacaoTotal = aCfg.depilacaoManual ? areaM2Total * aCfg.custoDepilacaoM2 : 0;
  const custoMascaraTotal = aCfg.mascaraTransferencia ? areaM2Total * aCfg.custoMascaraM2 : 0;
  const custoInstalacaoTotal = aCfg.instalacaoLocal ? areaM2Total * aCfg.custoInstalacaoM2 : 0;
  const custoTotalAdesivo = custoLaminacaoTotal + custoDepilacaoTotal + custoMascaraTotal + custoInstalacaoTotal;

  /* ── 5. EDITORIAL (LIVROS, REVISTAS, FOLDERS) ── */
  const eCfg: EditorialConfig = editorialConfig ?? {
    enabled: false,
    tipoPublicacao: "livro",
    paginasMiolo: 80,
    papelMioloNome: "Papel Sulfite/Offset 75g",
    espessuraFolhaMm: 0.095,
    orelhasQtd: "2",
    larguraOrelhaCm: 7,
    tipoEncadernacao: "lombada_quadrada",
    laminacaoCapa: "bopp_fosco",
    vernizUvLocalizado: false,
    refileTrilateral: true,
    numDobras: 1,
    exigeVinco: false,
  };

  const lombadaMm = (eCfg.paginasMiolo / 2) * (eCfg.espessuraFolhaMm || 0.095);
  const orelhasNum = Number(eCfg.orelhasQtd || 0);
  const larguraCapaAbertaCm = 2 * larguraCm + lombadaMm / 10 + orelhasNum * (eCfg.larguraOrelhaCm || 7) + 1; // 1cm sangria

  let custoEncadernacaoExemplar = 0;
  if (eCfg.tipoEncadernacao === "lombada_quadrada") custoEncadernacaoExemplar = 3.5;
  else if (eCfg.tipoEncadernacao === "grampo_cavalo") custoEncadernacaoExemplar = 0.8;
  else if (eCfg.tipoEncadernacao === "wire_o") custoEncadernacaoExemplar = 4.2;
  else if (eCfg.tipoEncadernacao === "dobra_simples") custoEncadernacaoExemplar = 0.3;

  const areaCapaM2 = (larguraCapaAbertaCm * alturaCm) / 10000;
  const custoLaminacaoCapa = eCfg.laminacaoCapa !== "sem_laminacao" ? areaCapaM2 * 8.5 * qty : 0;
  const custoVernizUv = eCfg.vernizUvLocalizado ? areaCapaM2 * 6.0 * qty : 0;
  const custoTotalEditorial = custoEncadernacaoExemplar * qty + custoLaminacaoCapa + custoVernizUv;

  return (
    <div
      className="space-y-4 rounded-2xl border p-4 shadow-xs"
      style={{
        backgroundColor: "var(--crm-surface)",
        borderColor: "var(--crm-accent-soft)",
      }}
    >
      {/* Cabeçalho e Seleção de Família */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: "var(--crm-border)" }}>
        <div className="flex items-center gap-2">
          <div
            className="flex h-8 w-8 items-center justify-center rounded-xl font-bold"
            style={{ backgroundColor: "var(--crm-accent-soft)", color: "var(--crm-accent)" }}
          >
            <Sparkles className="h-4 w-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold" style={{ color: "var(--crm-text)" }}>
              {activeTab === "banner"
                ? t("Acabamento de Banner (Bolsas, Bastão e Cordão)")
                : activeTab === "lona"
                  ? t("Acabamento de Lona com Ilhós e Cordão Perimetral")
                  : activeTab === "fita"
                    ? t("Fixação com Fita Dupla Face")
                    : activeTab === "adesivo"
                      ? t("Acabamentos de Adesivo / Vinil")
                      : t("Configuração Editorial (Lombada, Orelhas e Capa)")}
            </h4>
            <p className="text-xs" style={{ color: "var(--crm-text-muted)" }}>
              {t("Parâmetros específicos aplicados diretamente no cálculo deste item.")}
            </p>
          </div>
        </div>

        {/* Abas dos Acabamentos Especiais (somente se não filtrado pelo tipo ou se o usuário expandir) */}
        {allowedTab && !showAllTabs ? (
          <button
            type="button"
            onClick={() => setShowAllTabs(true)}
            className="rounded-lg border px-2.5 py-1 text-xs font-semibold transition hover:opacity-80"
            style={{ borderColor: "var(--crm-border)", color: "var(--crm-text-muted)" }}
          >
            {t("+ Outros acabamentos")}
          </button>
        ) : (
        <div className="flex flex-wrap items-center gap-1 rounded-xl border p-1" style={{ borderColor: "var(--crm-border)", backgroundColor: "var(--crm-surface-muted)" }}>
          <button
            type="button"
            onClick={() => {
              setActiveTab("banner");
              onChangeBannerConfig({ enabled: true });
            }}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              activeTab === "banner" ? "shadow-xs" : "hover:opacity-75"
            }`}
            style={{
              backgroundColor: activeTab === "banner" ? "var(--crm-surface)" : "transparent",
              color: activeTab === "banner" ? "var(--crm-accent)" : "var(--crm-text-subtle)",
            }}
          >
            <Layers className="h-3 w-3" />
            {t("Banner")}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("lona");
              onChangeLonaConfig({ enabled: true });
            }}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              activeTab === "lona" ? "shadow-xs" : "hover:opacity-75"
            }`}
            style={{
              backgroundColor: activeTab === "lona" ? "var(--crm-surface)" : "transparent",
              color: activeTab === "lona" ? "var(--crm-accent)" : "var(--crm-text-subtle)",
            }}
          >
            <ShieldCheck className="h-3 w-3" />
            {t("Lona Ilhós")}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("fita");
              onChangeFitaConfig({ enabled: true });
            }}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              activeTab === "fita" ? "shadow-xs" : "hover:opacity-75"
            }`}
            style={{
              backgroundColor: activeTab === "fita" ? "var(--crm-surface)" : "transparent",
              color: activeTab === "fita" ? "var(--crm-accent)" : "var(--crm-text-subtle)",
            }}
          >
            <Ruler className="h-3 w-3" />
            {t("Fita Dupla Face")}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("adesivo");
              onChangeAdesivoConfig({ enabled: true });
            }}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              activeTab === "adesivo" ? "shadow-xs" : "hover:opacity-75"
            }`}
            style={{
              backgroundColor: activeTab === "adesivo" ? "var(--crm-surface)" : "transparent",
              color: activeTab === "adesivo" ? "var(--crm-accent)" : "var(--crm-text-subtle)",
            }}
          >
            <Scissors className="h-3 w-3" />
            {t("Adesivo")}
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab("editorial");
              onChangeEditorialConfig({ enabled: true });
            }}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
              activeTab === "editorial" ? "shadow-xs" : "hover:opacity-75"
            }`}
            style={{
              backgroundColor: activeTab === "editorial" ? "var(--crm-surface)" : "transparent",
              color: activeTab === "editorial" ? "var(--crm-accent)" : "var(--crm-text-subtle)",
            }}
          >
            <BookOpen className="h-3 w-3" />
            {t("Livro / Revista")}
          </button>
        </div>
        )}
      </div>

      {/* ── CONTEÚDO DA ABA 1: BANNER ── */}
      {activeTab === "banner" && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                {t("Bolsas Soldadas (Apenas 2 lados opostos)")}
              </label>
              <div className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {[
                  { id: "cima_baixo", label: t("Cima e Baixo") },
                  { id: "laterais", label: t("Laterais") },
                  { id: "lado_maior", label: t("Lado Maior") },
                  { id: "lado_menor", label: t("Lado Menor") },
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => onChangeBannerConfig({ tipoBolsa: op.id as any })}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                      bCfg.tipoBolsa === op.id ? "font-bold ring-2 ring-[var(--crm-accent)]" : "hover:opacity-80"
                    }`}
                    style={{
                      borderColor: bCfg.tipoBolsa === op.id ? "var(--crm-accent)" : "var(--crm-border)",
                      backgroundColor: bCfg.tipoBolsa === op.id ? "var(--crm-accent-soft)" : "var(--crm-surface)",
                      color: bCfg.tipoBolsa === op.id ? "var(--crm-accent)" : "var(--crm-text)",
                    }}
                  >
                    {op.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                  {t("Medida da Bolsa (cm)")}
                </label>
                <NumericInput
                  value={bCfg.sobraBolsaCm}
                  onValueChange={(v: number) => onChangeBannerConfig({ sobraBolsaCm: v ?? 10 })}
                  className="mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs"
                />
                <span className="text-[10px]" style={{ color: "var(--crm-text-muted)" }}>
                  {t("Geralmente 10 a 12 cm de lona")}
                </span>
              </div>

              <div>
                <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                  {t("Bastão (Madeira / Alumínio)")}
                </label>
                <div className="mt-1 flex items-center gap-1">
                  <select
                    value={bCfg.tipoBastao}
                    onChange={(e) => onChangeBannerConfig({ tipoBastao: e.target.value as any })}
                    className="w-full rounded-lg border px-2 py-1.5 text-xs"
                    style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
                  >
                    <option value="madeira">{t("Madeira Redonda")}</option>
                    <option value="aluminio">{t("Tubo de Alumínio")}</option>
                  </select>
                </div>
                <span className="text-[10px]" style={{ color: "var(--crm-text-muted)" }}>
                  {t("Comprimento")} {bastaoComprimentoCm} cm (+4 cm folga)
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: "var(--crm-text)" }}>
                <input
                  type="checkbox"
                  checked={bCfg.incluirCordao}
                  onChange={(e) => onChangeBannerConfig({ incluirCordao: e.target.checked })}
                  className="accent-[var(--crm-accent)]"
                />
                {t("Cordão de nylon")} ({cordaoMetrosPorPeca.toFixed(2)}m/un)
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: "var(--crm-text)" }}>
                <input
                  type="checkbox"
                  checked={bCfg.incluirPonteiras}
                  onChange={(e) => onChangeBannerConfig({ incluirPonteiras: e.target.checked })}
                  className="accent-[var(--crm-accent)]"
                />
                {t("4 Ponteiras plásticas (2 pares)")}
              </label>
            </div>
          </div>

          {/* Resumo de Custos do Banner */}
          <div
            className="flex flex-col justify-between rounded-xl border p-3.5"
            style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
          >
            <div>
              <span className="text-xs font-bold" style={{ color: "var(--crm-text)" }}>
                {t("Resumo do Kit Banner")}
              </span>
              <div className="mt-2 space-y-1.5 text-xs font-mono" style={{ color: "var(--crm-text-muted)" }}>
                <div className="flex justify-between">
                  <span>{t("Bastões (2un)")}:</span>
                  <span>{bastaoTotalMetros.toFixed(2)} m {podeVerCustos && `(${formatBRL(custoBastaoTotal)})`}</span>
                </div>
                <div className="flex justify-between">
                  <span>{t("Cordão Nylon")}:</span>
                  <span>{cordaoTotalMetros.toFixed(2)} m {podeVerCustos && `(${formatBRL(custoCordaoTotal)})`}</span>
                </div>
                <div className="flex justify-between">
                  <span>{t("Ponteiras")}:</span>
                  <span>{qty * 2} pares {podeVerCustos && `(${formatBRL(custoPonteirasTotal)})`}</span>
                </div>
              </div>
            </div>

            {podeVerCustos && (
              <div className="mt-3 border-t pt-2 flex justify-between font-bold text-xs" style={{ borderColor: "var(--crm-border)" }}>
                <span>{t("Total Acessórios Banner")}:</span>
                <span className="text-emerald-500 font-mono">{formatBRL(custoTotalBanner)}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── CONTEÚDO DA ABA 2: LONA COM ILHÓS ── */}
      {activeTab === "lona" && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                {t("Distribuição dos Ilhós no Perímetro")}
              </label>
              <div className="mt-1 grid grid-cols-3 gap-1.5">
                {[
                  { id: "espacamento", label: t("A cada 30 cm") },
                  { id: "cantos", label: t("Só nos 4 Cantos") },
                  { id: "manual", label: t("Quantidade Manual") },
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => onChangeLonaConfig({ modoIlhos: op.id as any })}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                      lCfg.modoIlhos === op.id ? "font-bold ring-2 ring-[var(--crm-accent)]" : "hover:opacity-80"
                    }`}
                    style={{
                      borderColor: lCfg.modoIlhos === op.id ? "var(--crm-accent)" : "var(--crm-border)",
                      backgroundColor: lCfg.modoIlhos === op.id ? "var(--crm-accent-soft)" : "var(--crm-surface)",
                      color: lCfg.modoIlhos === op.id ? "var(--crm-accent)" : "var(--crm-text)",
                    }}
                  >
                    {op.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                  {t("Espaçamento Ilhós (cm)")}
                </label>
                <NumericInput
                  value={lCfg.espacamentoCm}
                  onValueChange={(v: number) => onChangeLonaConfig({ espacamentoCm: v ?? 30 })}
                  className="mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                  {t("Cálculo Automático")}
                </label>
                <div className="mt-1 rounded-lg border px-2.5 py-1.5 text-xs font-mono font-bold" style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}>
                  {ilhosPorPeca} {t("ilhós / peça")} ({ilhosPorPeca * qty} total)
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: "var(--crm-text)" }}>
                <input
                  type="checkbox"
                  checked={lCfg.incluirCordaoReforco}
                  onChange={(e) => onChangeLonaConfig({ incluirCordaoReforco: e.target.checked })}
                  className="accent-[var(--crm-accent)]"
                />
                {t("Cordão de reforço embutido na bainha em TODO o perímetro")} ({perimetroTotalCm / 100} m)
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: "var(--crm-text)" }}>
                <input
                  type="checkbox"
                  checked={lCfg.incluirAbracadeiras}
                  onChange={(e) => onChangeLonaConfig({ incluirAbracadeiras: e.target.checked })}
                  className="accent-[var(--crm-accent)]"
                />
                {t("Incluir abraçadeiras plásticas (enforca-gato)")} ({ilhosPorPeca * qty} un.)
              </label>
            </div>
          </div>

          {/* Resumo de Custos da Lona */}
          <div
            className="flex flex-col justify-between rounded-xl border p-3.5"
            style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
          >
            <div>
              <span className="text-xs font-bold" style={{ color: "var(--crm-text)" }}>
                {t("Resumo de Acabamentos da Lona")}
              </span>
              <div className="mt-2 space-y-1.5 text-xs font-mono" style={{ color: "var(--crm-text-muted)" }}>
                <div className="flex justify-between">
                  <span>{t("Perímetro")}:</span>
                  <span>{(perimetroTotalCm / 100).toFixed(2)} m</span>
                </div>
                <div className="flex justify-between">
                  <span>{t("Ilhós metálicos")}:</span>
                  <span>{ilhosPorPeca * qty} un. {podeVerCustos && `(${formatBRL(custoIlhosTotal)})`}</span>
                </div>
                <div className="flex justify-between">
                  <span>{t("Cordão no Perímetro")}:</span>
                  <span>{lCfg.incluirCordaoReforco ? `${(perimetroTotalCm / 100 * qty).toFixed(2)} m` : "Não"} {podeVerCustos && lCfg.incluirCordaoReforco && `(${formatBRL(custoCordaoLonaTotal)})`}</span>
                </div>
                {lCfg.incluirAbracadeiras && (
                  <div className="flex justify-between">
                    <span>{t("Abraçadeiras")}:</span>
                    <span>{ilhosPorPeca * qty} un. {podeVerCustos && `(${formatBRL(custoAbracadeirasTotal)})`}</span>
                  </div>
                )}
              </div>
            </div>

            {podeVerCustos && (
              <div className="mt-3 border-t pt-2 flex justify-between font-bold text-xs" style={{ borderColor: "var(--crm-border)" }}>
                <span>{t("Total Acessórios Lona")}:</span>
                <span className="text-emerald-500 font-mono">{formatBRL(custoTotalLona)}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── CONTEÚDO DA ABA 3: FITA DUPLA FACE ── */}
      {activeTab === "fita" && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                {t("Aplicação da Fita Dupla Face")}
              </label>
              <div className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {[
                  { id: "perimetro", label: t("Perímetro (4 Lados)") },
                  { id: "tiras_verticais", label: t("Tiras Verticais") },
                  { id: "topo_base", label: t("Topo e Base") },
                  { id: "manual", label: t("Manual (m)") },
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => onChangeFitaConfig({ modo: op.id as any })}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                      fCfg.modo === op.id ? "font-bold ring-2 ring-[var(--crm-accent)]" : "hover:opacity-80"
                    }`}
                    style={{
                      borderColor: fCfg.modo === op.id ? "var(--crm-accent)" : "var(--crm-border)",
                      backgroundColor: fCfg.modo === op.id ? "var(--crm-accent-soft)" : "var(--crm-surface)",
                      color: fCfg.modo === op.id ? "var(--crm-accent)" : "var(--crm-text)",
                    }}
                  >
                    {op.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {fCfg.modo === "tiras_verticais" && (
                <div>
                  <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                    {t("Espaçamento Tiras (cm)")}
                  </label>
                  <NumericInput
                    value={fCfg.espacamentoTirasCm}
                    onValueChange={(v: number) => onChangeFitaConfig({ espacamentoTirasCm: v ?? 30 })}
                    className="mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}

              {fCfg.modo === "manual" && (
                <div>
                  <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                    {t("Metros por Peça")}
                  </label>
                  <NumericInput
                    value={fCfg.metragemManual}
                    onValueChange={(v: number) => onChangeFitaConfig({ metragemManual: v ?? 0 })}
                    className="mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}

              <div>
                <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                  {t("Custo por Metro Linear (R$)")}
                </label>
                <NumericInput
                  value={fCfg.custoMetroLinear}
                  onValueChange={(v: number) => onChangeFitaConfig({ custoMetroLinear: v ?? 1.8 })}
                  className="mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>

          <div
            className="flex flex-col justify-between rounded-xl border p-3.5"
            style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
          >
            <div>
              <span className="text-xs font-bold" style={{ color: "var(--crm-text)" }}>
                {t("Consumo de Fita Dupla Face")}
              </span>
              <div className="mt-2 space-y-1.5 text-xs font-mono" style={{ color: "var(--crm-text-muted)" }}>
                <div className="flex justify-between">
                  <span>{t("Metragem por peça")}:</span>
                  <span>{metrosFitaPorPeca.toFixed(2)} m</span>
                </div>
                <div className="flex justify-between">
                  <span>{t("Total metros")} ({qty} {t("peças")}):</span>
                  <span>{(metrosFitaPorPeca * qty).toFixed(2)} m</span>
                </div>
              </div>
            </div>

            {podeVerCustos && (
              <div className="mt-3 border-t pt-2 flex justify-between font-bold text-xs" style={{ borderColor: "var(--crm-border)" }}>
                <span>{t("Total Fita Dupla Face")}:</span>
                <span className="text-emerald-500 font-mono">{formatBRL(custoTotalFita)}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── CONTEÚDO DA ABA 4: ADESIVOS VINIL ── */}
      {activeTab === "adesivo" && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                {t("Corte do Vinil")}
              </label>
              <div className="mt-1 grid grid-cols-3 gap-1.5">
                {[
                  { id: "meio_corte_digital", label: t("Meio-Corte (Mimaki CJV)") },
                  { id: "recorte_eletronico", label: t("Recorte Total (Nagano)") },
                  { id: "sem_corte", label: t("Sem Corte (Refile)") },
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => onChangeAdesivoConfig({ tipoCorte: op.id as any })}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                      aCfg.tipoCorte === op.id ? "font-bold ring-2 ring-[var(--crm-accent)]" : "hover:opacity-80"
                    }`}
                    style={{
                      borderColor: aCfg.tipoCorte === op.id ? "var(--crm-accent)" : "var(--crm-border)",
                      backgroundColor: aCfg.tipoCorte === op.id ? "var(--crm-accent-soft)" : "var(--crm-surface)",
                      color: aCfg.tipoCorte === op.id ? "var(--crm-accent)" : "var(--crm-text)",
                    }}
                  >
                    {op.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                  {t("Laminação Protetora")}
                </label>
                <select
                  value={aCfg.laminacao}
                  onChange={(e) => onChangeAdesivoConfig({ laminacao: e.target.value as any })}
                  className="mt-1 w-full rounded-lg border px-2 py-1.5 text-xs"
                  style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
                >
                  <option value="sem_laminacao">{t("Sem Laminação")}</option>
                  <option value="bopp_brilho">{t("BOPP Brilho (Proteção UV)")}</option>
                  <option value="bopp_fosco">{t("BOPP Fosco (Anti-Reflexo)")}</option>
                  <option value="cristal_liquido">{t("Vinil Cristal Líquido")}</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                  {t("Área Total (m²)")}
                </label>
                <div className="mt-1 rounded-lg border px-2.5 py-1.5 text-xs font-mono font-bold" style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}>
                  {areaM2Total.toFixed(2)} m²
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: "var(--crm-text)" }}>
                <input
                  type="checkbox"
                  checked={aCfg.depilacaoManual}
                  onChange={(e) => onChangeAdesivoConfig({ depilacaoManual: e.target.checked })}
                  className="accent-[var(--crm-accent)]"
                />
                {t("Depilação manual de vinil (descarte de sobras)")}
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: "var(--crm-text)" }}>
                <input
                  type="checkbox"
                  checked={aCfg.mascaraTransferencia}
                  onChange={(e) => onChangeAdesivoConfig({ mascaraTransferencia: e.target.checked })}
                  className="accent-[var(--crm-accent)]"
                />
                {t("Máscara de transferência de vinil")}
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: "var(--crm-text)" }}>
                <input
                  type="checkbox"
                  checked={aCfg.instalacaoLocal}
                  onChange={(e) => onChangeAdesivoConfig({ instalacaoLocal: e.target.checked })}
                  className="accent-[var(--crm-accent)]"
                />
                {t("Instalação / Aplicação no local")}
              </label>
            </div>
          </div>

          <div
            className="flex flex-col justify-between rounded-xl border p-3.5"
            style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
          >
            <div>
              <span className="text-xs font-bold" style={{ color: "var(--crm-text)" }}>
                {t("Resumo de Acabamentos de Adesivo")}
              </span>
              <div className="mt-2 space-y-1.5 text-xs font-mono" style={{ color: "var(--crm-text-muted)" }}>
                <div className="flex justify-between">
                  <span>{t("Área total")}:</span>
                  <span>{areaM2Total.toFixed(2)} m²</span>
                </div>
                {aCfg.laminacao !== "sem_laminacao" && (
                  <div className="flex justify-between">
                    <span>{t("Laminação")}:</span>
                    <span>{podeVerCustos && formatBRL(custoLaminacaoTotal)}</span>
                  </div>
                )}
                {aCfg.depilacaoManual && (
                  <div className="flex justify-between">
                    <span>{t("Depilação")}:</span>
                    <span>{podeVerCustos && formatBRL(custoDepilacaoTotal)}</span>
                  </div>
                )}
                {aCfg.mascaraTransferencia && (
                  <div className="flex justify-between">
                    <span>{t("Máscara Transf.")}:</span>
                    <span>{podeVerCustos && formatBRL(custoMascaraTotal)}</span>
                  </div>
                )}
                {aCfg.instalacaoLocal && (
                  <div className="flex justify-between">
                    <span>{t("Instalação Local")}:</span>
                    <span>{podeVerCustos && formatBRL(custoInstalacaoTotal)}</span>
                  </div>
                )}
              </div>
            </div>

            {podeVerCustos && (
              <div className="mt-3 border-t pt-2 flex justify-between font-bold text-xs" style={{ borderColor: "var(--crm-border)" }}>
                <span>{t("Total Acabamentos Adesivo")}:</span>
                <span className="text-emerald-500 font-mono">{formatBRL(custoTotalAdesivo)}</span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── CONTEÚDO DA ABA 5: EDITORIAL (LIVROS, REVISTAS, FOLDERS) ── */}
      {activeTab === "editorial" && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                {t("Tipo de Publicação")}
              </label>
              <div className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {[
                  { id: "livro", label: t("Livro / Manual") },
                  { id: "revista", label: t("Revista (Grampo)") },
                  { id: "apostila_wireo", label: t("Apostila Wire-o") },
                  { id: "folder", label: t("Folder Dobrado") },
                ].map((op) => (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => onChangeEditorialConfig({ tipoPublicacao: op.id as any })}
                    className={`rounded-lg border px-2 py-1.5 text-xs font-medium transition ${
                      eCfg.tipoPublicacao === op.id ? "font-bold ring-2 ring-[var(--crm-accent)]" : "hover:opacity-80"
                    }`}
                    style={{
                      borderColor: eCfg.tipoPublicacao === op.id ? "var(--crm-accent)" : "var(--crm-border)",
                      backgroundColor: eCfg.tipoPublicacao === op.id ? "var(--crm-accent-soft)" : "var(--crm-surface)",
                      color: eCfg.tipoPublicacao === op.id ? "var(--crm-accent)" : "var(--crm-text)",
                    }}
                  >
                    {op.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                  {t("Páginas do Miolo (número par)")}
                </label>
                <NumericInput
                  value={eCfg.paginasMiolo}
                  onValueChange={(v: number) => onChangeEditorialConfig({ paginasMiolo: v ?? 80 })}
                  className="mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                  {t("Orelhas na Capa")}
                </label>
                <select
                  value={eCfg.orelhasQtd}
                  onChange={(e) => onChangeEditorialConfig({ orelhasQtd: e.target.value as any })}
                  className="mt-1 w-full rounded-lg border px-2 py-1.5 text-xs"
                  style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
                >
                  <option value="0">{t("Sem Orelhas")}</option>
                  <option value="1">{t("1 Orelha (Frente)")}</option>
                  <option value="2">{t("2 Orelhas (Frente e Verso)")}</option>
                </select>
              </div>
            </div>

            {orelhasNum > 0 && (
              <div>
                <label className="text-xs font-semibold" style={{ color: "var(--crm-text)" }}>
                  {t("Largura de Cada Orelha (cm)")}
                </label>
                <NumericInput
                  value={eCfg.larguraOrelhaCm}
                  onValueChange={(v: number) => onChangeEditorialConfig({ larguraOrelhaCm: v ?? 7 })}
                  className="mt-1 w-full rounded-lg border px-2.5 py-1.5 text-xs"
                />
              </div>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <label className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: "var(--crm-text)" }}>
                <input
                  type="checkbox"
                  checked={eCfg.vernizUvLocalizado}
                  onChange={(e) => onChangeEditorialConfig({ vernizUvLocalizado: e.target.checked })}
                  className="accent-[var(--crm-accent)]"
                />
                {t("Verniz UV Localizado na Capa")}
              </label>

              <label className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: "var(--crm-text)" }}>
                <input
                  type="checkbox"
                  checked={eCfg.refileTrilateral}
                  onChange={(e) => onChangeEditorialConfig({ refileTrilateral: e.target.checked })}
                  className="accent-[var(--crm-accent)]"
                />
                {t("Refile Trilateral na Guilhotina")}
              </label>
            </div>
          </div>

          <div
            className="flex flex-col justify-between rounded-xl border p-3.5"
            style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
          >
            <div>
              <span className="text-xs font-bold" style={{ color: "var(--crm-text)" }}>
                {t("Cálculo Mecânico Editorial")}
              </span>
              <div className="mt-2 space-y-1.5 text-xs font-mono" style={{ color: "var(--crm-text-muted)" }}>
                <div className="flex justify-between">
                  <span>{t("Espessura Lombada")}:</span>
                  <span className="font-bold text-amber-500">{lombadaMm.toFixed(1)} mm</span>
                </div>
                <div className="flex justify-between">
                  <span>{t("Capa Aberta Total")}:</span>
                  <span className="font-bold">{larguraCapaAbertaCm.toFixed(1)} × {alturaCm} cm</span>
                </div>
                <div className="flex justify-between">
                  <span>{t("Encadernação")}:</span>
                  <span>{eCfg.tipoEncadernacao.replace(/_/g, " ")}</span>
                </div>
                <div className="flex justify-between">
                  <span>{t("Laminação Capa")}:</span>
                  <span>{eCfg.laminacaoCapa.replace(/_/g, " ")}</span>
                </div>
              </div>
            </div>

            {podeVerCustos && (
              <div className="mt-3 border-t pt-2 flex justify-between font-bold text-xs" style={{ borderColor: "var(--crm-border)" }}>
                <span>{t("Total Acabamentos Editorial")}:</span>
                <span className="text-emerald-500 font-mono">{formatBRL(custoTotalEditorial)}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
