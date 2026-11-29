"use client";

import React from "react";
import { useT } from "@/hooks/i18n/useT";
import { formatNumberBR } from "@/lib/metrikgraf/format";
import type {
  OsEstruturaMetalonSnapshot,
  OsPlanoSnapshot,
} from "@/lib/metrikgraf/validators/ordensServico";

function r1(v: number): number {
  return Math.round(v * 10) / 10;
}

/**
 * Diagrama Técnico Industrial P&B / Cinza em Escala Proporcional:
 * - Cota superior indicando largura e formato de máquina
 * - Cota lateral esquerda indicando altura
 * - Faixa vertical hachurada da PINÇA da impressora à esquerda (folhas planas)
 * - Peças numeradas (#1, #2, ...) com medida de produção bruta centralizada
 */
export function OsImpositionSvgA4({ plano }: { plano: OsPlanoSnapshot }) {
  const t = useT();
  const maxBoxW = 392;
  const maxBoxH = 166;
  const hatchId = `pinca_os_${plano.planoId.replace(/[^a-zA-Z0-9_-]/g, "_")}`;

  if (plano.substratoTipo === "bobina") {
    const mediaW = Math.max(20, plano.substratoLarguraCm);
    const drawLengthCm = Math.max(40, Math.min(mediaW * 2.2, plano.prodHCm * 2 + 20));
    const scale = Math.min(maxBoxW / drawLengthCm, maxBoxH / mediaW);
    const sw = r1(drawLengthCm * scale);
    const sh = r1(mediaW * scale);
    const sx = r1(48 + (maxBoxW - sw) / 2);
    const sy = r1(32 + (maxBoxH - sh) / 2);

    const pieceW = r1(plano.prodHCm * scale);
    const pieceH = r1(plano.prodWCm * scale);
    const cols = Math.max(1, plano.cols);
    const drawRows = Math.max(1, Math.min(3, Math.floor(sw / Math.max(14, pieceW + 3))));

    const rects: React.ReactNode[] = [];
    let num = 1;
    for (let r = 0; r < drawRows; r++) {
      for (let c = 0; c < cols; c++) {
        const px = r1(sx + 6 + r * (pieceW + 4));
        const py = r1(sy + 4 + c * (pieceH + 3));
        const pw = Math.max(14, Math.min(pieceW, sx + sw - px - 4));
        const ph = Math.max(12, Math.min(pieceH, sy + sh - py - 4));
        if (pw < 10 || ph < 10) continue;
        rects.push(
          <g key={num}>
            <rect
              x={px}
              y={py}
              width={pw}
              height={ph}
              rx="1.5"
              fill="#F1F5F9"
              stroke="#1E293B"
              strokeWidth="1.2"
              strokeDasharray="3,2"
            />
            <text
              x={px + pw / 2}
              y={py + ph / 2 + 2}
              textAnchor="middle"
              fontSize="8.5"
              fontWeight="800"
              fill="#0F172A"
            >
              #{num} ({formatNumberBR(plano.prodWCm, 1, 1)}×{formatNumberBR(plano.prodHCm, 1, 1)})
            </text>
          </g>,
        );
        num++;
      }
    }

    return (
      <svg viewBox="0 0 470 232" className="block h-auto w-full">
        <line x1={sx} y1="20" x2={sx + sw} y2="20" stroke="#475569" strokeWidth="1" />
        <text x={sx + sw / 2} y="14" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1E293B">
          {t("Sentido Bobina • Total Linear")} {formatNumberBR(plano.metrosLinearesBobina, 2, 2)} m ({formatNumberBR(plano.metrosQuadradosTotais, 2, 2)} m²)
        </text>
        <text
          x="18"
          y={sy + sh / 2}
          textAnchor="middle"
          fontSize="9.5"
          fontWeight="700"
          fill="#1E293B"
          transform={`rotate(-90 18 ${sy + sh / 2})`}
        >
          {t("Boca")} {formatNumberBR(mediaW, 0, 1)} cm
        </text>
        <rect x={sx} y={sy} width={sw} height={sh} rx="2" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.6" />
        {rects}
        <text x="235" y="218" textAnchor="middle" fontSize="8.3" fontWeight="600" fill="#475569">
          {t("Bobina")}: {cols} {t("faixa(s)")} ({plano.rotated ? t("Rot. 90°") : "0°"}) • {t("Sangria")} {plano.sangriaMm}mm
        </text>
      </svg>
    );
  }

  const sheetW = Math.max(10, plano.feedWCm || plano.cutWCm || plano.substratoLarguraCm);
  const sheetH = Math.max(10, plano.feedHCm || plano.cutHCm || plano.substratoAlturaCm);
  const scale = Math.min(maxBoxW / sheetW, maxBoxH / sheetH);
  const sw = r1(sheetW * scale);
  const sh = r1(sheetH * scale);
  const sx = r1(48 + (maxBoxW - sw) / 2);
  const sy = r1(32 + (maxBoxH - sh) / 2);

  const gripperCm = plano.substratoTipo === "folha" ? Math.max(0.6, plano.gripperMm / 10) : 0;
  const pincaPx = plano.substratoTipo === "folha" ? Math.min(26, Math.max(12, r1(gripperCm * scale))) : 0;
  const usableX = sx + pincaPx;

  const pieceDrawWCm = plano.rotated ? plano.prodHCm : plano.prodWCm;
  const pieceDrawHCm = plano.rotated ? plano.prodWCm : plano.prodHCm;
  const cols = Math.max(1, plano.cols);
  const rows = Math.max(1, plano.rows);

  const rawPw = r1(pieceDrawWCm * scale);
  const rawPh = r1(pieceDrawHCm * scale);
  const availW = Math.max(20, sw - pincaPx - 6);
  const availH = Math.max(20, sh - 6);
  const gap = 3;
  const cellW = Math.min(rawPw, (availW - (cols - 1) * gap) / cols);
  const cellH = Math.min(rawPh, (availH - (rows - 1) * gap) / rows);

  const totalToDraw = Math.min(24, Math.max(1, cols * rows));
  const pieces: React.ReactNode[] = [];
  let idx = 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (idx > totalToDraw) break;
      const px = r1(usableX + 3 + c * (cellW + gap));
      const py = r1(sy + 3 + r * (cellH + gap));
      const pw = Math.max(10, r1(cellW));
      const ph = Math.max(10, r1(cellH));

      pieces.push(
        <g key={idx}>
          <rect
            x={px}
            y={py}
            width={pw}
            height={ph}
            rx="1.5"
            fill="#F1F5F9"
            stroke="#1E293B"
            strokeWidth="1.2"
            strokeDasharray="3.5,2"
          />
          <text
            x={px + pw / 2}
            y={py + ph / 2 - (pw > 38 && ph > 28 ? 2 : -3)}
            textAnchor="middle"
            fontSize={pw > 45 ? "9.5" : "8"}
            fontWeight="800"
            fill="#0F172A"
          >
            #{idx}
          </text>
          {pw > 38 && ph > 28 && (
            <text
              x={px + pw / 2}
              y={py + ph / 2 + 8}
              textAnchor="middle"
              fontSize="7.5"
              fontWeight="600"
              fill="#475569"
            >
              {formatNumberBR(pieceDrawWCm, 1, 1)}×{formatNumberBR(pieceDrawHCm, 1, 1)}cm
            </text>
          )}
        </g>,
      );
      idx++;
    }
  }

  return (
    <svg viewBox="0 0 470 232" className="block h-auto w-full">
      <defs>
        <pattern
          id={hatchId}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line x1="0" y1="0" x2="0" y2="6" stroke="#94A3B8" strokeWidth="1.8" />
        </pattern>
      </defs>

      <line x1={sx} y1="20" x2={sx + sw} y2="20" stroke="#475569" strokeWidth="1" />
      <text x={sx + sw / 2} y="14" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1E293B">
        {formatNumberBR(sheetW, 0, 1)} cm ({plano.formatoCorteLabel})
      </text>

      <line x1="28" y1={sy} x2="28" y2={sy + sh} stroke="#475569" strokeWidth="1" />
      <text
        x="17"
        y={sy + sh / 2}
        textAnchor="middle"
        fontSize="9.5"
        fontWeight="700"
        fill="#1E293B"
        transform={`rotate(-90 17 ${sy + sh / 2})`}
      >
        {formatNumberBR(sheetH, 0, 1)} cm
      </text>

      <rect x={sx} y={sy} width={sw} height={sh} rx="2" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.6" />

      {pincaPx > 0 && (
        <g>
          <rect
            x={sx}
            y={sy}
            width={pincaPx}
            height={sh}
            fill={`url(#${hatchId})`}
            stroke="#64748B"
            strokeWidth="0.9"
          />
          <text
            x={sx + pincaPx / 2}
            y={sy + sh / 2}
            textAnchor="middle"
            fontSize="7"
            fontWeight="800"
            fill="#0F172A"
            transform={`rotate(-90 ${sx + pincaPx / 2} ${sy + sh / 2})`}
          >
            {t("PINÇA")} {plano.gripperMm}mm
          </text>
        </g>
      )}

      {pieces}

      <text x="235" y="218" textAnchor="middle" fontSize="8.3" fontWeight="600" fill="#475569">
        {t("Imposição:")} {plano.effectiveUp} {t("pçs/lado")} ({cols}×{rows} •{" "}
        {plano.rotated ? t("Rot. 90°") : "0°"}) • {t("Sangria")} {plano.sangriaMm}mm
      </text>
    </svg>
  );
}

