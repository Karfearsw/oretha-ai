import type { Metadata } from "next";
import { getSessionUser } from "@/lib/auth";
import { DictationPage } from "@/components/dictation/DictationPage";

export const metadata: Metadata = {
  title: "Koloqua — Free voice dictation that formats as you talk | Oretha AI",
  description:
    "Koloqua is free voice dictation by Oretha: talk and get clean, formatted text — spoken commands, filler removal, and your names spelled your way. No account needed.",
};

/**
 * Public /koloqua route. Anyone can dictate and format logged out; the
 * optional AI cleanup pass is the only signed-in piece (it rides the
 * user's Oretha model connection), so `signedIn` uses the same bar as
 * /forge: a session exists and setup is complete.
 */
export default async function KoloquaRoutePage() {
  const user = await getSessionUser();
  return <DictationPage signedIn={!!user && user.setupCompleted} />;
}
