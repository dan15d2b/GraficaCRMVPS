import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FiscalSettingsView } from "@/components/metrikgraf/configuracoes/FiscalSettingsView";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { roleAtLeast } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fiscal & Notas" };

export default async function FiscalSettingsPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");

  const isBypassPlatform = user.is_platform_admin && !user.support;
  if (!isBypassPlatform && !roleAtLeast(activeOrg.role, "manager")) {
    redirect("/403");
  }
  const t = (texto: string) => traduzir(texto, user.idioma);

  return (
    <div className="flex min-h-0 flex-col gap-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{t("Fiscal & Notas")}</h1>
        <p className="text-sm text-muted-foreground">
          {t(
            "Certificado A1, provedor fiscal (SEFAZ/Focus/PlugNotas), cobrança bancária e mapa O.S. → funil.",
          )}
        </p>
      </header>

      <FiscalSettingsView />
    </div>
  );
}
