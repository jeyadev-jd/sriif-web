// Generates edge/routes.gen.ts: every src/app/api/**/route.api.ts with its URL pattern.
import { readdirSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
const root = "src/app/api", out = [];
const walk = (d) => readdirSync(d).forEach((f) => { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : f === "route.api.ts" && out.push(p); });
walk(root);
const rows = out.sort().map((p, i) => {
  const segs = relative(root, p).split("/").slice(0, -1);
  // static segments first so /forms/listed wins over /forms/[id]
  return { i, p, segs, rank: segs.map((s) => (s.startsWith("[") ? 1 : 0)).join("") };
}).sort((a, b) => a.rank.localeCompare(b.rank) || b.segs.length - a.segs.length);
const src = rows.map((r) => `import * as r${r.i} from "../${r.p.replace(/\.ts$/, "")}";`).join("\n") +
  `\nexport const routes: { segs: string[]; mod: Record<string, unknown> }[] = [\n` +
  rows.map((r) => `  { segs: ${JSON.stringify(r.segs)}, mod: r${r.i} },`).join("\n") + "\n];\n";
writeFileSync("edge/routes.gen.ts", src);
console.log(rows.length, "routes");
