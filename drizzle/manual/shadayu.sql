-- SHADAYU section: Nightly Tribunal, Weekly Council, declarations and entries.
-- Run once in the Neon SQL editor. Safe to run again.
CREATE TABLE IF NOT EXISTS "shadayu_days" (
  "user_id" uuid NOT NULL,
  "day" date NOT NULL,
  "rite" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "answer" text DEFAULT '' NOT NULL,
  "win" text DEFAULT '' NOT NULL,
  "lesson" text DEFAULT '' NOT NULL,
  "correction" text DEFAULT '' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("user_id", "day")
);

CREATE TABLE IF NOT EXISTS "shadayu_weeks" (
  "user_id" uuid NOT NULL,
  "week_start" date NOT NULL,
  "scores" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "actions" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "note" text DEFAULT '' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("user_id", "week_start")
);

CREATE TABLE IF NOT EXISTS "shadayu_profile" (
  "user_id" uuid PRIMARY KEY NOT NULL,
  "chapter" text DEFAULT 'foundation' NOT NULL,
  "chapter_since" date,
  "oath_signed_on" date,
  "convention_on" date,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "shadayu_entries" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL,
  "kind" text NOT NULL,
  "title" text DEFAULT '' NOT NULL,
  "data" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "status" text DEFAULT 'open' NOT NULL,
  "day" date NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "shadayu_entries_user_idx" ON "shadayu_entries" ("user_id", "kind");
