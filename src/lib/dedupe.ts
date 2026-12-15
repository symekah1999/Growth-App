import { sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn, PgTable } from "drizzle-orm/pg-core";
import { db } from "@/db";

/**
 * One rule for the whole OS: the same thing is never stored twice.
 * "Same" means the same words, ignoring capital letters and extra spaces.
 */
export const norm = (t: string | null | undefined) => (t ?? "").trim().toLowerCase().replace(/\s+/g, " ");

/** SQL: this text column says the same thing as `text`. */
export const sameText = (col: AnyPgColumn, text: string): SQL => sql`lower(regexp_replace(trim(${col}), '\\s+', ' ', 'g')) = ${norm(text)}`;

/** SQL: created within the last `seconds` (catches a double-tapped Save on money and log entries). */
export const justNow = (col: AnyPgColumn, seconds = 120): SQL => sql`${col} > now() - make_interval(secs => ${seconds})`;

/** True when a matching row already exists. Fails open (returns false) if the table isn't there yet. */
export async function exists(table: PgTable, where: SQL | undefined): Promise<boolean> {
  try {
    const rows = await db.select({ one: sql`1` }).from(table).where(where).limit(1);
    return rows.length > 0;
  } catch {
    return false;
  }
}

/** For lists on screen: show each item once (first one wins). */
export function uniqueBy<T>(rows: T[], key: (r: T) => string): T[] {
  const seen = new Set<string>();
  return rows.filter((r) => {
    const k = key(r);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
