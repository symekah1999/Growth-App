-- Day agent (Google Calendar link, scheduled to-dos, activity log).
-- Run once in the Neon SQL editor. Safe to run again.
CREATE TABLE IF NOT EXISTS "google_accounts" (
  "user_id" uuid PRIMARY KEY NOT NULL,
  "google_email" text DEFAULT '' NOT NULL,
  "calendar_id" text DEFAULT 'primary' NOT NULL,
  "refresh_token_enc" text NOT NULL,
  "access_token" text DEFAULT '' NOT NULL,
  "expires_at" timestamp with time zone,
  "scope" text DEFAULT '' NOT NULL,
  "settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "connected_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "todo_blocks" (
  "todo_id" uuid PRIMARY KEY NOT NULL,
  "user_id" uuid NOT NULL,
  "event_id" text NOT NULL,
  "start_at" timestamp with time zone NOT NULL,
  "end_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "activity_logs" (
  "user_id" uuid NOT NULL,
  "event_id" text NOT NULL,
  "day" date NOT NULL,
  "title" text DEFAULT '' NOT NULL,
  "start_at" timestamp with time zone,
  "end_at" timestamp with time zone,
  "minutes" integer DEFAULT 0 NOT NULL,
  "status" text NOT NULL,
  "pillar" text DEFAULT '' NOT NULL,
  "note" text DEFAULT '' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("user_id", "event_id", "day")
);
