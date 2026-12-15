ALTER TABLE "runs" ALTER COLUMN "biome" SET DEFAULT 'Floresta Sombria';--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "current_act" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "map_state_json" jsonb;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "next_combat_modifiers_json" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "relics_json" jsonb DEFAULT '[]'::jsonb NOT NULL;