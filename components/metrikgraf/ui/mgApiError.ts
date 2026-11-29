import { ApiError } from "@/lib/api/types";

/**
 * Extracts a user-facing error message from an `apiClient` exception (`ApiError` or `Error`),
 * returning the localized fallback message when no specific detail is present.
 */
export function extractMgApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError && err.message) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
