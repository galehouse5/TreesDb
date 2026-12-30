import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // No other site may show this one in a frame (clickjacking).
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          // The maps' "find my location" button needs geolocation.
          { key: "Permissions-Policy", value: "geolocation=(self), camera=(), microphone=()" },
        ],
      },
    ];
  },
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
