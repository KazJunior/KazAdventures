ALTER TABLE "runs" ALTER COLUMN "biome" SET DEFAULT 'Floresta Ancestral';--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "current_biome" text DEFAULT 'floresta' NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "campaign_route" text;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "victory_boss_id" text;