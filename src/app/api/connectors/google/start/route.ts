import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  createGoogleAuthorization,
  googleConfigured,
  parseGoogleServices,
} from "@/lib/googleConnector";

export async function GET(req: Request) {
  const session = await getSessionUser();
  const url = new URL(req.url);
  if (!session) {
    return NextResponse.redirect(new URL("/signin?next=/profile", url.origin));
  }
  if (!googleConfigured()) {
    return NextResponse.redirect(
      new URL("/profile?connector=google&error=setup_needed", url.origin),
    );
  }
  const services = parseGoogleServices(url.searchParams.get("services"));
  const optionalScopeIds = (url.searchParams.get("options") ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (services.length === 0) {
    return NextResponse.redirect(
      new URL("/profile?connector=google&error=choose_service", url.origin),
    );
  }
  try {
    const authorizationUrl = await createGoogleAuthorization({
      userId: session.id,
      origin: url.origin,
      services,
      optionalScopeIds,
    });
    return NextResponse.redirect(authorizationUrl);
  } catch {
    return NextResponse.redirect(
      new URL("/profile?connector=google&error=start_failed", url.origin),
    );
  }
}
