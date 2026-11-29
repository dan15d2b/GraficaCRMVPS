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
  atualizarStatusPagamentoOsOrg,
  registrarPagamentoOsOrg,
  removerPagamentoOsOrg,
} from "@/lib/metrikgraf/ordens-servico/repo";
import { OsPagamentoStatusEnum } from "@/lib/metrikgraf/validators/ordensServico";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({ id: z.string().uuid("ID de Ordem de Serviço inválido.") });

const patchPagamentoSchema = z.object({
  pagamentoId: z.string().uuid("ID de pagamento inválido."),
  status: OsPagamentoStatusEnum,
});

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "mg_os_pagamentos" });
  if (!authz.ok) return authz.response;

  const parsedParams = paramsSchema.safeParse(await ctx.params);
  if (!parsedParams.success) {
    return fail("validation_failed", "ID de Ordem de Serviço inválido.", 422, { requestId });
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return fail("validation_failed", "Corpo JSON inválido.", 422, { requestId });
  }

  try {
    const supabase = await createClient();
    const res = await registrarPagamentoOsOrg(
      supabase,
      authz.org.orgId,
      authz.user.id,
      parsedParams.data.id,
      body,
      { requestId },
    );

    const visRole = resolvePapelVisibilidade({
      role: authz.org.role,
      isPlatformAdmin: authz.user.is_platform_admin,
      support: Boolean(authz.user.support),
    });

    return ok(
      sanitizarOrcamentoPorPapel(
        {
          record: res.os,
          pagamentoId: res.pagamentoId,
          financeiroLancamentoId: res.financeiroLancamentoId,
          financeiro: res.financeiro,
        },
        visRole,
      ),
      { requestId, status: 201 },
    );
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao registrar pagamento da Ordem de Serviço.");
  }
}

export async function PATCH(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "mg_os_pagamentos" });
  if (!authz.ok) return authz.response;

  const parsedParams = paramsSchema.safeParse(await ctx.params);
  if (!parsedParams.success) {
    return fail("validation_failed", "ID de Ordem de Serviço inválido.", 422, { requestId });
  }

  const body = await req.json().catch(() => null);
  const parsedBody = patchPagamentoSchema.safeParse(body);
  if (!parsedBody.success) {
    return fail("validation_failed", "Dados inválidos para atualizar pagamento.", 422, {
      requestId,
    });
  }

  try {
    const supabase = await createClient();
    const record = await atualizarStatusPagamentoOsOrg(
      supabase,
      authz.org.orgId,
      authz.user.id,
      parsedParams.data.id,
      parsedBody.data.pagamentoId,
      parsedBody.data.status,
      requestId,
    );
    const visRole = resolvePapelVisibilidade({
      role: authz.org.role,
      isPlatformAdmin: authz.user.is_platform_admin,
      support: Boolean(authz.user.support),
    });
    return ok(sanitizarOrcamentoPorPapel({ record }, visRole), { requestId });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao atualizar pagamento da Ordem de Serviço.");
  }
}

export async function DELETE(req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "mg_os_pagamentos" });
  if (!authz.ok) return authz.response;

  const parsedParams = paramsSchema.safeParse(await ctx.params);
  if (!parsedParams.success) {
    return fail("validation_failed", "ID de Ordem de Serviço inválido.", 422, { requestId });
  }

  const pagamentoId = req.nextUrl.searchParams.get("pagamentoId") ?? "";
  const parsedPag = z.string().uuid("Informe pagamentoId válido.").safeParse(pagamentoId);
  if (!parsedPag.success) {
    return fail("validation_failed", "Informe pagamentoId válido.", 422, { requestId });
  }

  try {
    const supabase = await createClient();
    const record = await removerPagamentoOsOrg(
      supabase,
      authz.org.orgId,
      authz.user.id,
      parsedParams.data.id,
      parsedPag.data,
      requestId,
    );
    const visRole = resolvePapelVisibilidade({
      role: authz.org.role,
      isPlatformAdmin: authz.user.is_platform_admin,
      support: Boolean(authz.user.support),
    });
    return ok(sanitizarOrcamentoPorPapel({ record }, visRole), { requestId });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao remover pagamento da Ordem de Serviço.");
  }
}
