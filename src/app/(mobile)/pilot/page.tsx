import { Suspense } from "react";
import { PilotPanel } from "@/components/pilot/PilotPanel";

/* Oretha Pilot control panel (/pilot). Signed-in via (mobile) layout.
 * The desktop companion does the driving; this is consent, session
 * control, approvals, and the transcript. */
export default function PilotPage() {
  return (
    <Suspense
      fallback={
        <main className="pad-safe-top mx-auto w-full max-w-[75rem] px-4 pt-6">
          <p className="text-[14px] text-sand">Loading Pilot…</p>
        </main>
      }
    >
      <PilotPanel />
    </Suspense>
  );
}
