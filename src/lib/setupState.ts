/**
 * Graceful degradation while a deploy's database migration is still
 * landing. If code that expects new tables/columns runs against a
 * database that has not been migrated yet, Prisma/libsql throws a
 * missing-table / missing-column error. That is a "setup finishing"
 * state for the user, not a 500 with a raw error — every surface that
 * can hit it returns this plain-language state instead.
 *
 * The build now migrates before deploying (scripts/
 * migrate-if-configured.mjs), so this is a safety net for the window
 * between a deploy starting and its migration finishing, or for a
 * database that was never migrated by hand.
 */

export const SETUP_PENDING_CODE = "setup_pending";

export const SETUP_FINISHING_MESSAGE =
  "Setup is still finishing on our side — give it a minute, then try again. Nothing you saved is lost.";

/**
 * True when an error means "the database schema is behind the code":
 * Prisma P2021 (table does not exist) / P2022 (column does not
 * exist), or the underlying SQLite/libsql wording when the adapter
 * surfaces it directly ("no such table: …", "no such column: …").
 * Deliberately narrow — other database errors stay real errors.
 */
export function isMissingSchemaError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const code = (err as { code?: unknown }).code;
  if (code === "P2021" || code === "P2022") return true;
  const message =
    err instanceof Error ? err.message : String((err as { message?: unknown }).message ?? "");
  return /no such (table|column)|table .+ does not exist|column .+ does not exist|unknown column/i.test(
    message,
  );
}

/**
 * 503 with the plain-language setup state. Never leaks raw errors.
 * Plain Response (not NextResponse) so this module stays importable
 * from smoke scripts outside Next.js.
 */
export function setupFinishingResponse(): Response {
  return Response.json(
    { ok: false, code: SETUP_PENDING_CODE, error: SETUP_FINISHING_MESSAGE },
    { status: 503 },
  );
}
