-- Weekly AI coach. Run once in the Neon SQL editor. Safe to run again.
CREATE TABLE IF NOT EXISTS "coach_reviews" (
  "user_id" uuid NOT NULL,
  "week_start" date NOT NULL,
  "content" jsonb NOT NULL,
  "facts" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("user_id", "week_start")
);
