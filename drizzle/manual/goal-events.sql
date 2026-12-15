-- Goals: history of reschedules and resets. Run once in the Neon SQL editor. Safe to run again.
CREATE TABLE IF NOT EXISTS "goal_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "goal_id" uuid NOT NULL REFERENCES "goals"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL,
  "kind" text NOT NULL,
  "from_date" date,
  "to_date" date,
  "note" text DEFAULT '' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "goal_events_goal_idx" ON "goal_events" ("goal_id");
