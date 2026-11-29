import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { handleMgRepoError } from "@/lib/metrikgraf/apiHelpers";
import { listarCatalogoCalculoOrg } from "@/lib/metrikgraf/cadastros/repo";
import {
  calcularOrcamentoCompleto,
  calcularSimulacaoMultiQtd,
} from "@/lib/metrikgraf/orcamentos/calculator";
import { hydrateHiddenPricingForRestrictedRole } from "@/lib/metrikgraf/orcamentos/repo";
import {
  podeVerCustosMargem,
  resolvePapelVisibilidade,
  sanitizarOrcamentoPorPapel,
} from "@/lib/metrikgraf/orcamentos/visibilidade";
import { obterConfigFinanceiraOrg } from "@/lib/metrikgraf/rkw/repo";
import { OrcamentoCreateInputSchema } from "@/lib/metrikgraf/validators/orcamentos";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "mg_orcamentos" });
  if (!authz.ok) return authz.response;

  const rawBody = await req.json().catch(() => null);
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return fail("validation_failed", "Corpo JSON inválido para simulação.", 422, { requestId });
  }

  const bodyObj = rawBody as Record<string, unknown>;
  const normalizedDraftInput = {
    ...bodyObj,
    cliente: {
      ...(bodyObj.cliente && typeof bodyObj.cliente === "object"
        ? (bodyObj.cliente as Record<string, unknown>)
        : {}),
      nomeRazao:
        (bodyObj.cliente &&
        typeof bodyObj.cliente === "object" &&
        typeof (bodyObj.cliente as Record<string, unknown>).nomeRazao === "string" &&
        ((bodyObj.cliente as Record<string, unknown>).nomeRazao as string).trim().length >= 2
          ? (bodyObj.cliente as Record<string, unknown>).nomeRazao
          : typeof bodyObj.cliente_nome === "string" && bodyObj.cliente_nome.trim().length >= 2
            ? bodyObj.cliente_nome
            : "Simulação de Orçamento"),
    },
  };

  const parsed = OrcamentoCreateInputSchema.safeParse(normalizedDraftInput);
  if (!parsed.success) {
    return fail(
      "validation_failed",
      parsed.error.issues[0]?.message ?? "Dados inválidos para cálculo do orçamento.",
      422,
      { requestId, details: parsed.error.flatten() },
    );
  }

  const visRole = resolvePapelVisibilidade({
    role: authz.org.role,
    isPlatformAdmin: authz.user.is_platform_admin,
    support: Boolean(authz.user.support),
  });
  const podeVerCustos = podeVerCustosMargem(visRole);

  try {
    const supabase = await createClient();
    let calcInput = parsed.data;
    if (!podeVerCustos) {
      const existingQuoteId =
        bodyObj.isNew !== true && typeof bodyObj.id === "string" ? bodyObj.id : null;
      const hydrated = await hydrateHiddenPricingForRestrictedRole(
        supabase,
        authz.org.orgId,
        parsed.data,
        existingQuoteId,
      );
      calcInput = hydrated.payload;
    }

    const [catalog, configFinanceira] = await Promise.all([
      listarCatalogoCalculoOrg(supabase, authz.org.orgId),
      obterConfigFinanceiraOrg(supabase, authz.org.orgId),
    ]);

    const calculated = calcularOrcamentoCompleto(calcInput, catalog, configFinanceira);
    const includeMultiQtd = bodyObj.simularMultiQtd === true;
    const itemIdx =
      typeof bodyObj.multiQtdItemIndex === "number" && Number.isInteger(bodyObj.multiQtdItemIndex)
        ? bodyObj.multiQtdItemIndex
        : 0;
    const customQuantities = Array.isArray(bodyObj.multiQtdQuantities)
      ? bodyObj.multiQtdQuantities
          .map((q) => Number(q))
          .filter((q) => Number.isFinite(q) && q > 0)
      : undefined;
    const simulacaoMultiQtd = includeMultiQtd
      ? calcularSimulacaoMultiQtd(
          calcInput,
          itemIdx,
          customQuantities && customQuantities.length > 0
            ? customQuantities
            : [100, 250, 500, 1000, 2500, 5000],
          catalog,
          configFinanceira,
        )
      : undefined;

    const payload = sanitizarOrcamentoPorPapel(
      {
        calculated,
        ...(simulacaoMultiQtd ? { simulacaoMultiQtd } : {}),
        podeVerCustos,
      },
      visRole,
    );

    return ok(payload, { requestId });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao calcular orçamento técnico.");
  }
}
