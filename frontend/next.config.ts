import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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
