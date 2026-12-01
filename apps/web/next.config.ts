import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  transpilePackages: ["@voxa/shared"],
  async rewrites() {
    return [
      {
        source: "/@:username",
        destination: "/u/:username",
      },
      {
        source: "/%40:username",
        destination: "/u/:username",
      },
    ];
  },
};

export default nextConfig;
