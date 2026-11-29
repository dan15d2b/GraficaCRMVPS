"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { INPUT_BASE } from "@/components/metrikgraf/cadastros/CadastrosShared";
import { useT } from "@/hooks/i18n/useT";

export interface SearchableSelectOption {
  value: string;
  label: string;
  group?: string;
  subtitle?: string;
  rightText?: string;
  searchText?: string;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyLabel?: string;
  allowClear?: boolean;
  clearLabel?: string;
  resetOnSelect?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function SearchableSelect({
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder,
  emptyLabel,
  allowClear = false,
  clearLabel,
  resetOnSelect = false,
  disabled = false,
  ariaLabel,
}: SearchableSelectProps) {
  const t = useT();
  const placeholderText = placeholder ?? t("Selecionar...");
  const searchPlaceholderText = searchPlaceholder ?? t("Buscar pelo nome...");
  const emptyText = emptyLabel ?? t("Nenhum item encontrado.");
  const clearText = clearLabel ?? t("Limpar seleção");

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedOption = useMemo(
    () => (resetOnSelect ? undefined : options.find((opt) => opt.value === value)),
    [options, resetOnSelect, value]
  );

  const filteredOptions = useMemo(() => {
    const q = normalizeText(query.trim());
    if (!q) return options;
    const tokens = q.split(/\s+/).filter(Boolean);
    return options.filter((opt) => {
      const hay = normalizeText(
        `${opt.label} ${opt.group ?? ""} ${opt.subtitle ?? ""} ${opt.rightText ?? ""} ${opt.searchText ?? ""}`
      );
      return tokens.every((token) => hay.includes(token));
    });
  }, [options, query]);

  const groupedOptions = useMemo(() => {
    const groups: Array<{ group: string | null; items: SearchableSelectOption[] }> = [];
    const indexMap = new Map<string, number>();

    for (const opt of filteredOptions) {
      const key = opt.group ?? "";
      const existingIdx = indexMap.get(key);
      if (existingIdx !== undefined) {
        groups[existingIdx]!.items.push(opt);
      } else {
        indexMap.set(key, groups.length);
        groups.push({ group: opt.group ?? null, items: [opt] });
      }
    }
    return groups;
  }, [filteredOptions]);

  useEffect(() => {
    if (!open) return;

    const rafId = requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });

    const handleMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setQuery("");
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setQuery("");
      }
    };

    document.addEventListener("mousedown", handleMouseDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener("mousedown", handleMouseDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleSelect = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
    setQuery("");
  };

  return (
    <div ref={containerRef} className="relative min-w-0 flex-1">
      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-label={ariaLabel ?? placeholderText}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => {
            if (prev) setQuery("");
            return !prev;
          });
        }}
        className={`${INPUT_BASE} flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60`}
        style={{
          backgroundColor: "var(--crm-surface-muted)",
          borderColor: open ? "var(--crm-accent)" : "var(--crm-border-strong)",
          color: selectedOption ? "var(--crm-text)" : "var(--crm-text-muted)",
        }}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <Search
            className="h-3.5 w-3.5 shrink-0"
            style={{ color: open ? "var(--crm-accent)" : "var(--crm-text-subtle)" }}
          />
          <span className="truncate font-medium">
            {selectedOption ? selectedOption.label : placeholderText}
          </span>
        </span>
        {selectedOption?.rightText && (
          <span
            className="hidden shrink-0 font-mono text-[11px] sm:inline"
            style={{ color: "var(--crm-text-subtle)" }}
          >
            {selectedOption.rightText}
          </span>
        )}
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform duration-150 [transition-timing-function:var(--crm-ease-out)] ${open ? "rotate-180" : ""}`}
          style={{ color: "var(--crm-text-subtle)" }}
        />
      </button>

      {open && (
        <div
          className="crm-popover-panel absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-xl border shadow-xl"
          style={
            {
              backgroundColor: "var(--crm-surface)",
              borderColor: "var(--crm-border-strong)",
              "--popover-origin": "top center",
            } as React.CSSProperties
          }
        >
          <div
            className="flex items-center gap-2 border-b px-3 py-2"
            style={{
              backgroundColor: "var(--crm-surface-muted)",
              borderColor: "var(--crm-border)",
            }}
          >
            <Search className="h-3.5 w-3.5 shrink-0" style={{ color: "var(--crm-accent)" }} />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={searchPlaceholderText}
              className="w-full bg-transparent text-xs outline-hidden"
              style={{ color: "var(--crm-text)" }}
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  searchInputRef.current?.focus();
                }}
                aria-label={t("Limpar busca")}
                className="rounded-sm p-0.5 transition hover:opacity-80"
                style={{ color: "var(--crm-text-subtle)" }}
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-72 overflow-y-auto py-1">
            {allowClear && !query.trim() && (
              <button
                type="button"
                onClick={() => handleSelect("")}
                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:opacity-90"
                style={{
                  backgroundColor: !value ? "var(--crm-accent-soft)" : "transparent",
                  color: !value ? "var(--crm-accent)" : "var(--crm-text-muted)",
                }}
              >
                <span className="truncate font-medium">{clearText}</span>
                {!value && <Check className="h-3.5 w-3.5 shrink-0" />}
              </button>
            )}

            {filteredOptions.length === 0 ? (
              <div className="px-3 py-5 text-center text-xs" style={{ color: "var(--crm-text-subtle)" }}>
                {emptyText}
              </div>
            ) : (
              groupedOptions.map((grp) => (
                <div key={grp.group ?? "__ungrouped"}>
                  {grp.group && (
                    <div
                      className="sticky top-0 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider"
                      style={{
                        backgroundColor: "var(--crm-surface-muted)",
                        color: "var(--crm-text-subtle)",
                      }}
                    >
                      {grp.group}
                    </div>
                  )}
                  {grp.items.map((opt) => {
                    const isSelected = !resetOnSelect && opt.value === value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => handleSelect(opt.value)}
                        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:opacity-95"
                        style={{
                          backgroundColor: isSelected ? "var(--crm-accent-soft)" : "transparent",
                          color: isSelected ? "var(--crm-accent)" : "var(--crm-text)",
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-medium">{opt.label}</div>
                          {opt.subtitle && (
                            <div
                              className="truncate text-[10.5px]"
                              style={{ color: "var(--crm-text-subtle)" }}
                            >
                              {opt.subtitle}
                            </div>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          {opt.rightText && (
                            <span
                              className="whitespace-nowrap font-mono text-[11px]"
                              style={{ color: isSelected ? "var(--crm-accent)" : "var(--crm-text-muted)" }}
                            >
                              {opt.rightText}
                            </span>
                          )}
                          {isSelected && <Check className="h-3.5 w-3.5 shrink-0" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
