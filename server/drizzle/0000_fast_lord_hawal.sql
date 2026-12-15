CREATE TYPE "public"."run_status" AS ENUM('active', 'victory', 'defeat');--> statement-breakpoint
CREATE TABLE "players" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"username" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "players_username_unique" UNIQUE("username")
);
--> statement-breakpoint
CREATE TABLE "run_events_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"stage_number" integer NOT NULL,
	"event_id" text NOT NULL,
	"choice_id" text NOT NULL,
	"outcome_text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" uuid NOT NULL,
	"class_name" text NOT NULL,
	"biome" text DEFAULT 'Floresta' NOT NULL,
	"current_stage" integer DEFAULT 1 NOT NULL,
	"max_stages" integer DEFAULT 8 NOT NULL,
	"status" "run_status" DEFAULT 'active' NOT NULL,
	"level" integer DEFAULT 1 NOT NULL,
	"xp" integer DEFAULT 0 NOT NULL,
	"xp_to_next" integer DEFAULT 100 NOT NULL,
	"hp" integer NOT NULL,
	"max_hp" integer NOT NULL,
	"mana" integer NOT NULL,
	"max_mana" integer NOT NULL,
	"gold" integer DEFAULT 0 NOT NULL,
	"turns_taken" integer DEFAULT 0 NOT NULL,
	"stats_json" jsonb NOT NULL,
	"inventory_json" jsonb NOT NULL,
	"story_flags_json" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"visited_events_json" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "run_events_log" ADD CONSTRAINT "run_events_log_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;