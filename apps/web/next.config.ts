import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Nos paquets exportent du TypeScript brut (pas de build) : Next doit les compiler lui-même
  transpilePackages: ["@kairo/core", "@kairo/db", "@kairo/ui", "@kairo/i18n", "@kairo/brand"],
};

export default nextConfig;
