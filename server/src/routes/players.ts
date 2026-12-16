import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { playerUnlockedClasses } from '../db/schema.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { getUnlockedClassesForPlayer } from '../utils/auth.js';
import { unlockRecipeForPlayer } from '../utils/recipes.js';
import { UNLOCKABLE_CLASS_IDS, type UnlockableClassId } from '../../../shared/types/index.js';
import { getClassNameFromId } from '../../../shared/data/classes.js';

const router = Router();

const unlockClassSchema = z.object({
  classId: z.enum(UNLOCKABLE_CLASS_IDS),
});

// POST /api/players/unlock-class (Solo mode permanent class unlock)
router.post('/unlock-class', requireAuth, async (req, res, next) => {
  try {
    const parsed = unlockClassSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Classe inválida para desbloqueio.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const authUser = req.user!;
    const classId = parsed.data.classId as UnlockableClassId;

    await db
      .insert(playerUnlockedClasses)
      .values({
        playerId: authUser.id,
        classId,
      })
      .onConflictDoNothing();

    const unlockedClasses = await getUnlockedClassesForPlayer(authUser.id);

    res.json({
      unlocked: true,
      classId,
      className: getClassNameFromId(classId),
      unlockedClasses,
    });
  } catch (err) {
    next(err);
  }
});

const discoverRecipeSchema = z.object({
  recipeId: z.string().min(1).optional(),
});

// POST /api/players/discover-recipe (Permanent recipe discovery in NeonDB)
router.post('/discover-recipe', requireAuth, async (req, res, next) => {
  try {
    const parsed = discoverRecipeSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'Dados inválidos para descobrir receita.' });
      return;
    }

    const authUser = req.user!;
    const result = await unlockRecipeForPlayer(
      authUser.id,
      parsed.data.recipeId ?? 'random_unknown'
    );

    res.json({
      discovered: result.discovered,
      recipeId: result.recipe?.id ?? null,
      resultItemId: result.resultItemId ?? undefined,
      resultItemName: result.resultItemName,
      discoveredRecipes: result.discoveredRecipeIds,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
