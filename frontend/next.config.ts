import type { NextConfig } from "next";

// Prototype microservices (see backend/container-compose.yml). Override hosts with env vars if needed.
const services = {
  access: process.env.ACCESS_URL ?? "http://localhost:8001",
  payment: process.env.PAYMENT_URL ?? "http://localhost:8004",
  content: process.env.CONTENT_URL ?? "http://localhost:8006", // mock of the media team's service
};

const nextConfig: NextConfig = {
  experimental: {
    useTypeScriptCli: false,
  },
  async rewrites() {
    return [
      { source: "/api/access", destination: `${services.access}/api/access` },
      { source: "/api/checkout/:path*", destination: `${services.payment}/api/checkout/:path*` },
      { source: "/api/checkout", destination: `${services.payment}/api/checkout` },
      { source: "/api/subscriptions/:path*", destination: `${services.access}/api/subscriptions/:path*` },
      { source: "/api/subscriptions", destination: `${services.access}/api/subscriptions` },
      { source: "/api/payments/:path*", destination: `${services.payment}/api/payments/:path*` },
      { source: "/api/learning/lessons/:id/playback", destination: `${services.content}/api/learning/lessons/:id/playback` },
      { source: "/api/documents/:id", destination: `${services.content}/api/documents/:id` },
    ];
  },
};

export default nextConfig;
