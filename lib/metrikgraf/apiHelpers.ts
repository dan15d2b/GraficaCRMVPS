import { fail } from "@/lib/api/wrappers";
import { RepoError } from "@/lib/metrikgraf/cadastros/repo";

export function handleMgRepoError(err: unknown, requestId: string, fallbackMessage: string) {
  if (err instanceof RepoError) {
    return fail(err.code, err.message, err.status, { requestId });
  }
  const message = err instanceof Error ? err.message : fallbackMessage;
  return fail("internal_error", message, 500, { requestId });
}
