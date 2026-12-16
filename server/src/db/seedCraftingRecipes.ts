import { sql } from 'drizzle-orm';
import { db } from './index.js';
import { craftingRecipes } from './schema.js';
import { CRAFTING_RECIPES } from '../../../shared/data/itemsAndCrafting.js';

let seedPromise: Promise<void> | null = null;

/**
 * Idempotently seeds all 18 canonical crafting recipes into NeonDB `crafting_recipes`.
 * Safe to invoke on server startup and in serverless cold starts.
 */
export function seedCraftingRecipes(): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const values = CRAFTING_RECIPES.map((r) => ({
        id: r.id,
        resultItemId: r.resultItemId,
        ingredientsJson: r.ingredients,
        signature: r.signature,
        tier: r.tier,
        hint: r.hint,
      }));

      await db
        .insert(craftingRecipes)
        .values(values)
        .onConflictDoUpdate({
          target: craftingRecipes.id,
          set: {
            resultItemId: sql`excluded.result_item_id`,
            ingredientsJson: sql`excluded.ingredients_json`,
            signature: sql`excluded.signature`,
            tier: sql`excluded.tier`,
            hint: sql`excluded.hint`,
          },
        });
    } catch (err) {
      seedPromise = null;
      console.error('[Seed] Falha ao semear crafting_recipes:', err);
    }
  })();

  return seedPromise;
}
