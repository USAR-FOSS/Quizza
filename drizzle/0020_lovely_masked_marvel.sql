ALTER TABLE "sessions" ADD COLUMN "paused_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sessions" ADD COLUMN "removed_ids" jsonb DEFAULT '[]'::jsonb NOT NULL;