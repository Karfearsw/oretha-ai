import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        // The service worker must never be HTTP-cached, so a fixed
        // or killed worker reaches browsers on their next visit.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
  // Tinker Local (Docker) builds set NEXT_OUTPUT_STANDALONE=1 so Next
  // emits the self-contained server used by the Dockerfile. Cloud
  // builds leave it unset and keep the existing Vercel output.
  ...(process.env.NEXT_OUTPUT_STANDALONE === "1"
    ? {
        output: "standalone" as const,
        // Trace from the app root so Docker copies every runtime
        // dependency (including native libsql bits) into standalone.
        outputFileTracingRoot: process.cwd(),
      }
    : {}),
};

export default nextConfig;
