import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["mssql", "tedious"],
  outputFileTracingIncludes: {
    "/api/**": ["./certs/**"],
  },
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;
