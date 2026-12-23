import type { NextConfig } from "next";

// The browser only talks to this Next.js server, which passes /api/* on to
// FastAPI. One origin means the login cookie works without any CORS setup.
const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  // The backend answers "larger than 10 MB" itself, so let a bit more than that through.
  experimental: { proxyClientMaxBodySize: "20mb" },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
  async redirects() {
    return [{ source: "/pharmacies", destination: "/app/pharmacies", permanent: false }];
  },
};

export default nextConfig;
