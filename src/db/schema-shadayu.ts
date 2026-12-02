import { date, index, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * SHADAYU: the Nightly Tribunal, the Weekly Council, the owner's declarations
 * (chapter, oath) and logged entries (Council decisions, emergencies, amendments).
 * SQL: drizzle/manual/shadayu.sql (run once in the Neon SQL editor).
 */

/** One row per night: the Daily Rite ticks, the nightly answer, win / lesson / correction. */
export const shadayuDays = pgTable(
  "shadayu_days",
  {
    userId: uuid("user_id").notNull(),
    day: date("day").notNull(),
    rite: jsonb("rite").$type<Record<string, boolean>>().notNull().default({}),
    answer: text("answer").notNull().default(""), // yes | partly | no
    win: text("win").notNull().default(""),
    lesson: text("lesson").notNull().default(""),
    correction: text("correction").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day] })],
);

/** One row per week (Monday): the seven pillar scores 1-5, actions for pillars below the floor. */
export const shadayuWeeks = pgTable(
  "shadayu_weeks",
  {
    userId: uuid("user_id").notNull(),
    weekStart: date("week_start").notNull(),
    scores: jsonb("scores").$type<Record<string, number>>().notNull().default({}),
    actions: jsonb("actions").$type<Record<string, string>>().notNull().default({}),
    note: text("note").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.weekStart] })],
);

/** The owner's standing declarations: current chapter, the Oath, conventions. */
export const shadayuProfile = pgTable("shadayu_profile", {
  userId: uuid("user_id").primaryKey(),
  chapter: text("chapter").notNull().default("foundation"),
  chapterSince: date("chapter_since"),
  oathSignedOn: date("oath_signed_on"),
  conventionOn: date("convention_on"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export type ShadayuEntryKind = "decision" | "emergency" | "amendment";

/** Council decisions, emergency protocols and amendments; the shape of `data` depends on `kind`. */
export const shadayuEntries = pgTable(
  "shadayu_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull(),
    kind: text("kind").$type<ShadayuEntryKind>().notNull(),
    title: text("title").notNull().default(""),
    data: jsonb("data").$type<Record<string, string>>().notNull().default({}),
    status: text("status").notNull().default("open"), // open | decided | resolved | proposed | adopted | rejected
    day: date("day").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("shadayu_entries_user_idx").on(t.userId, t.kind)],
);
