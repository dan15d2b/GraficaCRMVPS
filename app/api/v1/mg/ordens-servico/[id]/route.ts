import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { handleMgRepoError } from "@/lib/metrikgraf/apiHelpers";
import {
  resolvePapelVisibilidade,
  sanitizarOrcamentoPorPapel,
} from "@/lib/metrikgraf/orcamentos/visibilidade";
import {
  atualizarOsComResultadoOrg,
  inativarOsOrg,
  loadSingleOrdemServicoOrg,
} from "@/lib/metrikgraf/ordens-servico/repo";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({ id: z.string().uuid("ID de Ordem de Serviço inválido.") });

type RouteCtx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "mg_ordens_servico" });
  if (!authz.ok) return authz.response;

  const parsedParams = paramsSchema.safeParse(await ctx.params);
  if (!parsedParams.success) {
    return fail("validation_failed", "ID de Ordem de Serviço inválido.", 422, { requestId });
  }

  try {
    const supabase = await createClient();
    const record = await loadSingleOrdemServicoOrg(
      supabase,
      authz.org.orgId,
      parsedParams.data.id,
    );
    if (!record) {
      return fail("not_found", "Ordem de Serviço não encontrada.", 404, { requestId });
    }
    const visRole = resolvePapelVisibilidade({
      role: authz.org.role,
      isPlatformAdmin: authz.user.is_platform_admin,
      support: Boolean(authz.user.support),
    });
    return ok(sanitizarOrcamentoPorPapel({ record }, visRole), { requestId });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao consultar Ordem de Serviço.");
  }
}

export async function PATCH(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "mg_ordens_servico" });
  if (!authz.ok) return authz.response;

  const parsedParams = paramsSchema.safeParse(await ctx.params);
  if (!parsedParams.success) {
    return fail("validation_failed", "ID de Ordem de Serviço inválido.", 422, { requestId });
  }
  const osId = parsedParams.data.id;

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail("validation_failed", "Corpo JSON inválido.", 422, { requestId });
  }
  const rawObj = body as Record<string, unknown>;

  if (rawObj.ativo === false) {
    const mgrCheck = await requireRole("manager", { requestId, resource: "mg_ordens_servico" });
    if (!mgrCheck.ok) return mgrCheck.response;
  }

  try {
    const supabase = await createClient();
    const result = await atualizarOsComResultadoOrg(
      supabase,
      authz.org.orgId,
      authz.user.id,
      osId,
      rawObj,
      {
        requestId,
        idioma: authz.user.idioma,
        usuarioNome: authz.user.full_name || authz.user.email || "Operador",
      },
    );

    const visRole = resolvePapelVisibilidade({
      role: authz.org.role,
      isPlatformAdmin: authz.user.is_platform_admin,
      support: Boolean(authz.user.support),
    });

    return ok(
      sanitizarOrcamentoPorPapel(
        {
          record: result.os,
          baixaExecutada: result.baixaExecutada,
          estoqueBaixadoEm: result.estoqueBaixadoEm,
          avisosEstoque: result.avisosEstoque,
          leadSincronizado: result.leadSincronizado,
          leadStageId: result.leadStageId,
          leadSyncWarning: result.leadSyncWarning,
        },
        visRole,
      ),
      { requestId },
    );
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao atualizar Ordem de Serviço.");
  }
}

export async function DELETE(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "mg_ordens_servico" });
  if (!authz.ok) return authz.response;

  const parsedParams = paramsSchema.safeParse(await ctx.params);
  if (!parsedParams.success) {
    return fail("validation_failed", "ID de Ordem de Serviço inválido.", 422, { requestId });
  }

  try {
    const supabase = await createClient();
    const res = await inativarOsOrg(
      supabase,
      authz.org.orgId,
      authz.user.id,
      parsedParams.data.id,
      requestId,
    );
    return ok(res, { requestId });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao cancelar/arquivar Ordem de Serviço.");
  }
}
