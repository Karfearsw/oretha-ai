import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { completeGoogleAuthorization } from "@/lib/googleConnector";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.redirect(new URL("/signin?next=/profile", url.origin));
  }
  const providerError = url.searchParams.get("error");
  if (providerError) {
    return NextResponse.redirect(
      new URL("/profile?connector=google&error=cancelled", url.origin),
    );
  }
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) {
    return NextResponse.redirect(
      new URL("/profile?connector=google&error=invalid_callback", url.origin),
    );
  }
  try {
    const result = await completeGoogleAuthorization({
      userId: session.id,
      origin: url.origin,
      code,
      state,
    });
    const services = encodeURIComponent(result.services.join(","));
    return NextResponse.redirect(
      new URL(`/profile?connector=google&connected=${services}`, url.origin),
    );
  } catch {
    return NextResponse.redirect(
      new URL("/profile?connector=google&error=connect_failed", url.origin),
    );
  }
}
