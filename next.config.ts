import type { NextConfig } from "next";
import { API_ORIGIN } from "./lib/auth/apiOrigin";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    // The browser calls /api/auth/* on this site; Next.js forwards it to the FastAPI backend.
    // Same origin means the httpOnly session cookie is first-party and needs no CORS.
    return [
      { source: "/api/auth/:path*", destination: `${API_ORIGIN}/auth/:path*` },
      // News (public) and My Pulse (needs the session cookie). /ingest is NOT proxied: automation calls the API directly.
      { source: "/api/news/:path*", destination: `${API_ORIGIN}/news/:path*` },
      { source: "/api/me/:path*", destination: `${API_ORIGIN}/me/:path*` },
    ];
  },
};

export default nextConfig;
