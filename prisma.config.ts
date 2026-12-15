import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "tsx --conditions=react-server prisma/seed.ts" },
  // generate (CI, GitHub Pages build) works without a database; migrate and seed need DATABASE_URL.
  // Migrations need a direct (session) connection; Supabase's pooled 6543 URL is for the running app.
  datasource: { url: process.env.DIRECT_URL ?? process.env.DATABASE_URL ?? "" },
});
