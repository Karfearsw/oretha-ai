import { NextResponse } from "next/server";
import { tinkerStatus } from "@/lib/tinker";

/* GET /api/health — cheap liveness check for Docker/self-hosting.
 * No database query and no secrets: it only proves the web server is
 * answering and reports whether this is a Tinker Local install. */
export async function GET() {
  const tinker = tinkerStatus();
  return NextResponse.json(
    {
      ok: true,
      service: "oretha-ai",
      mode: tinker.enabled ? "tinker-local" : "cloud",
      localModel: tinker.localModel,
      model: tinker.model,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
