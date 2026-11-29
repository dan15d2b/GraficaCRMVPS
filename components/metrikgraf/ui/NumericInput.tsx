"use client";

import React, { useState } from "react";
import { formatNumberBR, parseBRNumberInput } from "@/lib/metrikgraf/format";

export interface NumericInputProps {
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  integer?: boolean;
  /** Quando definido (ex.: 2 para moeda), exibe sempre com vírgula e N casas decimais (ex.: "4,80", "0,00"). */
  decimals?: number;
  /** Prefixo visual integrado dentro do campo (ex.: "R$"). */
  prefix?: string;
  /** Sufixo visual integrado dentro do campo (ex.: "%"). */
  suffix?: string;
  className?: string;
  style?: React.CSSProperties;
  placeholder?: string;
  "aria-label"?: string;
}

function formatForEditing(value: number, decimals?: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (decimals !== undefined) {
    return safe.toFixed(decimals).replace(".", ",");
  }
  return String(safe).replace(".", ",");
}

function formatForDisplay(value: number, integer: boolean, decimals?: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (decimals !== undefined) {
    return formatNumberBR(safe, decimals, decimals);
  }
  if (integer) {
    return String(Math.trunc(safe));
  }
  return String(safe).replace(".", ",");
}

/**
 * Campo numérico controlado em padrão brasileiro (vírgula decimal):
 * permite apagar tudo e digitar livremente durante o foco, e exibe formato limpo
 * (`0,00` / `70.224,00` quando `decimals` está definido) ao sair do campo.
 */
export function NumericInput({
  value,
  onValueChange,
  min,
  max,
  step = 1,
  integer = false,
  decimals,
  prefix,
  suffix,
  className,
  style,
  placeholder,
  "aria-label": ariaLabel,
}: NumericInputProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");

  const displayValue = focused ? draft : formatForDisplay(value, integer, decimals);

  const clampValue = (num: number): number => {
    const precision = decimals !== undefined ? 10 ** Math.max(2, decimals) : 1000;
    let next = integer ? Math.trunc(num) : Math.round(num * precision) / precision;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    return next;
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    setDraft(formatForEditing(value, decimals));
    setFocused(true);
    requestAnimationFrame(() => {
      e.target.select();
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setDraft(raw);

    const trimmed = raw.trim();
    if (
      trimmed === "" ||
      trimmed === "-" ||
      trimmed.endsWith(",") ||
      trimmed.endsWith(".")
    ) {
      return;
    }

    const parsed = parseBRNumberInput(trimmed);
    if (parsed === null) return;

    const val = integer ? Math.trunc(parsed) : parsed;
    if (min !== undefined && val < min) {
      return;
    }
    onValueChange(max !== undefined ? Math.min(max, val) : val);
  };

  const handleBlur = () => {
    const parsed = parseBRNumberInput(draft);
    if (parsed !== null) {
      onValueChange(clampValue(parsed));
    }
    setFocused(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.currentTarget.blur();
      return;
    }
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      const parsed = focused ? parseBRNumberInput(draft) : value;
      const base = parsed !== null ? parsed : value;
      const delta = e.key === "ArrowUp" ? step : -step;
      const next = clampValue(base + delta);
      setDraft(formatForEditing(next, decimals));
      onValueChange(next);
    }
  };

  if (prefix || suffix) {
    return (
      <div
        className={`flex items-center overflow-hidden ${className ?? ""}`}
        style={style}
      >
        {prefix && (
          <span
            className="shrink-0 select-none pr-1.5 text-[11px] font-semibold"
            style={{ color: "var(--crm-text-subtle)" }}
          >
            {prefix}
          </span>
        )}
        <input
          type="text"
          inputMode="decimal"
          value={displayValue}
          onFocus={handleFocus}
          onChange={handleChange}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          className="h-full min-w-0 flex-1 bg-transparent text-inherit outline-hidden"
          placeholder={placeholder}
          aria-label={ariaLabel}
        />
        {suffix && (
          <span
            className="shrink-0 select-none pl-1.5 text-[11px] font-semibold"
            style={{ color: "var(--crm-text-subtle)" }}
          >
            {suffix}
          </span>
        )}
      </div>
    );
  }

  return (
    <input
      type="text"
      inputMode="decimal"
      value={displayValue}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      className={className}
      style={style}
      placeholder={placeholder}
      aria-label={ariaLabel}
    />
  );
}
