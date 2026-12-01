import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // CVs, photos and LinkedIn exports are uploaded through server actions, which allow 1 MB by default.
  experimental: { serverActions: { bodySizeLimit: "20mb" } },
  // The app moved to jobpipe.in: old addresses go there, except Google's ownership file, which must stay reachable.
  // Google's Connect Gmail screen names the address it returns to; this lets it be jobpipe.in, not the backend's.
  async rewrites() {
    return [
      { source: "/google/callback", destination: "https://cautious-sheep-495.convex.site/google/callback" },
      // One-click unsubscribe from the jobs emails, on our own domain.
      { source: "/unsubscribe", destination: "https://cautious-sheep-495.convex.site/unsubscribe" },
      // The founding-offer email's one-click answers (convex/http.ts).
      { source: "/offer", destination: "https://cautious-sheep-495.convex.site/offer" },
      // Tools that look for /favicon.ico (Claude's connector list, some crawlers) got a 404 and showed a placeholder (28 Nov).
      { source: "/favicon.ico", destination: "/jobpipe-icon.png" },
    ];
  },
  async redirects() {
    return [
      ...["myjobpipe.vercel.app", "www.jobpipe.in"].map((host) => ({
        source: "/:path((?!google1e06ebb533b6dcaa\\.html$).*)",
        has: [{ type: "host" as const, value: host }],
        destination: "https://jobpipe.in/:path",
        permanent: true,
      })),
      // Today lives at the home address; people type /today (19 Nov: it showed "page not found").
      { source: "/today", destination: "/", permanent: false },
      // Short links for posts (1 Dec): jobpipe.in/x looks clean; RememberSource and SignIn read utm_source.
      ...["x", "li", "ig", "yt", "fb", "wa"].map((p) => ({
        source: `/${p}`,
        destination: `/?utm_source=${p}`,
        permanent: false,
      })),
    ];
  },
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
