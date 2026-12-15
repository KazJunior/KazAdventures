import { Router } from 'express';
import { asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { players, runs } from '../db/schema.js';
import type { LeaderboardEntryDTO } from '../../../shared/types/index.js';

const router = Router();

// GET /api/leaderboard - lista runs finalizadas ordenadas por vitória, estágio e menor número de turnos
router.get('/', async (req, res, next) => {
  try {
    const rawLimit = Number(req.query.limit ?? 25);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(Math.max(Math.trunc(rawLimit), 1), 100)
      : 25;

    const rows = await db
      .select({
        runId: runs.id,
        username: players.username,
        className: runs.className,
        biome: runs.biome,
        status: runs.status,
        currentStage: runs.currentStage,
        maxStages: runs.maxStages,
        level: runs.level,
        gold: runs.gold,
        turnsTaken: runs.turnsTaken,
        updatedAt: runs.updatedAt,
      })
      .from(runs)
      .innerJoin(players, eq(runs.playerId, players.id))
      .where(inArray(runs.status, ['victory', 'defeat']))
      .orderBy(
        sql`CASE WHEN ${runs.status} = 'victory' THEN 0 ELSE 1 END ASC`,
        desc(runs.currentStage),
        asc(runs.turnsTaken),
        desc(runs.updatedAt)
      )
      .limit(limit);

    const entries: LeaderboardEntryDTO[] = rows.map((row) => ({
      runId: row.runId,
      username: row.username,
      className: row.className,
      biome: row.biome,
      status: row.status as 'victory' | 'defeat',
      currentStage: row.currentStage,
      maxStages: row.maxStages,
      level: row.level,
      gold: row.gold,
      turnsTaken: row.turnsTaken,
      updatedAt: row.updatedAt.toISOString(),
    }));

    res.json({ leaderboard: entries });
  } catch (err) {
    next(err);
  }
});

export default router;
