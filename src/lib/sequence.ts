import { db } from "./db";

type Prefix = "SUP" | "ENT" | "REQ" | "INV" | "CASE" | "SRCH" | "PRP" | "MSR" | "TND" | "CORE";

/** Issues a unique, never-reused code like SUP-2026-00001 (report §6.2/6.3). Atomic upsert-increment. */
export async function nextCode(prefix: Prefix, year = new Date().getFullYear()): Promise<string> {
  const rows = await db.$queryRaw<{ value: number }[]>`
    INSERT INTO "Sequence" ("name", "year", "value") VALUES (${prefix}, ${year}, 1)
    ON CONFLICT ("name", "year") DO UPDATE SET "value" = "Sequence"."value" + 1
    RETURNING "value"`;
  const n = rows[0].value;
  if (prefix === "CORE") return `CORE-${String(n).padStart(4, "0")}`;
  return `${prefix}-${year}-${String(n).padStart(5, "0")}`;
}
