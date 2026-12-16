import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DashboardApp } from "@/components/pulse/DashboardApp";

export const metadata: Metadata = {
  title: "Dashboard preview (development) — WORLD PULSE",
  robots: { index: false, follow: false },
};

/**
 * DEVELOPMENT ONLY. Shows the dashboard without signing in while authentication is integrated
 * separately. In a production build (`next build` / `next start`) this route is a 404, so it can
 * never become a way around sign-in. The real dashboard stays at /dashboard behind the session check.
 */
export default function DashboardPreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return <DashboardApp preview />;
}
