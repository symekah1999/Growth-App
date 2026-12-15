import { date, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Every change to a goal's timeline: a reschedule (new deadline) or a reset (start again from a
 * day, progress back to zero). Kept so moving the goalposts is visible, never silent.
 */
export const goalEvents = pgTable(
  "goal_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    goalId: uuid("goal_id").notNull(),
    userId: uuid("user_id").notNull(),
    kind: text("kind").notNull(), // reschedule | reset
    fromDate: date("from_date"),
    toDate: date("to_date"),
    /** For a reset: progress (%) the goal had when it was reset. */
    note: text("note").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("goal_events_goal_idx").on(t.goalId)],
);

export type GoalEvent = typeof goalEvents.$inferSelect;
