import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { DashboardApp } from "@/components/pulse/DashboardApp";
import { RocketArrival } from "@/components/auth/RocketArrival";
import { getSignedInEmail } from "@/lib/auth/serverSession";

export const metadata: Metadata = {
  title: "Dashboard — WORLD PULSE",
};

/** Only reachable with a session the backend has verified; everyone else goes back to sign in. */
export default async function DashboardPage() {
  const email = await getSignedInEmail();
  if (!email) redirect("/");
  return (
    <>
      <DashboardApp email={email} />
      {/* After a fresh sign-in, the rocket turns the code page away to reveal the dashboard. */}
      <RocketArrival />
    </>
  );
}
