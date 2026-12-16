import { db } from '../db/index.js';
import { playerDiscoveredRecipes } from '../db/schema.js';
import { seedCraftingRecipes } from '../db/seedCraftingRecipes.js';
import { getDiscoveredRecipesForPlayer } from './auth.js';
import {
  getEquipmentDef,
  getRecipeDef,
  pickRandomUnknownRecipe,
} from '../../../shared/data/itemsAndCrafting.js';
import type { CraftingRecipeDefinition } from '../../../shared/types/index.js';

export interface UnlockRecipeResult {
  discovered: boolean;
  recipe: CraftingRecipeDefinition | null;
  resultItemId: string | null;
  resultItemName: string | null;
  discoveredRecipeIds: string[];
}

/**
 * Safely unlocks (upserts) a crafting recipe permanently for a player in NeonDB.
 * Supports passing a specific recipeId OR 'random_unknown'.
 * Always returns the player's up-to-date list of discoveredRecipeIds (including the 3 starters).
 */
export async function unlockRecipeForPlayer(
  playerId: string,
  recipeId: string = 'random_unknown'
): Promise<UnlockRecipeResult> {
  await seedCraftingRecipes();

  const currentKnown = await getDiscoveredRecipesForPlayer(playerId);
  const targetRecipe =
    !recipeId || recipeId === 'random_unknown'
      ? pickRandomUnknownRecipe(currentKnown)
      : getRecipeDef(recipeId) ?? null;

  if (!targetRecipe) {
    return {
      discovered: false,
      recipe: null,
      resultItemId: null,
      resultItemName: null,
      discoveredRecipeIds: currentKnown,
    };
  }

  const alreadyKnown = currentKnown.includes(targetRecipe.id);

  if (!alreadyKnown) {
    await db
      .insert(playerDiscoveredRecipes)
      .values({
        playerId,
        recipeId: targetRecipe.id,
      })
      .onConflictDoNothing();
  }

  const discoveredRecipeIds = alreadyKnown
    ? currentKnown
    : await getDiscoveredRecipesForPlayer(playerId);
  const itemDef = getEquipmentDef(targetRecipe.resultItemId);

  return {
    discovered: !alreadyKnown,
    recipe: targetRecipe,
    resultItemId: targetRecipe.resultItemId,
    resultItemName: itemDef?.name ?? targetRecipe.resultItemId,
    discoveredRecipeIds,
  };
}
