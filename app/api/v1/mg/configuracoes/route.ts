import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { requireSupportWrite } from "@/lib/impersonate/support";
import { handleMgRepoError } from "@/lib/metrikgraf/apiHelpers";
import {
  obterConfiguracoesGraficaOrg,
  salvarConfiguracoesGraficaOrg,
} from "@/lib/metrikgraf/configuracoes/repo";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "mg_configuracoes" });
  if (!authz.ok) return authz.response;

  try {
    const supabase = await createClient();
    const config = await obterConfiguracoesGraficaOrg(
      supabase,
      authz.org.orgId,
      authz.org.name,
    );
    return ok(config, { requestId });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao carregar configurações fiscais e da gráfica.");
  }
}

async function handleSave(req: NextRequest): Promise<Response> {
  const supportDenied = await requireSupportWrite();
  if (supportDenied) return supportDenied;

  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "mg_configuracoes" });
  if (!authz.ok) return authz.response;

  const rawBody = await req.json().catch(() => null);
  if (!rawBody || typeof rawBody !== "object" || Array.isArray(rawBody)) {
    return fail("validation_failed", "Payload inválido para configurações.", 422, { requestId });
  }

  try {
    const supabase = await createClient();
    const saved = await salvarConfiguracoesGraficaOrg(
      supabase,
      authz.org.orgId,
      authz.user.id,
      rawBody,
      { requestId },
    );
    return ok(saved, { requestId });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao salvar configurações fiscais.");
  }
}

export async function POST(req: NextRequest): Promise<Response> {
  return handleSave(req);
}

export async function PUT(req: NextRequest): Promise<Response> {
  return handleSave(req);
}
