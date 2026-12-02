import type { NextConfig } from "next";

// Export estático: o Electron serve a pasta `out/` pelo protocolo app://
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true, // gera projects/index.html: o protocolo app:// resolve pasta + index.html
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
