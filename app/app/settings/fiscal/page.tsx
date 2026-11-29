import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Receipt, Sparkles } from "lucide-react";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fiscal & Notas" };

export default async function FiscalSettingsStubPage() {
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
        <h1 className="text-2xl font-semibold tracking-tight">{t("Fiscal & Notas")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("Certificado A1, provedor fiscal (SEFAZ/Focus/PlugNotas), cobrança bancária e impostos.")}
        </p>
      </header>

      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 rounded-2xl border bg-card p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Receipt className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold">
            {t("Painel Fiscal Avançado em implantação (Fase 7)")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("Você já pode definir o regime tributário, provedor NF-e/NFS-e e provedor de cobrança em Boas-Vindas Gráfica.")}
          </p>
        </div>
        <Link
          href="/app/boas-vindas-grafica"
          className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition hover:bg-muted"
        >
          <Sparkles className="h-3.5 w-3.5" />
          {t("Configurar em Boas-Vindas Gráfica")}
        </Link>
      </div>
    </div>
  );
}
