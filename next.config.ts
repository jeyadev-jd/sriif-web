import type { NextConfig } from "next";

// GITHUB_PAGES=1 builds a static site in ./out served under /sriif-web.
// STATIC_EXPORT=1: same static site at the domain root (Cloudflare Pages; /api is proxied to Supabase).
const pages = process.env.GITHUB_PAGES === "1" || process.env.STATIC_EXPORT === "1";
const basePath = process.env.GITHUB_PAGES === "1" ? "/sriif-web" : "";

// Security headers for every response. Event/form pages (/e) may be embedded on other sites; everything else may not.
const baseHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  ...(pages ? {} : {
    async headers() {
      return [
        { source: "/:path*", headers: baseHeaders },
        { source: "/((?!e$|e/).*)", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }, { key: "Content-Security-Policy", value: "base-uri 'self'; object-src 'none'; frame-ancestors 'self'; form-action 'self'" }] },
        // Event/form pages may be embedded only by this site and the origins in FORMS_EMBED_ORIGINS (space separated).
        { source: "/e", headers: [{ key: "Content-Security-Policy", value: `base-uri 'self'; object-src 'none'; form-action 'self'; frame-ancestors 'self' ${(process.env.FORMS_EMBED_ORIGINS ?? "").split(/[\s,]+/).filter((o) => /^https:\/\/[\w.-]+(:\d+)?$/.test(o)).join(" ")}`.trim() }] },
      ];
    },
  }),
  // Static export cannot use Partial Prerendering, so these are server-build only.
  cacheComponents: !pages,
  partialPrefetching: !pages,
  // GitHub Pages: static files. Otherwise a self-contained server for the Docker image (.next/standalone).
  ...(pages ? { output: "export", basePath, trailingSlash: true } : { output: "standalone" }),
  images: { unoptimized: pages },
  // Keep CLI-only Prisma packages and unused database engines out of the server bundle (Cloudflare size limit).
  outputFileTracingExcludes: { "*": ["node_modules/prisma/**", "node_modules/@prisma/dev/**", "node_modules/@electric-sql/**", "node_modules/@prisma/client/runtime/*.wasm*", "node_modules/@prisma/client/runtime/query_compiler_*"] },
  // API routes are named route.api.ts so the static GitHub Pages export (no server) leaves them out.
  pageExtensions: pages ? ["tsx", "ts"] : ["api.ts", "tsx", "ts"],
  // GitHub Pages is a public preview with no server: portal login is disabled there (NEXT_PUBLIC_PREVIEW).
  env: { NEXT_PUBLIC_BASE_PATH: basePath, NEXT_PUBLIC_PREVIEW: process.env.GITHUB_PAGES === "1" ? "1" : "" },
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
