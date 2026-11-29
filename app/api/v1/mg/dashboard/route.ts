import { randomUUID } from "node:crypto";
import { ok } from "@/lib/api/wrappers";
import { requireRole } from "@/lib/auth/require-role";
import { handleMgRepoError } from "@/lib/metrikgraf/apiHelpers";
import {
  podeVerCustosMargem,
  resolvePapelVisibilidade,
} from "@/lib/metrikgraf/orcamentos/visibilidade";
import { obterResumoPainelGraficaOrg } from "@/lib/metrikgraf/relatorios/repo";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  const requestId = randomUUID();
  const authz = await requireRole("agent", { requestId, resource: "mg_dashboard" });
  if (!authz.ok) return authz.response;

  const visRole = resolvePapelVisibilidade({
    role: authz.org.role,
    isPlatformAdmin: authz.user.is_platform_admin,
    support: Boolean(authz.user.support),
  });
  const podeVerFinanceiroCustos = podeVerCustosMargem(visRole);

  try {
    const supabase = await createClient();
    const resumo = await obterResumoPainelGraficaOrg(
      supabase,
      authz.org.orgId,
      podeVerFinanceiroCustos,
    );
    return ok(resumo, { requestId });
  } catch (err) {
    return handleMgRepoError(err, requestId, "Erro ao carregar resumo operacional da gráfica.");
  }
}
