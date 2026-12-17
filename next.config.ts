import type { NextConfig } from "next";

// Static demo for GitHub Pages: everything is exported to out/ and served from /ziyo-os-demo.
const basePath = process.env.DEMO_BASE_PATH ?? "/ziyo-os-demo";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
  poweredByHeader: false,
  reactStrictMode: true,
  turbopack: { rules: { "*.css": { loaders: ["@tailwindcss/turbopack"], as: "*.css" } } },
};

export default nextConfig;
