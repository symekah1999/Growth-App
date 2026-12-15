-- Practice tracker: your own weekly targets and hidden practices. Run once in the Neon SQL editor. Safe to run again.
CREATE TABLE IF NOT EXISTS "tracker_settings" (
  "user_id" uuid PRIMARY KEY NOT NULL,
  "settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
