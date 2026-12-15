import { jsonb, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";

/** Your own targets (days per week) and which practices are hidden on the Practice tracker. */
export type TrackerPrefs = { targets?: Record<string, number>; hidden?: string[] };

export const trackerSettings = pgTable("tracker_settings", {
  userId: uuid("user_id").primaryKey(),
  settings: jsonb("settings").$type<TrackerPrefs>().notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
