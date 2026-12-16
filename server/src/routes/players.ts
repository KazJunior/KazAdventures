import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.js';
import { playerUnlockedClasses } from '../db/schema.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { getUnlockedClassesForPlayer } from '../utils/auth.js';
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

export default router;
