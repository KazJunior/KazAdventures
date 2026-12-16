CREATE TABLE "crafting_recipes" (
	"id" text PRIMARY KEY NOT NULL,
	"result_item_id" text NOT NULL,
	"ingredients_json" jsonb NOT NULL,
	"signature" text NOT NULL,
	"tier" integer DEFAULT 1 NOT NULL,
	"hint" text NOT NULL,
	CONSTRAINT "crafting_recipes_result_item_id_unique" UNIQUE("result_item_id"),
	CONSTRAINT "crafting_recipes_signature_unique" UNIQUE("signature")
);
--> statement-breakpoint
CREATE TABLE "player_discovered_recipes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"player_id" uuid NOT NULL,
	"recipe_id" text NOT NULL,
	"discovered_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "room_members" ADD COLUMN "materials_json" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "room_members" ADD COLUMN "equipment_bag_json" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "rooms" ADD COLUMN "public_inventory_json" jsonb DEFAULT '{"materials":[],"equipment":[]}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "materials_json" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "runs" ADD COLUMN "equipment_bag_json" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "player_discovered_recipes" ADD CONSTRAINT "player_discovered_recipes_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_discovered_recipes" ADD CONSTRAINT "player_discovered_recipes_recipe_id_crafting_recipes_id_fk" FOREIGN KEY ("recipe_id") REFERENCES "public"."crafting_recipes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "player_discovered_recipes_player_recipe_idx" ON "player_discovered_recipes" USING btree ("player_id","recipe_id");