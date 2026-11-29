import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { handleMgRepoError } from "@/lib/metrikgraf/apiHelpers";
import { salvarSnapshotComoContato } from "@/lib/metrikgraf/orcamentos/repo";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const paramsSchema = z.object({ id: z.string().uuid("ID de orçamento inválido.") });

type RouteCtx = { params: Promise<{ id: string }> };

export async function POST(_req: NextRequest, ctx: RouteCtx): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "mg_orcamentos" });
  if (!authz.ok) return authz.response;

  const parsedParams = paramsSchema.safeParse(await ctx.params);
  if (!parsedParams.success) {
    return fail("validation_failed", "ID de orçamento inválido.", 422, { requestId });
  }
  const orcamentoId = parsedParams.data.id;

  try {
    const supabase = await createClient();
    const res = await salvarSnapshotComoContato(
      supabase,
      authz.org.orgId,
      authz.user.id,
      orcamentoId,
    );

    await audit({
      action: "mg.orcamento_contact_created",
      actorUserId: authz.user.id,
      organizationId: authz.org.orgId,
      resourceType: "mg_orcamentos",
      resourceId: orcamentoId,
      requestId,
      metadata: {
        contact_id: res.contactId,
        created: res.created,
      },
    });

    return ok(res, { requestId });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao salvar cliente como contato no CRM.");
  }
}
