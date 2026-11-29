import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { handleMgRepoError } from "@/lib/metrikgraf/apiHelpers";
import {
  emitirDocumentoFiscalOuBoleto,
  listarDocumentosFiscaisOrg,
  vincularDadosFiscaisCliente,
} from "@/lib/metrikgraf/fiscal/repo";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "mg_documentos_fiscais" });
  if (!authz.ok) return authz.response;

  const osId = req.nextUrl.searchParams.get("os_id");

  try {
    const supabase = await createClient();
    const documentos = await listarDocumentosFiscaisOrg(supabase, authz.org.orgId, { osId });
    return ok({ documentos }, { requestId });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao listar documentos fiscais emitidos.");
  }
}

export async function POST(req: NextRequest): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "mg_documentos_fiscais" });
  if (!authz.ok) return authz.response;

  const rawBody = await req.json().catch(() => null);
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return fail("validation_failed", "Payload JSON inválido para emissão fiscal.", 422, {
      requestId,
    });
  }

  const bodyObj = rawBody as Record<string, unknown>;
  const usuarioNome = authz.user.full_name || authz.user.email || "Sistema";
  const supabase = await createClient();

  try {
    if (bodyObj.action === "vincular_cliente_fiscal") {
      const linked = await vincularDadosFiscaisCliente(
        supabase,
        authz.org.orgId,
        authz.user.id,
        bodyObj.data ?? bodyObj,
        { requestId },
      );
      return ok(linked, { requestId });
    }

    const adminSupabase = createAdminClient();
    const emitted = await emitirDocumentoFiscalOuBoleto(
      supabase,
      adminSupabase,
      authz.org.orgId,
      authz.user.id,
      bodyObj,
      { requestId, usuarioNome },
    );

    return ok(emitted, { requestId, status: 201 });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao emitir documento fiscal ou boleto.");
  }
}
