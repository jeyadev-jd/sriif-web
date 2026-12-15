// Bundles the API into one ESM file for the Supabase Edge Function (Deno): supabase/functions/api/index.js
import { build } from "esbuild";
import { builtinModules } from "node:module";
import { execSync } from "node:child_process";
execSync("node edge/gen-routes.mjs", { stdio: "inherit" });
await build({
  entryPoints: ["edge/main.ts"], bundle: true, format: "esm", platform: "node", target: "es2022",
  outfile: "supabase/functions/api/index.js", minify: true, legalComments: "none",
  alias: { "next/headers": "./edge/next-headers-shim.ts", "server-only": "./edge/empty.ts", "@": "./src" },
  external: [...builtinModules, ...builtinModules.map((m) => `node:${m}`), "pg-native", "cloudflare:sockets"],
  define: { "process.env.NODE_ENV": '"production"', "process.env.NEXT_RUNTIME": '"edge"' },
  banner: { js: 'import{createRequire as __cr}from"node:module";import __proc from"node:process";import{Buffer as __Buf}from"node:buffer";globalThis.global??=globalThis;globalThis.setImmediate??=((f,...a)=>setTimeout(f,0,...a));globalThis.clearImmediate??=((t)=>clearTimeout(t));globalThis.process??=__proc;if(globalThis.process.pid==null)try{Object.defineProperty(globalThis.process,"pid",{value:1})}catch{};globalThis.Buffer??=__Buf;const require=__cr(import.meta.url);' },
  logLevel: "warning",
});
