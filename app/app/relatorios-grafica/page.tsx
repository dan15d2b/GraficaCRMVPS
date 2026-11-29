import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { BarChart2, Sliders } from "lucide-react";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Relatórios da Gráfica" };

export default async function RelatoriosGraficaStubPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  if (!(user.is_platform_admin && !user.support) && ROLE_RANK[activeOrg.role] < ROLE_RANK.manager) {
    redirect("/403");
  }
  const t = (texto: string) => traduzir(texto, user.idioma);

  return (
    <div className="flex min-h-0 flex-col gap-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{t("Relatórios da Gráfica")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("Rentabilidade por centro de custo RKW, conversão de orçamentos e giro de substratos.")}
        </p>
      </header>

      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 rounded-2xl border bg-card p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <BarChart2 className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold">
            {t("Relatórios Executivos da Gráfica em implantação (Fase 7)")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("Consulte enquanto isso os indicadores em tempo real por setor no Mapa de Custos RKW.")}
          </p>
        </div>
        <Link
          href="/app/rkw"
          className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition hover:bg-muted"
        >
          <Sliders className="h-3.5 w-3.5" />
          {t("Abrir Custos RKW")}
        </Link>
      </div>
    </div>
  );
}
