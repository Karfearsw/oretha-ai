import type { Metadata } from "next";
import Link from "next/link";
import { OrethaMark } from "@/components/ui/OrethaMark";
import { getSessionUser } from "@/lib/auth";
import { isHandoffClient } from "@/lib/handoff";
import { HandoffSignIn } from "@/components/auth/HandoffSignIn";

export const metadata: Metadata = {
  title: "Sign in to Oretha",
  // A sign-in bridge for the desktop app — never index it, and the
  // one-time code must never leak through a referrer.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * Desktop sign-in handoff page. The desktop app opens this in the
 * system browser (passkeys can never run inside its webview), the
 * user signs in here, and a one-time code returns to the app via
 * the oretha:// deep link. Contract: docs/desktop-auth-handoff.md
 */
export default async function HandoffPage({
  searchParams,
}: {
  searchParams: Promise<{ client?: string }>;
}) {
  const { client } = await searchParams;

  return (
    <div className="relative mx-auto flex min-h-dvh w-full max-w-[32rem] flex-col pad-safe-top">
      <main className="flex flex-1 flex-col px-6 pb-10">
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <OrethaMark size={72} />
          <h1 className="font-display text-[26px] font-bold text-cream">
            Sign in to Oretha
          </h1>
          <p className="max-w-[300px] text-[13.5px] leading-snug text-sand">
            {isHandoffClient(client)
              ? "You're signing in to the Oretha app on this computer. We opened your browser to keep it secure."
              : "This page connects the Oretha app on your computer. Open it from the app to sign in."}
          </p>
        </div>

        {isHandoffClient(client) ? (
          <HandoffSignIn
            client={client}
            signedInName={(await getSessionUser())?.name ?? null}
          />
        ) : (
          <div className="glass-card flex w-full flex-col items-center gap-3 rounded-[20px] px-6 py-8 text-center">
            <p className="max-w-[320px] text-[14px] leading-snug text-sand">
              That app isn&apos;t supported yet. If you just want Oretha in
              this browser, sign in the usual way.
            </p>
            <Link
              href="/signin"
              className="flex min-h-13 w-full items-center justify-center rounded-[16px] bg-gold font-display text-[16px] font-semibold text-[#171106] transition active:scale-[0.98]"
            >
              Go to sign in
            </Link>
          </div>
        )}
      </main>
    </div>
  );
}
