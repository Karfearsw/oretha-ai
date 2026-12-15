import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
