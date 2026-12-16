ALTER TABLE "room_members" ADD COLUMN "is_present" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "room_members" ADD COLUMN "left_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "saved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "save_summary_json" jsonb;