import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NavHub } from "@/components/shell/NavHub";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";
import { modulosLigados } from "@/lib/instalacao/modulos";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Gráfica" };

/**
 * Hub do módulo Gráfica (MetrikGraf integrado).
 *
 * O sidebar fica com as 3 telas de uso diário (Orçamentos, Produção e
 * Financeiro) para respeitar a dobra de 900px; este hub apresenta o inventário
 * completo do módulo (incluindo Estoque & Retalhos, Compras, Cadastros
 * Técnicos, Custos RKW e Boas-Vindas Gráfica).
 */
export default async function GraficaHubPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (
    activeOrg &&
    !(user.is_platform_admin && !user.support) &&
    ROLE_RANK[activeOrg.role] < ROLE_RANK.agent
  ) {
    redirect("/403");
  }
  const idioma = user.idioma;

  return (
    <NavHub
      group="grafica"
      isPlatformAdmin={user.is_platform_admin && !user.support}
      role={activeOrg?.role ?? null}
      interfaceSettings={activeOrg?.interface_settings}
      modulosLigados={await modulosLigados(createAdminClient())}
      title={traduzir("Gráfica", idioma)}
      subtitle={traduzir(
        "Orçamentos técnicos, produção gráfica, custos RKW e cadastros industriais em um só lugar.",
        idioma,
      )}
      locale={idioma}
    />
  );
}
