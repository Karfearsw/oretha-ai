import { Suspense } from "react";
import { MuseDashboard } from "@/components/dashboard/MuseDashboard";

/* Signed-in Muse Dashboard (/dashboard). The free copy-paste prompt
 * stays at /muse-dashboard; this is the saved-to-account version,
 * reached from the Hub. Auth + setup gating come from the (mobile)
 * layout. */
export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <main className="pad-safe-top mx-auto w-full max-w-[75rem] px-4 pt-6">
          <p className="text-[14px] text-sand">Loading your dashboard…</p>
        </main>
      }
    >
      <MuseDashboard />
    </Suspense>
  );
}