/**
 * Diagrama Técnico P&B de Corte da Folha Inteira de Estoque na Guilhotina:
 * Mostra exatamente como a folha inteira (ex.: 66x96 cm) é dividida em N folhas de máquina.
 */
export function OsStockCutSvgA4({ plano }: { plano: OsPlanoSnapshot }) {
  const t = useT();
  const maxBoxW = 392;
  const maxBoxH = 166;
  const stockW = Math.max(10, plano.substratoLarguraCm);
  const stockH = Math.max(10, plano.substratoAlturaCm);
  const cutW = Math.max(5, Math.min(stockW, plano.cutWCm || stockW));
  const cutH = Math.max(5, Math.min(stockH, plano.cutHCm || stockH));

  const scale = Math.min(maxBoxW / stockW, maxBoxH / stockH);
  const sw = r1(stockW * scale);
  const sh = r1(stockH * scale);
  const sx = r1(48 + (maxBoxW - sw) / 2);
  const sy = r1(32 + (maxBoxH - sh) / 2);

  const colsNorm = Math.max(1, Math.floor((stockW + 0.05) / cutW));
  const rowsNorm = Math.max(1, Math.floor((stockH + 0.05) / cutH));
  const colsRot = Math.max(1, Math.floor((stockW + 0.05) / cutH));
  const rowsRot = Math.max(1, Math.floor((stockH + 0.05) / cutW));

  const useRot =
    colsNorm * rowsNorm < plano.cutParts && colsRot * rowsRot >= plano.cutParts;
  const partW = useRot ? cutH : cutW;
  const partH = useRot ? cutW : cutH;
  const cols = useRot ? colsRot : colsNorm;
  const rows = useRot ? rowsRot : rowsNorm;

  const pw = r1(partW * scale);
  const ph = r1(partH * scale);
  const targetParts = Math.max(1, Math.min(plano.cutParts, cols * rows, 24));
  const hatchId = `retalho_est_${plano.planoId.replace(/[^a-zA-Z0-9_-]/g, "_")}`;

  const cuts: React.ReactNode[] = [];
  let count = 1;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (count > targetParts) break;
      const cx = r1(sx + c * pw);
      const cy = r1(sy + r * ph);
      cuts.push(
        <g key={count}>
          <rect
            x={cx + 0.8}
            y={cy + 0.8}
            width={Math.max(6, pw - 1.6)}
            height={Math.max(6, ph - 1.6)}
            rx="1"
            fill="#F8FAFC"
            stroke="#0F172A"
            strokeWidth="1.15"
            strokeDasharray="4,2"
          />
          <text
            x={cx + pw / 2}
            y={cy + ph / 2 - (pw > 44 && ph > 24 ? 2 : -3)}
            textAnchor="middle"
            fontSize={pw > 50 ? "9.5" : "8"}
            fontWeight="800"
            fill="#0F172A"
          >
            #{count}
          </text>
          {pw > 44 && ph > 24 && (
            <text
              x={cx + pw / 2}
              y={cy + ph / 2 + 8}
              textAnchor="middle"
              fontSize="7.2"
              fontWeight="600"
              fill="#475569"
            >
              {formatNumberBR(partW, 0, 1)}×{formatNumberBR(partH, 0, 1)}
            </text>
          )}
        </g>,
      );
      count++;
    }
  }

  return (
    <svg viewBox="0 0 470 232" className="block h-auto w-full">
      <defs>
        <pattern
          id={hatchId}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
          patternTransform="rotate(45)"
        >
          <line x1="0" y1="0" x2="0" y2="6" stroke="#CBD5E1" strokeWidth="1.5" />
        </pattern>
      </defs>

      <line x1={sx} y1="20" x2={sx + sw} y2="20" stroke="#475569" strokeWidth="1" />
      <text x={sx + sw / 2} y="14" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1E293B">
        {t("Folha Inteira Estoque:")} {formatNumberBR(stockW, 0, 1)}×{formatNumberBR(stockH, 0, 1)} cm
      </text>

      <line x1="28" y1={sy} x2="28" y2={sy + sh} stroke="#475569" strokeWidth="1" />
      <text
        x="17"
        y={sy + sh / 2}
        textAnchor="middle"
        fontSize="9.5"
        fontWeight="700"
        fill="#1E293B"
        transform={`rotate(-90 17 ${sy + sh / 2})`}
      >
        {formatNumberBR(stockH, 0, 1)} cm
      </text>

      <rect
        x={sx}
        y={sy}
        width={sw}
        height={sh}
        rx="2"
        fill={`url(#${hatchId})`}
        stroke="#0F172A"
        strokeWidth="1.6"
      />
      {cuts}

      <text x="235" y="218" textAnchor="middle" fontSize="8.3" fontWeight="600" fill="#475569">
        {t("Guilhotina:")} {plano.folhasInteirasEstoque} {t("fl(s) estoque")} → {plano.cutParts}×{" "}
        {formatNumberBR(cutW, 0, 1)}×{formatNumberBR(cutH, 0, 1)} cm
      </text>
    </svg>
  );
}

