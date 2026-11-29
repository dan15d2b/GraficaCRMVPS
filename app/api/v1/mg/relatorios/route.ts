import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { fail, ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { handleMgRepoError } from "@/lib/metrikgraf/apiHelpers";
import { obterRelatoriosGraficaOrg } from "@/lib/metrikgraf/relatorios/repo";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const RelatoriosQuerySchema = z
  .object({
    de: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Data inicial inválida (esperado AAAA-MM-DD).")
      .optional(),
    ate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Data final inválida (esperado AAAA-MM-DD).")
      .optional(),
  })
  .refine((d) => !d.de || !d.ate || d.de <= d.ate, {
    message: "A data inicial não pode ser posterior à data final.",
    path: ["de"],
  });

export async function GET(req: NextRequest): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("manager", { requestId, resource: "mg_relatorios" });
  if (!authz.ok) return authz.response;

  const sp = req.nextUrl.searchParams;
  const rawDe = sp.get("de")?.trim() || undefined;
  const rawAte = sp.get("ate")?.trim() || undefined;

  const parsed = RelatoriosQuerySchema.safeParse({ de: rawDe, ate: rawAte });
  if (!parsed.success) {
    return fail(
      "validation_failed",
      parsed.error.issues[0]?.message ?? "Parâmetros de período inválidos.",
      422,
      { requestId, details: parsed.error.flatten() },
    );
  }

  try {
    const supabase = await createClient();
    const payload = await obterRelatoriosGraficaOrg(supabase, authz.org.orgId, parsed.data);
    return ok(payload, { requestId });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao gerar relatórios executivos da gráfica.");
  }
}
