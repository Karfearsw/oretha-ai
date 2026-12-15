import { notFound } from "next/navigation";
import { getAdminUser } from "@/lib/admin";
import { MeleguetaPanel } from "@/components/melegueta/MeleguetaPanel";

/* /admin/melegueta — internal red-team panel. Admin allowlist
 * (ADMIN_EMAILS) only; everyone else gets 404. Standalone route
 * (outside the phone shell) so the panel can use the full 1200px
 * content cap on tablet/desktop. */

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Melegueta red team — Oretha AI",
  robots: { index: false, follow: false },
};

export default async function MeleguetaPage() {
  const admin = await getAdminUser();
  if (!admin) notFound();
  return <MeleguetaPanel />;
}
