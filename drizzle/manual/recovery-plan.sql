-- Recovery: a relapse-prevention plan per tracker. Run once in the Neon SQL editor. Safe to run again.
CREATE TABLE IF NOT EXISTS "recovery_plans" (
  "tracker_id" uuid PRIMARY KEY NOT NULL REFERENCES "recovery_trackers"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL,
  "reasons" text DEFAULT '' NOT NULL,
  "triggers" text DEFAULT '' NOT NULL,
  "warnings" text DEFAULT '' NOT NULL,
  "coping" text DEFAULT '' NOT NULL,
  "support" text DEFAULT '' NOT NULL,
  "if_slip" text DEFAULT '' NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
