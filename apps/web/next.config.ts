import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@voxa/shared"],
  async rewrites() {
    return [
      {
        source: "/@:username",
        destination: "/u/:username",
      },
    ];
  },
};

export default nextConfig;
