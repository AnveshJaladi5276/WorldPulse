import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { getSignedInEmail } from "@/lib/auth/serverSession";

export const metadata: Metadata = {
  title: "Dashboard — WORLD PULSE",
};

/** Only reachable with a session the backend has verified; everyone else goes back to sign in. */
export default async function DashboardPage() {
  const email = await getSignedInEmail();
  if (!email) redirect("/");
  return <Dashboard email={email} />;
}
