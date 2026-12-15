import { date, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

/**
 * Day agent: the Google Calendar link, to-dos placed on the calendar, and the activity log.
 * SQL: drizzle/manual/agent.sql (run once in the Neon SQL editor).
 */

export type AgentSettings = { dayStart: string; dayEnd: string; todoMinutes: number; deepMinutes: number; habitMinutes: number; buffer: number; lastBackupAt?: string; backupFolderId?: string; backupError?: string };
export const DEFAULT_AGENT_SETTINGS: AgentSettings = { dayStart: "06:00", dayEnd: "21:30", todoMinutes: 30, deepMinutes: 90, habitMinutes: 30, buffer: 10 };

/** One Google account per owner. The refresh token is stored encrypted (AES-256-GCM). */
export const googleAccounts = pgTable("google_accounts", {
  userId: uuid("user_id").primaryKey(),
  googleEmail: text("google_email").notNull().default(""),
  calendarId: text("calendar_id").notNull().default("primary"),
  refreshTokenEnc: text("refresh_token_enc").notNull(),
  accessToken: text("access_token").notNull().default(""),
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  scope: text("scope").notNull().default(""),
  settings: jsonb("settings").$type<Partial<AgentSettings>>().notNull().default({}),
  connectedAt: timestamp("connected_at", { withTimezone: true }).notNull().defaultNow(),
});

/** A to-do that has a slot on the calendar. */
export const todoBlocks = pgTable("todo_blocks", {
  todoId: uuid("todo_id").primaryKey(),
  userId: uuid("user_id").notNull(),
  eventId: text("event_id").notNull(),
  startAt: timestamp("start_at", { withTimezone: true }).notNull(),
  endAt: timestamp("end_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** What actually happened with each calendar event: done, partly or skipped. */
export const activityLogs = pgTable(
  "activity_logs",
  {
    userId: uuid("user_id").notNull(),
    eventId: text("event_id").notNull(),
    day: date("day").notNull(),
    title: text("title").notNull().default(""),
    startAt: timestamp("start_at", { withTimezone: true }),
    endAt: timestamp("end_at", { withTimezone: true }),
    minutes: integer("minutes").notNull().default(0),
    status: text("status").notNull(), // done | partly | skipped
    pillar: text("pillar").notNull().default(""),
    note: text("note").notNull().default(""),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.eventId, t.day] })],
);
