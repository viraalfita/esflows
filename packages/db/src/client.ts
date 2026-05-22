import { drizzle } from "drizzle-orm/libsql";
import { createClient } from "@libsql/client";
import * as schema from "./schema";

const url = process.env["DATABASE_URL"] ?? "file:../../esflows.db";

const libsql = createClient({ url });

export const db = drizzle(libsql, { schema });
export type Db = typeof db;
