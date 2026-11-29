import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShoppingCart, Wrench } from "lucide-react";
import { requireAuth, resolveActiveOrg } from "@/lib/auth/server";
import { ROLE_RANK } from "@/lib/auth/types";
import { traduzir } from "@/lib/i18n/dicionario";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Compras & Fornecedores" };

export default async function ComprasStubPage() {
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
        <h1 className="text-2xl font-semibold tracking-tight">{t("Compras & Fornecedores")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("Pedidos de compra de papel, chapas, insumos e recebimento automático.")}
        </p>
      </header>

      <div className="mx-auto flex w-full max-w-2xl flex-col items-center gap-4 rounded-2xl border bg-card p-8 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <ShoppingCart className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-base font-semibold">
            {t("Módulo de Compras & Fornecedores em implantação (Fase 6)")}
          </h2>
          <p className="text-sm text-muted-foreground">
            {t("O controle completo de requisições, ordens de compra e fornecedores será liberado na Fase 6 da integração.")}
          </p>
        </div>
        {isManager && (
          <Link
            href="/app/cadastros-tecnicos"
            className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold transition hover:bg-muted"
          >
            <Wrench className="h-3.5 w-3.5" />
            {t("Cadastros Técnicos")}
          </Link>
        )}
      </div>
    </div>
  );
}
