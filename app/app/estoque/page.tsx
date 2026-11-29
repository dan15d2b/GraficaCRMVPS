import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Package, Wrench } from "lucide-react";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Estoque & Retalhos" };

export default async function EstoqueStubPage() {
  const user = await requireAuth();
  const activeOrg = await resolveActiveOrg(user);
  if (!activeOrg) redirect("/app");
  if (!(user.is_platform_admin && !user.support) && ROLE_RANK[activeOrg.role] < ROLE_RANK.agent) {
    redirect("/403");
  }
  const t = (texto: string) => traduzir(texto, user.idioma);
  const isManager =
    (user.is_platform_admin && !user.support) || ROLE_RANK[activeOrg.role] >= ROLE_RANK.manager;

  return (
    <div className="flex min-h-0 flex-col gap-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">{t("Estoque & Retalhos")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("Substratos, insumos e retalhos reaproveitáveis por dimensão e localização.")}
        </p>
      </header>

      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 rounded-2xl border bg-card p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Package className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold">
            {t("Módulo de Estoque & Banco de Retalhos em implantação (Fase 6)")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("Você já pode importar substratos e insumos do Zênite e configurar dimensões mínimas de retalho em Cadastros Técnicos.")}
          </p>
        </div>
        {isManager && (
          <Link
            href="/app/cadastros-tecnicos?tab=substratos"
            className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition hover:bg-muted"
          >
            <Wrench className="h-3.5 w-3.5" />
            {t("Abrir Substratos em Cadastros")}
          </Link>
        )}
      </div>
    </div>
  );
}
