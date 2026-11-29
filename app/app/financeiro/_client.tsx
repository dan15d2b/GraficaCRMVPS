"use client";

import React from "react";
import { FinanceiroWorkspaceView } from "@/components/metrikgraf/financeiro/FinanceiroWorkspaceView";
import type { FiscalEmpresaCabecalho } from "@/components/metrikgraf/fiscal/FiscalDocumentoA4Modal";
import type {
  LeadFinanceiro,
  MetricasFinanceirasResumo,
} from "@/lib/financeiro/metricas";

interface FinanceiroClientProps {
  metricasIniciais: MetricasFinanceirasResumo;
  leads: LeadFinanceiro[];
  orgName?: string;
  empresaCabecalho?: FiscalEmpresaCabecalho;
}

export function FinanceiroClient({
  metricasIniciais,
  leads,
  orgName,
  empresaCabecalho,
}: FinanceiroClientProps) {
  return (
    <FinanceiroWorkspaceView
      metricasIniciais={metricasIniciais}
      leads={leads}
      orgName={orgName}
      empresaCabecalho={empresaCabecalho}
    />
  );
}
