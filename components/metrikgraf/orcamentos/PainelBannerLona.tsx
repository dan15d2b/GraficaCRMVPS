"use client";

import React from "react";
import { Layers, ShieldCheck, Sparkles, Scissors, Info } from "lucide-react";
import { NumericInput } from "@/components/metrikgraf/ui/NumericInput";
import { useT } from "@/hooks/i18n/useT";
import { formatBRL } from "@/lib/metrikgraf/format";
import type { BannerConfig, LonaIlhosConfig } from "@/lib/metrikgraf/validators/orcamentos";

interface PainelBannerLonaProps {
  larguraCm: number;
  alturaCm: number;
  quantidade: number;
  bannerConfig?: BannerConfig;
  lonaIlhosConfig?: LonaIlhosConfig;
  onChangeBannerConfig: (patch: Partial<BannerConfig>) => void;
  onChangeLonaConfig: (patch: Partial<LonaIlhosConfig>) => void;
  onApplyQuickDimensions: (w: number, h: number) => void;
  podeVerCustos?: boolean;
}

const PRESETS_BANNER = [
  { label: "60 × 90 cm", w: 60, h: 90 },
  { label: "70 × 100 cm", w: 70, h: 100 },
  { label: "80 × 120 cm", w: 80, h: 120 },
  { label: "90 × 120 cm", w: 90, h: 120 },
  { label: "100 × 150 cm", w: 100, h: 150 },
];

const PRESETS_LONA = [
  { label: "150 × 100 cm", w: 150, h: 100 },
  { label: "200 × 100 cm", w: 200, h: 100 },
  { label: "250 × 100 cm", w: 250, h: 100 },
  { label: "300 × 100 cm", w: 300, h: 100 },
  { label: "400 × 150 cm", w: 400, h: 150 },
];

