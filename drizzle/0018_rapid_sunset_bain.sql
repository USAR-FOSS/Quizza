CREATE INDEX "audience_votes_participant_idx" ON "audience_votes" USING btree ("participant_id");--> statement-breakpoint
CREATE INDEX "enrollments_user_idx" ON "enrollments" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_class_idx" ON "sessions" USING btree ("class_id");--> statement-breakpoint
CREATE INDEX "uploads_quiz_idx" ON "uploads" USING btree ("quiz_id");--> statement-breakpoint
CREATE INDEX "uploads_participant_idx" ON "uploads" USING btree ("participant_id");