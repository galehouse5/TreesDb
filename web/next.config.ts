import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  async rewrites() {
    return {
      beforeFiles: [
        // Legacy answered the same address with JSON for XHR requests.
        {
          source: "/search",
          has: [{ type: "header" as const, key: "x-requested-with", value: "XMLHttpRequest" }],
          destination: "/api/search",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  experimental: {
    serverActions: {
      // Photo uploads (P3-08) go through a server action. Vercel functions
      // accept at most a 4.5 MB request body, so lib/photos/upload.ts caps
      // the file at 4 MB and this leaves room for the form's other fields.
      bodySizeLimit: "4.5mb",
    },
  },
};

export default nextConfig;
