ALTER TABLE "players" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "password_hash" text;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "security_question" text;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "security_answer_hash" text;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "recovery_key_hash" text;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "failed_reset_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "reset_locked_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "players" ADD COLUMN "last_login_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_email_unique" UNIQUE("email");