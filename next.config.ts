import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["mssql", "tedious"],
  poweredByHeader: false,
  reactStrictMode: true,
};

export default nextConfig;
