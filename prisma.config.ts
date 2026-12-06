import "dotenv/config";
import { defineConfig } from "prisma/config";

// The Prisma CLI (migrate, db push, studio) needs a direct, non-pooled connection.
// On Supabase that's the "Direct connection" / session pooler URL on port 5432.
// The running app uses DATABASE_URL (transaction pooler, port 6543); see lib/db.ts.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env["DIRECT_URL"] ?? process.env["DATABASE_URL"],
  },
});
