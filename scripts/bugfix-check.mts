/* Bugfix smoke checks (Dec 15, 2026): passkey origins, missing-schema
 * detection, connector catalog completeness. No database, no network.
 * Run: node --experimental-strip-types scripts/bugfix-check.mts */
import { register } from "node:module";

register("./alias-loader.mjs", import.meta.url);

let failures = 0;
function check(name: string, ok: boolean, detail = "") {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

async function main() {
  const { PROD_ORIGINS, PROD_RP_ID, getRpConfig } = await import(
    "../src/lib/passkeys.ts"
  );
  const { isMissingSchemaError } = await import("../src/lib/setupState.ts");
  const { CONNECTOR_CATALOG, CONNECTOR_CATEGORIES } = await import(
    "../src/lib/connectorCatalog.ts"
  );

  /* Passkey origins: apex + www both verify, RP ID stays apex. */
  check(
    "prod origins include apex and www",
    PROD_ORIGINS.includes("https://aioretha.app") &&
      PROD_ORIGINS.includes("https://www.aioretha.app"),
    PROD_ORIGINS.join(", "),
  );
  check("prod RP ID is the apex domain", PROD_RP_ID === "aioretha.app");

  const savedEnv = { ...process.env };
  try {
    delete process.env.WEBAUTHN_RP_ID;
    delete process.env.WEBAUTHN_ORIGIN;
    process.env.NODE_ENV = "production";
    const prod = getRpConfig(new Request("https://www.aioretha.app/profile"));
    check(
      "production config verifies www origin",
      prod.rpID === "aioretha.app" &&
        prod.origins.includes("https://www.aioretha.app") &&
        prod.origins.includes("https://aioretha.app"),
      JSON.stringify(prod),
    );

    process.env.WEBAUTHN_ORIGIN = "https://staging.example.com/";
    const staging = getRpConfig(new Request("https://staging.example.com/"));
    check(
      "env origin override still wins",
      staging.origins.length === 1 &&
        staging.origins[0] === "https://staging.example.com" &&
        staging.rpID === "staging.example.com",
      JSON.stringify(staging),
    );
  } finally {
    process.env = savedEnv;
  }

  /* Missing-schema detection: narrow, no swallowing real errors. */
  check("P2021 detected", isMissingSchemaError({ code: "P2021" }));
  check("P2022 detected", isMissingSchemaError({ code: "P2022" }));
  check(
    "libsql no-such-table detected",
    isMissingSchemaError(new Error("no such table: PasskeyCredential")),
  );
  check(
    "libsql no-such-column detected",
    isMissingSchemaError(new Error("no such column: Connector.status")),
  );
  check(
    "unrelated errors not swallowed",
    !isMissingSchemaError(new Error("connection refused")) &&
      !isMissingSchemaError({ code: "P2002" }) &&
      !isMissingSchemaError(null) &&
      !isMissingSchemaError("no such table"),
  );

  /* Catalog completeness: all 38 profiles, unique ids, categories. */
  check(
    "catalog lists 38 connectors",
    CONNECTOR_CATALOG.length === 38,
    String(CONNECTOR_CATALOG.length),
  );
  check(
    "connector ids are unique",
    new Set(CONNECTOR_CATALOG.map((c) => c.id)).size ===
      CONNECTOR_CATALOG.length,
  );
  check(
    "every connector has a category in the category list",
    CONNECTOR_CATALOG.every((c) => CONNECTOR_CATEGORIES.includes(c.category)),
    CONNECTOR_CATEGORIES.join(", "),
  );
  check(
    "every connector has enables + permissions + setup steps",
    CONNECTOR_CATALOG.every(
      (c) =>
        c.enables.length > 0 &&
        c.permissions.length > 0 &&
        c.setupSteps.length > 0,
    ),
  );

  console.log(failures === 0 ? "\nAll checks passed." : `\n${failures} FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

void main();
