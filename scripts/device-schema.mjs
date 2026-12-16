// Builds the in-app database client from the server's schema, so the two can't drift apart.
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const schema = readFileSync("apps/api/prisma/schema.prisma", "utf8");
const generator = `generator client {
  provider   = "prisma-client"
  output     = "./generated"
  engineType = "client"
  runtime    = "vercel-edge"
}`;
const out = schema.replace(/generator client \{[^}]*\}/, generator);
if (out === schema) throw new Error("Couldn't find the generator block in the server schema");
writeFileSync("apps/web/src/device/schema.prisma", out);
execSync("npx prisma generate --schema apps/web/src/device/schema.prisma", { stdio: "inherit", env: { ...process.env, DATABASE_URL: "postgresql://unused:unused@localhost:5432/unused" } });
