import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * A relapse-prevention plan for one recovery tracker: your reasons, what sets you off,
 * early warning signs, what you do instead, who you call, and what happens after a slip.
 * Each field is one item per line.
 */
export const recoveryPlans = pgTable("recovery_plans", {
  trackerId: uuid("tracker_id").primaryKey(),
  userId: uuid("user_id").notNull(),
  reasons: text("reasons").notNull().default(""),
  triggers: text("triggers").notNull().default(""),
  warnings: text("warnings").notNull().default(""),
  coping: text("coping").notNull().default(""),
  support: text("support").notNull().default(""),
  ifSlip: text("if_slip").notNull().default(""),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type RecoveryPlan = typeof recoveryPlans.$inferSelect;
