import { date, jsonb, pgTable, primaryKey, timestamp, uuid } from "drizzle-orm/pg-core";

/** What the weekly AI coach wrote. One per week (keyed by that week's Monday); rewriting replaces it. */
export type CoachReview = {
  headline: string;
  worked: string[];
  slipped: string[];
  focus: string[];
  verse?: string;
  /** How last week's three focus points went, judged from this week's data. */
  followUp?: { focus: string; verdict: "done" | "partly" | "missed"; note: string }[];
};

export const coachReviews = pgTable(
  "coach_reviews",
  {
    userId: uuid("user_id").notNull(),
    weekStart: date("week_start").notNull(),
    content: jsonb("content").$type<CoachReview>().notNull(),
    facts: jsonb("facts").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.weekStart] })],
);
