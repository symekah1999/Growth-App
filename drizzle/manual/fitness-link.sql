-- Growth OS ← Fitness OS link. Paste into the Neon SQL Editor for the Growth OS database
-- and click Run (safe to run more than once). Same result as `npm run db:push`.
CREATE TABLE IF NOT EXISTS "fitness_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_type" text NOT NULL,
	"event_date" date NOT NULL,
	"dedupe_key" text NOT NULL,
	"payload" jsonb NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "fitness_events_dedupe_key_unique" UNIQUE("dedupe_key")
);
CREATE INDEX IF NOT EXISTS "fitness_events_date_idx" ON "fitness_events" USING btree ("event_date");
