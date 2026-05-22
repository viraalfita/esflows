import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/schema.ts",
  out: "./migrations",
  dialect: "turso",
  dbCredentials: {
    url: process.env["DATABASE_URL"] ?? "file:../../esflows.db",
    authToken: undefined,
  },
});
