import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { handleMgRepoError } from "@/lib/metrikgraf/apiHelpers";
import {
  ajustarEstoqueOrg,
  criarInsumoEstoqueOrg,
  criarRetalhoEstoqueOrg,
  listarEstoqueOrg,
  usarRetalhoEstoqueOrg,
} from "@/lib/metrikgraf/estoque/repo";
import {
  podeVerCustosMargem,
  resolvePapelVisibilidade,
} from "@/lib/metrikgraf/orcamentos/visibilidade";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const EstoquePostSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create_insumo"),
    data: z.record(z.string(), z.unknown()),
  }),
  z.object({
    action: z.literal("create_retalho"),
    data: z.record(z.string(), z.unknown()),
  }),
  z.object({
    action: z.literal("use_retalho"),
    data: z.object({ id: z.string().uuid("ID do retalho inválido.") }),
  }),
  z.object({
    action: z.literal("adjust_stock"),
    data: z.record(z.string(), z.unknown()),
  }),
]);

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "mg_estoque" });
  if (!authz.ok) return authz.response;

  const visRole = resolvePapelVisibilidade({
    role: authz.org.role,
    isPlatformAdmin: authz.user.is_platform_admin,
    support: Boolean(authz.user.support),
  });
  const podeVerCustos = podeVerCustosMargem(visRole);

  try {
    const supabase = await createClient();
    const state = await listarEstoqueOrg(supabase, authz.org.orgId);

    if (!podeVerCustos) {
      return ok(
        {
          ...state,
          substrates: state.substrates.map((s) => ({ ...s, custo_unitario: 0 })),
          insumos: state.insumos.map((i) => ({ ...i, custo_unitario: 0 })),
          movimentacoes: state.movimentacoes.map((m) => ({ ...m, custo_unitario: 0 })),
          podeVerCustos: false,
        },
        { requestId },
      );
    }

    return ok({ ...state, podeVerCustos: true }, { requestId });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao carregar dados do estoque.");
  }
}

export async function POST(req: NextRequest): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "mg_estoque" });
  if (!authz.ok) return authz.response;

  const rawBody = await req.json().catch(() => null);
  const parsed = EstoquePostSchema.safeParse(rawBody);
  if (!parsed.success) {
    return fail(
      "validation_failed",
      parsed.error.issues[0]?.message ?? "Payload inválido em /api/v1/mg/estoque.",
      422,
      { requestId, details: parsed.error.flatten() },
    );
  }

  const usuarioNome = authz.user.full_name || authz.user.email || "Operador";
  const supabase = await createClient();

  try {
    switch (parsed.data.action) {
      case "create_insumo": {
        const record = await criarInsumoEstoqueOrg(
          supabase,
          authz.org.orgId,
          authz.user.id,
          parsed.data.data,
          { requestId, usuarioNome },
        );
        return ok(record, { requestId, status: 201 });
      }
      case "create_retalho": {
        const record = await criarRetalhoEstoqueOrg(
          supabase,
          authz.org.orgId,
          authz.user.id,
          parsed.data.data,
          { requestId, usuarioNome },
        );
        return ok(record, { requestId, status: 201 });
      }
      case "use_retalho": {
        const record = await usarRetalhoEstoqueOrg(
          supabase,
          authz.org.orgId,
          authz.user.id,
          parsed.data.data.id,
          { requestId, usuarioNome },
        );
        return ok(record, { requestId });
      }
      case "adjust_stock": {
        const res = await ajustarEstoqueOrg(
          supabase,
          authz.org.orgId,
          authz.user.id,
          parsed.data.data,
          { requestId, usuarioNome },
        );
        return ok(res, { requestId });
      }
    }
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao atualizar estoque.");
  }
}
