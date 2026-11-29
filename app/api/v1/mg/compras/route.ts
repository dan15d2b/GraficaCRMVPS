import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { handleMgRepoError } from "@/lib/metrikgraf/apiHelpers";
import {
  criarFornecedorOrg,
  inativarFornecedorOrg,
  listarComprasOrg,
  registrarCompraOrg,
  stripSubstrateCostsForAgent,
} from "@/lib/metrikgraf/estoque/repo";
import {
  podeVerCustosMargem,
  resolvePapelVisibilidade,
} from "@/lib/metrikgraf/orcamentos/visibilidade";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const ComprasPostSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_fornecedor"),
    data: z.record(z.string(), z.unknown()),
  }),
  z.object({
    action: z.literal("delete_fornecedor"),
    data: z.object({ id: z.string().uuid("ID de fornecedor inválido.") }),
  }),
  z.object({
    action: z.literal("registrar_compra"),
    data: z.record(z.string(), z.unknown()),
  }),
]);

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "mg_compras" });
  if (!authz.ok) return authz.response;

  const visRole = resolvePapelVisibilidade({
    role: authz.org.role,
    isPlatformAdmin: authz.user.is_platform_admin,
    support: Boolean(authz.user.support),
  });
  const podeVerCustos = podeVerCustosMargem(visRole);

  try {
    const supabase = await createClient();
    const state = await listarComprasOrg(supabase, authz.org.orgId);

    if (!podeVerCustos) {
      return ok(
        {
          ...state,
          substrates: state.substrates.map(stripSubstrateCostsForAgent),
          insumos: state.insumos.map((i) => ({ ...i, custo_unitario: 0 })),
          compras: state.compras.map((c) => ({
            ...c,
            valor_total: 0,
            itens: c.itens.map((it) => ({
              ...it,
              custo_unitario: 0,
              subtotal: 0,
            })),
          })),
          podeVerCustos: false,
        },
        { requestId },
      );
    }

    return ok({ ...state, podeVerCustos: true }, { requestId });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao carregar compras e fornecedores.");
  }
}

export async function POST(req: NextRequest): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "mg_compras" });
  if (!authz.ok) return authz.response;

  const rawBody = await req.json().catch(() => null);
  const parsed = ComprasPostSchema.safeParse(rawBody);
  if (!parsed.success) {
    return fail(
      "validation_failed",
      parsed.error.issues[0]?.message ?? "Payload inválido em /api/v1/mg/compras.",
      422,
      { requestId, details: parsed.error.flatten() },
    );
  }

  const usuarioNome = authz.user.full_name || authz.user.email || "Compras";
  const supabase = await createClient();

  try {
    switch (parsed.data.action) {
      case "create_fornecedor": {
        const record = await criarFornecedorOrg(
          supabase,
          authz.org.orgId,
          authz.user.id,
          parsed.data.data,
          { requestId },
        );
        return ok(record, { requestId, status: 201 });
      }
      case "delete_fornecedor": {
        const res = await inativarFornecedorOrg(
          supabase,
          authz.org.orgId,
          authz.user.id,
          parsed.data.data.id,
          { requestId },
        );
        return ok(res, { requestId });
      }
      case "registrar_compra": {
        const mgrAuthz = await requireRole("manager", {
          requestId,
          resource: "mg_compras_nf",
        });
        if (!mgrAuthz.ok) return mgrAuthz.response;

        const record = await registrarCompraOrg(
          supabase,
          mgrAuthz.org.orgId,
          mgrAuthz.user.id,
          parsed.data.data,
          { requestId, usuarioNome },
        );
        return ok(record, { requestId, status: 201 });
      }
    }
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao processar operação de compra.");
  }
}
