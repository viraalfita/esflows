export { db } from "./client";
export * from "./schema";
// Re-export commonly used drizzle operators so app code doesn't need drizzle-orm directly
export { eq, and, or, desc, asc, isNull, isNotNull, sql } from "drizzle-orm";