export function PainelBannerLona({
  larguraCm,
  alturaCm,
  quantidade,
  bannerConfig,
  lonaIlhosConfig,
  onChangeBannerConfig,
  onChangeLonaConfig,
  onApplyQuickDimensions,
  podeVerCustos = true,
}: PainelBannerLonaProps) {
  const t = useT();

  const isBanner = Boolean(bannerConfig?.enabled);
  const isLona = Boolean(lonaIlhosConfig?.enabled);

  // Cálculos do Banner
  const bCfg: BannerConfig = bannerConfig ?? {
    enabled: true,
    tipoBolsa: "cima_baixo",
    sobraBolsaCm: 6,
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

  const bastaoComprimentoCm = ladoBastaoCm + 4; // folga das ponteiras
  const bastaoMetrosPorPeca = (bastaoComprimentoCm * 2) / 100;
  const bastaoTotalMetros = bastaoMetrosPorPeca * Math.max(1, quantidade);
  const custoBastaoTotal = bCfg.incluirBastao ? bastaoTotalMetros * bCfg.custoBastaoMetro : 0;

  const ponteirasParesPorPeca = 2; // 2 pares = 4 pontas
  const custoPonteirasTotal = bCfg.incluirPonteiras
    ? ponteirasParesPorPeca * bCfg.custoPonteiraPar * Math.max(1, quantidade)
    : 0;

  const cordaoMetrosPorPeca = (ladoBastaoCm + 50) / 100;
  const cordaoTotalMetros = cordaoMetrosPorPeca * Math.max(1, quantidade);
  const custoCordaoTotal = bCfg.incluirCordao ? cordaoTotalMetros * bCfg.custoCordaoMetro : 0;

  const custoTotalKitBanner = custoBastaoTotal + custoPonteirasTotal + custoCordaoTotal;
  const custoKitPorPeca = quantidade > 0 ? custoTotalKitBanner / quantidade : 0;

  // Cálculos da Lona com Ilhós
  const lCfg: LonaIlhosConfig = lonaIlhosConfig ?? {
    enabled: true,
    reforcoBainha: true,
    sobraBainhaCm: 4,
    modoIlhos: "espacamento",
    espacamentoCm: 30,
    quantidadeManual: 4,
    custoIlhosUnitario: 0.08,
    incluirCordaoReforco: true,
    custoCordaoMetro: 0.4,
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

  const ilhosTotal = ilhosPorPeca * Math.max(1, quantidade);
  const custoIlhosTotal = ilhosTotal * lCfg.custoIlhosUnitario;
  const custoIlhosPorPeca = quantidade > 0 ? custoIlhosTotal / quantidade : 0;

  return (
    <div
      className="space-y-4 rounded-2xl border p-4 shadow-xs"
      style={{
        backgroundColor: "var(--crm-surface)",
        borderColor: "var(--crm-accent-soft)",
      }}
    >
      {/* Cabeçalho com Seleção de Modo */}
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
              {isBanner
                ? t("Configurador Técnico: Banner com Bastão e Cordão")
                : isLona
                  ? t("Configurador Técnico: Lona com Bainha e Ilhós")
                  : t("Comunicação Visual: Acabamento de Banner / Lona")}
            </h4>
            <p className="text-xs" style={{ color: "var(--crm-text-muted)" }}>
              {t("Cálculo automático de bolsas térmicas, tubetes de madeira, ponteiras e ilhós com custo por insumo.")}
            </p>
          </div>
        </div>

        {/* Alternador de Modo */}
        <div className="flex items-center gap-1 rounded-xl border p-1" style={{ borderColor: "var(--crm-border)", backgroundColor: "var(--crm-surface-muted)" }}>
          <button
            type="button"
            onClick={() => {
              onChangeBannerConfig({ enabled: true });
              onChangeLonaConfig({ enabled: false });
            }}
            className="rounded-lg px-3 py-1.5 text-xs font-bold transition"
            style={{
              backgroundColor: isBanner ? "var(--crm-accent)" : "transparent",
              color: isBanner ? "var(--crm-accent-fg)" : "var(--crm-text-muted)",
            }}
          >
            {t("Banner (Bastão e Cordão)")}
          </button>
          <button
            type="button"
            onClick={() => {
              onChangeBannerConfig({ enabled: false });
              onChangeLonaConfig({ enabled: true });
            }}
            className="rounded-lg px-3 py-1.5 text-xs font-bold transition"
            style={{
              backgroundColor: isLona ? "var(--crm-accent)" : "transparent",
              color: isLona ? "var(--crm-accent-fg)" : "var(--crm-text-muted)",
            }}
          >
            {t("Lona com Ilhós")}
          </button>
        </div>
      </div>

      {/* Atalhos Rápidos de Formato */}
      <div>
        <label className="mb-1.5 block text-xs font-bold uppercase tracking-wider" style={{ color: "var(--crm-text-subtle)" }}>
          {t("Formatos Mais Vendidos (1 Clique para aplicar):")}
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {(isBanner ? PRESETS_BANNER : PRESETS_LONA).map((pr) => {
            const isSelected = larguraCm === pr.w && alturaCm === pr.h;
            return (
              <button
                key={pr.label}
                type="button"
                onClick={() => onApplyQuickDimensions(pr.w, pr.h)}
                className="rounded-xl border px-3 py-1.5 text-xs font-bold transition hover:scale-105"
                style={{
                  backgroundColor: isSelected ? "var(--crm-accent-soft)" : "var(--crm-surface-muted)",
                  borderColor: isSelected ? "var(--crm-accent)" : "var(--crm-border)",
                  color: isSelected ? "var(--crm-accent)" : "var(--crm-text)",
                }}
              >
                {pr.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* MODO BANNER */}
      {isBanner && (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Coluna de Configuração */}
          <div className="space-y-3.5 lg:col-span-7">
            {/* 1. BOLSA DE SOLDA */}
            <div className="rounded-xl border p-3" style={{ borderColor: "var(--crm-border)", backgroundColor: "var(--crm-surface-muted)" }}>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--crm-text)" }}>
                  {t("1. Bolsa para Passador de Tubo")}
                </span>
                <span className="text-[11px] font-semibold" style={{ color: "var(--crm-accent)" }}>
                  {t("+")} {bCfg.sobraBolsaCm} {t("cm sobra de lona por bolsa")}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { id: "cima_baixo", label: t("Em Cima e Embaixo") },
                  { id: "laterais", label: t("Nas Laterais") },
                  { id: "lado_maior", label: t("Lado Maior") },
                  { id: "sem_bolsa", label: t("Sem Bolsa") },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeBannerConfig({ tipoBolsa: opt.id as BannerConfig["tipoBolsa"] })}
                    className="rounded-lg border px-2.5 py-1.5 text-xs font-bold transition"
                    style={{
                      borderColor: bCfg.tipoBolsa === opt.id ? "var(--crm-accent)" : "var(--crm-border)",
                      backgroundColor: bCfg.tipoBolsa === opt.id ? "var(--crm-accent-soft)" : "var(--crm-surface)",
                      color: bCfg.tipoBolsa === opt.id ? "var(--crm-accent)" : "var(--crm-text)",
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. BASTÃO / TUBETE */}
            <div className="rounded-xl border p-3" style={{ borderColor: "var(--crm-border)", backgroundColor: "var(--crm-surface-muted)" }}>
              <div className="mb-2.5 flex items-center justify-between">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold" style={{ color: "var(--crm-text)" }}>
                  <input
                    type="checkbox"
                    checked={bCfg.incluirBastao}
                    onChange={(e) => onChangeBannerConfig({ incluirBastao: e.target.checked })}
                    className="accent-[#6344f5]"
                  />
                  {t("2. Bastão de Madeira (Tubete)")}
                </label>
                <span className="text-xs font-bold" style={{ color: "var(--crm-text-muted)" }}>
                  {bastaoComprimentoCm.toFixed(1)} cm cada (2 un)
                </span>
              </div>

              {bCfg.incluirBastao && (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[10.5px] font-semibold" style={{ color: "var(--crm-text-subtle)" }}>
                      {t("Tipo de Bastão")}
                    </label>
                    <select
                      value={bCfg.tipoBastao}
                      onChange={(e) => onChangeBannerConfig({ tipoBastao: e.target.value as "madeira" | "aluminio" })}
                      className="h-9 w-full rounded-lg border px-2 text-xs font-bold outline-none"
                      style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border-strong)" }}
                    >
                      <option value="madeira">{t("Madeira Redonda 5/8\" (Padrão)")}</option>
                      <option value="aluminio">{t("Tubo de Alumínio Redondo")}</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[10.5px] font-semibold" style={{ color: "var(--crm-text-subtle)" }}>
                      {t("Custo Insumo do Bastão (R$/metro)")}
                    </label>
                    <NumericInput
                      min={0}
                      step={0.1}
                      value={bCfg.custoBastaoMetro}
                      onValueChange={(custoBastaoMetro) => onChangeBannerConfig({ custoBastaoMetro })}
                      className="h-9 w-full rounded-lg border px-2 text-xs font-bold tabular-nums outline-none"
                      style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border-strong)" }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 3. PONTEIRAS E CORDÃO */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border p-3" style={{ borderColor: "var(--crm-border)", backgroundColor: "var(--crm-surface-muted)" }}>
                <label className="mb-1 flex cursor-pointer items-center gap-2 text-xs font-bold" style={{ color: "var(--crm-text)" }}>
                  <input
                    type="checkbox"
                    checked={bCfg.incluirPonteiras}
                    onChange={(e) => onChangeBannerConfig({ incluirPonteiras: e.target.checked })}
                    className="accent-[#6344f5]"
                  />
                  {t("Ponteiras Plásticas")}
                </label>
                <p className="text-[11px]" style={{ color: "var(--crm-text-subtle)" }}>
                  {t("2 pares (4 unidades brancas) para fechar os dois bastões.")}
                </p>
              </div>

              <div className="rounded-xl border p-3" style={{ borderColor: "var(--crm-border)", backgroundColor: "var(--crm-surface-muted)" }}>
                <label className="mb-1 flex cursor-pointer items-center gap-2 text-xs font-bold" style={{ color: "var(--crm-text)" }}>
                  <input
                    type="checkbox"
                    checked={bCfg.incluirCordao}
                    onChange={(e) => onChangeBannerConfig({ incluirCordao: e.target.checked })}
                    className="accent-[#6344f5]"
                  />
                  {t("Cordão de Nylon")}
                </label>
                <p className="text-[11px]" style={{ color: "var(--crm-text-subtle)" }}>
                  {cordaoMetrosPorPeca.toFixed(2)} m {t("para amarrar e pendurar o banner.")}
                </p>
              </div>
            </div>
          </div>

          {/* Coluna Visual e Resumo de Custos */}
          <div className="space-y-3.5 lg:col-span-5">
            {/* Visual SVG do Banner */}
            <div
              className="flex flex-col items-center justify-center rounded-xl border p-4 shadow-inner"
              style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
            >
              <svg width="220" height="230" viewBox="0 0 220 230" className="overflow-visible">
                {/* Cordão de sustentação triangular */}
                {bCfg.incluirCordao && (
                  <path
                    d="M 40 45 L 110 15 L 180 45"
                    fill="none"
                    stroke="#8b5cf6"
                    strokeWidth="2.5"
                    strokeDasharray="4 2"
                  />
                )}
                {/* Gancho / Argola no topo */}
                {bCfg.incluirCordao && (
                  <circle cx="110" cy="15" r="4.5" fill="none" stroke="#6344f5" strokeWidth="2.5" />
                )}

                {/* Bastão Superior com folga */}
                {bCfg.incluirBastao && (
                  <rect x="25" y="42" width="170" height="10" rx="3" fill="#d97706" stroke="#b45309" strokeWidth="1.5" />
                )}
                {/* Ponteiras superiores */}
                {bCfg.incluirPonteiras && (
                  <>
                    <circle cx="25" cy="47" r="5" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.5" />
                    <circle cx="195" cy="47" r="5" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.5" />
                  </>
                )}

                {/* Lona do Banner */}
                <rect x="35" y="48" width="150" height="135" rx="2" fill="#3b82f6" fillOpacity="0.12" stroke="#2563eb" strokeWidth="2" />

                {/* Linhas de solda da bolsa superior */}
                {bCfg.tipoBolsa !== "sem_bolsa" && (
                  <line x1="35" y1="62" x2="185" y2="62" stroke="#2563eb" strokeWidth="1.5" strokeDasharray="3 3" />
                )}

                {/* Texto ilustrativo no centro do banner */}
                <text x="110" y="115" textAnchor="middle" fill="var(--crm-text)" fontSize="12" fontWeight="bold">
                  {larguraCm} × {alturaCm} cm
                </text>
                <text x="110" y="132" textAnchor="middle" fill="var(--crm-text-muted)" fontSize="9.5">
                  Lona Front 440g
                </text>

                {/* Linhas de solda da bolsa inferior */}
                {bCfg.tipoBolsa !== "sem_bolsa" && (
                  <line x1="35" y1="170" x2="185" y2="170" stroke="#2563eb" strokeWidth="1.5" strokeDasharray="3 3" />
                )}

                {/* Bastão Inferior com folga */}
                {bCfg.incluirBastao && (
                  <rect x="25" y="180" width="170" height="10" rx="3" fill="#d97706" stroke="#b45309" strokeWidth="1.5" />
                )}
                {/* Ponteiras inferiores */}
                {bCfg.incluirPonteiras && (
                  <>
                    <circle cx="25" cy="185" r="5" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.5" />
                    <circle cx="195" cy="185" r="5" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.5" />
                  </>
                )}
              </svg>
            </div>

            {/* Caixa de Resumo de Custos dos Acessórios */}
            {podeVerCustos && (
              <div
                className="space-y-2 rounded-xl border p-3.5 text-xs shadow-xs"
                style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
              >
                <div className="flex items-center justify-between border-b pb-2" style={{ borderColor: "var(--crm-border)" }}>
                  <span className="font-bold text-xs" style={{ color: "var(--crm-text)" }}>
                    {t("Kit Bastão + Ponteira + Cordão")}
                  </span>
                  <span className="font-extrabold text-sm" style={{ color: "var(--crm-accent)" }}>
                    {formatBRL(custoKitPorPeca)} {t("/ un")}
                  </span>
                </div>
                <div className="space-y-1 text-[11px]" style={{ color: "var(--crm-text-muted)" }}>
                  <div className="flex justify-between">
                    <span>{t("Bastão:")} {bastaoTotalMetros.toFixed(2)} m</span>
                    <span>{formatBRL(custoBastaoTotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{t("Ponteiras:")} {quantidade * 2} pares</span>
                    <span>{formatBRL(custoPonteirasTotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{t("Cordão:")} {cordaoTotalMetros.toFixed(2)} m</span>
                    <span>{formatBRL(custoCordaoTotal)}</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODO LONA COM ILHÓS */}
      {isLona && (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
          {/* Configuração de Bainha e Ilhós */}
          <div className="space-y-3.5 lg:col-span-7">
            {/* 1. BAINHA COM SOLDA */}
            <div className="rounded-xl border p-3" style={{ borderColor: "var(--crm-border)", backgroundColor: "var(--crm-surface-muted)" }}>
              <div className="mb-1 flex items-center justify-between">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-bold" style={{ color: "var(--crm-text)" }}>
                  <input
                    type="checkbox"
                    checked={lCfg.reforcoBainha}
                    onChange={(e) => onChangeLonaConfig({ reforcoBainha: e.target.checked })}
                    className="accent-[#6344f5]"
                  />
                  {t("Bainha Reforçada com Solda Perimetral")}
                </label>
                <span className="text-[11px] font-semibold" style={{ color: "var(--crm-accent)" }}>
                  {t("+")} {lCfg.sobraBainhaCm} {t("cm em cada lado")}
                </span>
              </div>
              <p className="text-[11px]" style={{ color: "var(--crm-text-subtle)" }}>
                {t("Dobra de lona reforçada por solda eletrônica em todo o perímetro para evitar rasgos pelo vento.")}
              </p>
            </div>

            {/* 2. ESPAÇAMENTO DE ILHÓS */}
            <div className="rounded-xl border p-3" style={{ borderColor: "var(--crm-border)", backgroundColor: "var(--crm-surface-muted)" }}>
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider" style={{ color: "var(--crm-text)" }}>
                  {t("Distribuição de Ilhós")}
                </span>
                <span className="text-xs font-extrabold" style={{ color: "var(--crm-accent)" }}>
                  {ilhosPorPeca} {t("ilhós por peça")}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { id: "espacamento", label: t("A cada 30 cm") },
                  { id: "cantos", label: t("Apenas 4 Cantos") },
                  { id: "manual", label: t("Quantidade Manual") },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeLonaConfig({ modoIlhos: opt.id as LonaIlhosConfig["modoIlhos"] })}
                    className="rounded-lg border px-2.5 py-1.5 text-xs font-bold transition"
                    style={{
                      borderColor: lCfg.modoIlhos === opt.id ? "var(--crm-accent)" : "var(--crm-border)",
                      backgroundColor: lCfg.modoIlhos === opt.id ? "var(--crm-accent-soft)" : "var(--crm-surface)",
                      color: lCfg.modoIlhos === opt.id ? "var(--crm-accent)" : "var(--crm-text)",
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {lCfg.modoIlhos === "espacamento" && (
                <div className="mt-3">
                  <label className="mb-1 block text-[10.5px] font-semibold" style={{ color: "var(--crm-text-subtle)" }}>
                    {t("Espaçamento Máximo entre Ilhós (cm)")}
                  </label>
                  <NumericInput
                    integer
                    min={10}
                    max={200}
                    value={lCfg.espacamentoCm}
                    onValueChange={(espacamentoCm) => onChangeLonaConfig({ espacamentoCm })}
                    className="h-9 w-32 rounded-lg border px-2 text-xs font-bold tabular-nums outline-none"
                    style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border-strong)" }}
                  />
                </div>
              )}

              {lCfg.modoIlhos === "manual" && (
                <div className="mt-3">
                  <label className="mb-1 block text-[10.5px] font-semibold" style={{ color: "var(--crm-text-subtle)" }}>
                    {t("Quantidade Exata de Ilhós por Peça")}
                  </label>
                  <NumericInput
                    integer
                    min={1}
                    max={200}
                    value={lCfg.quantidadeManual}
                    onValueChange={(quantidadeManual) => onChangeLonaConfig({ quantidadeManual })}
                    className="h-9 w-32 rounded-lg border px-2 text-xs font-bold tabular-nums outline-none"
                    style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border-strong)" }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Visual SVG da Lona com Ilhós */}
          <div className="space-y-3.5 lg:col-span-5">
            <div
              className="flex flex-col items-center justify-center rounded-xl border p-4 shadow-inner"
              style={{ backgroundColor: "var(--crm-surface-muted)", borderColor: "var(--crm-border)" }}
            >
              <svg width="240" height="160" viewBox="0 0 240 160" className="overflow-visible">
                {/* Bainha externa */}
                <rect x="20" y="20" width="200" height="120" rx="3" fill="#2563eb" fillOpacity="0.08" stroke="#2563eb" strokeWidth="1.5" />
                {/* Linha tracejada da solda da bainha */}
                <rect x="28" y="28" width="184" height="104" rx="2" fill="none" stroke="#3b82f6" strokeWidth="1.2" strokeDasharray="3 3" />

                {/* Ilhós nos cantos */}
                <circle cx="26" cy="26" r="3.5" fill="#f8fafc" stroke="#475569" strokeWidth="1.5" />
                <circle cx="214" cy="26" r="3.5" fill="#f8fafc" stroke="#475569" strokeWidth="1.5" />
                <circle cx="26" cy="134" r="3.5" fill="#f8fafc" stroke="#475569" strokeWidth="1.5" />
                <circle cx="214" cy="134" r="3.5" fill="#f8fafc" stroke="#475569" strokeWidth="1.5" />

                {/* Ilhós intermediários se houver mais que 4 */}
                {ilhosPorPeca >= 8 && (
                  <>
                    <circle cx="88" cy="26" r="3.5" fill="#f8fafc" stroke="#475569" strokeWidth="1.5" />
                    <circle cx="152" cy="26" r="3.5" fill="#f8fafc" stroke="#475569" strokeWidth="1.5" />
                    <circle cx="88" cy="134" r="3.5" fill="#f8fafc" stroke="#475569" strokeWidth="1.5" />
                    <circle cx="152" cy="134" r="3.5" fill="#f8fafc" stroke="#475569" strokeWidth="1.5" />
                  </>
                )}
                {ilhosPorPeca >= 10 && (
                  <>
                    <circle cx="26" cy="80" r="3.5" fill="#f8fafc" stroke="#475569" strokeWidth="1.5" />
                    <circle cx="214" cy="80" r="3.5" fill="#f8fafc" stroke="#475569" strokeWidth="1.5" />
                  </>
                )}

                <text x="120" y="75" textAnchor="middle" fill="var(--crm-text)" fontSize="12" fontWeight="bold">
                  {larguraCm} × {alturaCm} cm
                </text>
                <text x="120" y="95" textAnchor="middle" fill="var(--crm-accent)" fontSize="10.5" fontWeight="semibold">
                  {ilhosPorPeca} {t("ilhós distribuídos")}
                </text>
              </svg>
            </div>

            {podeVerCustos && (
              <div
                className="flex items-center justify-between rounded-xl border p-3 text-xs shadow-xs"
                style={{ backgroundColor: "var(--crm-surface)", borderColor: "var(--crm-border)" }}
              >
                <div>
                  <span className="block font-bold" style={{ color: "var(--crm-text)" }}>
                    {t("Total de Ilhós no Lote:")} {ilhosTotal} {t("un")}
                  </span>
                  <span className="text-[11px]" style={{ color: "var(--crm-text-subtle)" }}>
                    {formatBRL(lCfg.custoIlhosUnitario)} {t("/ ilhós niquelado")}
                  </span>
                </div>
                <span className="text-sm font-extrabold" style={{ color: "var(--crm-accent)" }}>
                  {formatBRL(custoIlhosTotal)}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
