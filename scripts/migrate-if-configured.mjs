/* Self-migrating deploy: run database migrations as part of
 * `npm run build`, before Next.js builds, whenever a database is
 * configured. This is the fix for deploys shipping code whose tables
 * do not exist yet (dashboard/passkey/connector errors, Dec 2026):
 * merging + deploying is now enough — no separate manual migration
 * step to forget.
 *
 * Behaviour by DATABASE_URL:
 *   unset/empty          skip (local/CI build with no database)
 *   file:…               `prisma migrate deploy` (local SQLite, Tinker)
 *   libsql://, https://  scripts/apply-migrations-turso.mjs, because
 *   http://, wss://, ws://  the Prisma 7 CLI does not migrate remote
 *                        libsql/Turso URLs; that script applies the
 *                        same migration SQL and records it in
 *                        _prisma_migrations exactly as migrate deploy
 *                        would. Needs DATABASE_AUTH_TOKEN.
 *   anything else        fail loudly — guessing would risk deploying
 *                        against an unmigrated database.
 *
 * A migration failure fails the build (non-zero exit), so a broken
 * migration never ships code that expects tables that are not there.
 * Both paths are idempotent: already-applied migrations are skipped,
 * so re-running on every deploy (and Tinker's entrypoint migrating
 * again at container start) is harmless.
 *
 * ORETHA_SKIP_BUILD_MIGRATE=1 skips explicitly — the Tinker Docker
 * image build uses it because its build-time DATABASE_URL is a
 * placeholder; the entrypoint migrates the real data volume at
 * container start.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

if (process.env.ORETHA_SKIP_BUILD_MIGRATE === "1") {
  console.log(
    "[migrate] ORETHA_SKIP_BUILD_MIGRATE=1 — skipping build-time migration.",
  );
  process.exit(0);
}

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  console.log(
    "[migrate] DATABASE_URL is not set — skipping migration (build only).",
  );
  process.exit(0);
}

function run(label, args, env = process.env) {
  console.log(`[migrate] ${label}`);
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    env,
    stdio: "inherit",
  });
  if (result.error) {
    console.error(`[migrate] FAILED to start: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(
      `[migrate] FAILED (exit ${result.status ?? "signal"}). ` +
        "The build stops here so code never deploys against an " +
        "unmigrated database. Fix the migration/database above, then redeploy.",
    );
    process.exit(result.status ?? 1);
  }
}

if (databaseUrl.startsWith("file:")) {
  const prismaCli = join(root, "node_modules", "prisma", "build", "index.js");
  if (!existsSync(prismaCli)) {
    console.error(
      "[migrate] FAILED: Prisma CLI not found in node_modules — run npm install first.",
    );
    process.exit(1);
  }
  run("Applying migrations to the local database (prisma migrate deploy)…", [
    prismaCli,
    "migrate",
    "deploy",
  ]);
} else if (/^(libsql|https?|wss?):\/\//.test(databaseUrl)) {
  if (!process.env.DATABASE_AUTH_TOKEN?.trim()) {
    console.error(
      "[migrate] FAILED: DATABASE_URL is a remote libsql/Turso database " +
        "but DATABASE_AUTH_TOKEN is not set, so migrations cannot run. " +
        "Set DATABASE_AUTH_TOKEN (Vercel → Settings → Environment " +
        "Variables) and redeploy.",
    );
    process.exit(1);
  }
  // Token travels via the environment, never argv.
  run("Applying migrations to the Turso database…", [
    join(root, "scripts", "apply-migrations-turso.mjs"),
  ]);
} else {
  console.error(
    "[migrate] FAILED: DATABASE_URL has an unrecognised form, so the " +
      "build cannot tell how to migrate it. Expected file:… (local) " +
      "or libsql://… (Turso). Fix DATABASE_URL and redeploy.",
  );
  process.exit(1);
}

console.log("[migrate] Database is up to date.");
