import { ApiError } from "@/lib/api/types";
import { fail } from "@/lib/api/wrappers";
import { RepoError } from "@/lib/metrikgraf/cadastros/repo";
import { OrgNaoOperanteError } from "@/lib/organizacao/operante";

export function handleMgRepoError(err: unknown, requestId: string, fallbackMessage: string) {
  if (err instanceof OrgNaoOperanteError) {
    return fail("org_suspended", err.message, 403, { requestId });
  }
  if (err instanceof ApiError) {
    return fail(err.code, err.message, err.status, {
      requestId,
      ...(err.details ? { details: err.details as Record<string, unknown> } : {}),
    });
  }
  if (err instanceof RepoError) {
    return fail(err.code, err.message, err.status, { requestId });
  }
  const message = err instanceof Error ? err.message : fallbackMessage;
  return fail("internal_error", message, 500, { requestId });
}