/**
 * Diagrama Técnico P&B da Estrutura Metálica (Quadro Metalon + Montantes) para A4.
 */
export function OsMetalonSvgA4({ metalon }: { metalon: OsEstruturaMetalonSnapshot }) {
  const t = useT();
  const maxBoxW = 382;
  const maxBoxH = 158;
  const plateW = Math.max(10, metalon.larguraPlacaCm);
  const plateH = Math.max(10, metalon.alturaPlacaCm);
  const scale = Math.min(maxBoxW / plateW, maxBoxH / plateH);

  const pw = r1(plateW * scale);
  const ph = r1(plateH * scale);
  const px = r1(52 + (maxBoxW - pw) / 2);
  const py = r1(34 + (maxBoxH - ph) / 2);

  const fw = r1(Math.max(8, metalon.larguraCm * scale));
  const fh = r1(Math.max(8, metalon.alturaCm * scale));
  const fx = r1(px + Math.max(0, metalon.recuoPerimetralCm * scale));
  const fy = r1(py + Math.max(0, metalon.recuoPerimetralCm * scale));

  const railStroke = Math.max(2.2, Math.min(5, metalon.recuoPerimetralCm > 0 ? 3.2 : 3.6));

  const verts = metalon.posicoesVerticaisCm.map((posCm, idx) => {
    const x = r1(fx + (posCm / Math.max(1, metalon.larguraCm)) * fw);
    return (
      <line
        key={`mv-${idx}`}
        x1={x}
        y1={fy}
        x2={x}
        y2={fy + fh}
        stroke="#0F172A"
        strokeWidth={railStroke}
      />
    );
  });

  const horizs = metalon.posicoesHorizontaisCm.map((posCm, idx) => {
    const y = r1(fy + (posCm / Math.max(1, metalon.alturaCm)) * fh);
    return (
      <line
        key={`mh-${idx}`}
        x1={fx}
        y1={y}
        x2={fx + fw}
        y2={y}
        stroke="#0F172A"
        strokeWidth={railStroke}
      />
    );
  });

  return (
    <svg viewBox="0 0 470 232" className="block h-auto w-full">
      <line x1={fx} y1="20" x2={fx + fw} y2="20" stroke="#475569" strokeWidth="1" />
      <text x={fx + fw / 2} y="14" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="#1E293B">
        {t("Quadro Soldado:")} {formatNumberBR(metalon.larguraCm, 1, 1)}×{formatNumberBR(metalon.alturaCm, 1, 1)} cm
        {metalon.recuoPerimetralCm > 0
          ? ` (${t("Recuo")} ${formatNumberBR(metalon.recuoPerimetralCm, 1, 1)} ${t("cm/lado")})`
          : ""}
      </text>

      <line x1="28" y1={fy} x2="28" y2={fy + fh} stroke="#475569" strokeWidth="1" />
      <text
        x="17"
        y={fy + fh / 2}
        textAnchor="middle"
        fontSize="9.5"
        fontWeight="700"
        fill="#1E293B"
        transform={`rotate(-90 17 ${fy + fh / 2})`}
      >
        {formatNumberBR(metalon.alturaCm, 1, 1)} cm
      </text>

      <rect
        x={px}
        y={py}
        width={pw}
        height={ph}
        rx="2"
        fill="#F8FAFC"
        stroke="#94A3B8"
        strokeWidth="1.1"
        strokeDasharray="4,3"
      />

      <rect
        x={fx}
        y={fy}
        width={fw}
        height={fh}
        fill="none"
        stroke="#0F172A"
        strokeWidth={railStroke}
      />
      {verts}
      {horizs}

      {metalon.posicoesVerticaisCm.length >= 2 && (() => {
        const x1 = r1(fx + (metalon.posicoesVerticaisCm[0]! / Math.max(1, metalon.larguraCm)) * fw);
        const x2 = r1(fx + (metalon.posicoesVerticaisCm[1]! / Math.max(1, metalon.larguraCm)) * fw);
        const midX = (x1 + x2) / 2;
        const midY = fy + fh / 2;
        return (
          <g>
            <line x1={x1 + 2} y1={midY} x2={x2 - 2} y2={midY} stroke="#B45309" strokeWidth="1" strokeDasharray="2,2" />
            <rect x={midX - 28} y={midY - 8} width="56" height="14" rx="2" fill="#FFFFFF" stroke="#E2E8F0" />
            <text x={midX} y={midY + 2} textAnchor="middle" fontSize="7.5" fontWeight="800" fill="#92400E">
              {t("Vão")} {formatNumberBR(metalon.vaoVerticalCm, 0, 1)}cm
            </text>
          </g>
        );
      })()}

      <text x="235" y="218" textAnchor="middle" fontSize="8.8" fontWeight="600" fill="#475569">
        {metalon.perfilLabel} • {metalon.totalMontantesVerticaisPorQuadro} {t("montantes")} •{" "}
        {metalon.totalBarrasEstoque} {t("barra(s) 6,00 m")} ({formatNumberBR(metalon.pesoTotalKg, 1, 1)} kg)
      </text>
    </svg>
  );
}
