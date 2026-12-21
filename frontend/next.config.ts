import type { NextConfig } from "next";

// STATIC_EXPORT=1 builds a static site for GitHub Pages (see .github/workflows/pages.yml).
// GitHub Pages serves a project site under /<repo>, so every URL needs that prefix.
const isStaticExport = process.env.STATIC_EXPORT === "1";
const basePath = process.env.PAGES_BASE_PATH ?? "/MediSense";

const nextConfig: NextConfig = isStaticExport
  ? {
      output: "export",
      basePath,
      // /app/ -> app/index.html, which GitHub Pages serves without extra config.
      trailingSlash: true,
      env: { NEXT_PUBLIC_STATIC_EXPORT: "1" },
    }
  : {
      // Old live-API routes moved under /live when the spec mockup took over "/".
      async redirects() {
        return [
          { source: "/patients/:id", destination: "/live/patients/:id", permanent: false },
          { source: "/reports/:id", destination: "/live/reports/:id", permanent: false },
          { source: "/pharmacies", destination: "/app/pharmacies", permanent: false },
        ];
      },
    };

export default nextConfig;
