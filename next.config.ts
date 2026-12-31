import type { NextConfig } from "next";
import { structureUploadBodyLimit } from "./src/config/request-body-limits.ts";

function supabaseConnections(storage = false) {
  try {
    const endpoint = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
    if (endpoint.protocol === "https:" && !endpoint.username && !endpoint.password) {
      const direct =
        storage && /^[a-z0-9]+\.supabase\.co$/.test(endpoint.hostname)
          ? " " + endpoint.origin.replace(".supabase.co", ".storage.supabase.co")
          : "";
      return ` ${endpoint.origin} wss://${endpoint.host}${direct}`;
    }
    if (endpoint.origin === "http://127.0.0.1:54321") {
      return " http://127.0.0.1:54321 ws://127.0.0.1:54321";
    }
  } catch {
    return "";
  }
  return "";
}

// Isolated interaction coverage uses a separate build and never exposes test IDs to production.
const instrument = process.env.LIVESCHOOL_INTERACTION_TEST === "1";
if (instrument && (process.env.LIVESCHOOL_ENV !== "test" ||
    process.env.NEXT_PUBLIC_LIVESCHOOL_ENV !== "test" ||
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "http://127.0.0.1:54321" ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY !== "liveschool-teacher-guest-preview")) {
  throw new Error("Interaction builds require the dedicated loopback fixture");
}

const nextConfig: NextConfig = {
  ...(instrument ? {
    distDir: "test-results/registry-next",
    typescript: { tsconfigPath: "tsconfig.interactions.json" },
    webpack(config: Parameters<NonNullable<NextConfig["webpack"]>>[0]) {
      config.module.rules.unshift({
        test: /\.tsx$/,
        enforce: "pre",
        use: [process.cwd()+"/scripts/interaction-loader.cjs"],
      });
      return config;
    },
  } : {}),
  poweredByHeader: false,
  experimental: {
    cpus: 2,
    workerThreads: false,
    // One extra byte lets the proxy distinguish an oversized body from Next's truncated clone.
    proxyClientMaxBodySize: structureUploadBodyLimit + 1,
    serverActions: { bodySizeLimit: structureUploadBodyLimit },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "Content-Security-Policy",
            value: `default-src 'self'; script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://static.cloudflareinsights.com https://accounts.google.com/gsi/client; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style; img-src 'self' data: blob:${supabaseConnections()}; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://challenges.cloudflare.com https://accounts.google.com/gsi/${supabaseConnections(true)}; media-src 'self' blob:${supabaseConnections()}; frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://challenges.cloudflare.com https://accounts.google.com/gsi/; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'`,
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          // Native same-origin form submissions must preserve Origin for Server Actions.
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  // تعطيل تحسين الصور غير الضرورية للبناء الثابت
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
