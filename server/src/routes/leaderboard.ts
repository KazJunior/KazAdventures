import { Router } from 'express';
import { asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { players, runs } from '../db/schema.js';
import { resolveBiomeId } from '../../../shared/data/biomes.js';
import type {
  CampaignRoute,
  LeaderboardEntryDTO,
} from '../../../shared/types/index.js';

const router = Router();

function computeRouteBadge(
  route: CampaignRoute | null | undefined,
  victoryBossId: string | null | undefined,
  status: 'victory' | 'defeat'
): string | null {
  if (status !== 'victory') return null;
  if (route === 'cavernas_abismo' || victoryBossId === 'malakor_abismo') {
    return 'Rota do Abismo';
  }
  if (route === 'deserto_vulcao' || victoryBossId === 'ignis_vulcao') {
    return 'Rota do Vulcão';
  }
  return null;
}

function computeCampaignScore(row: {
  status: string;
  currentAct: number;
  currentStage: number;
  level: number;
  gold: number;
  turnsTaken: number;
  victoryBossId: string | null;
}): number {
  const isFullCampaignWin =
    row.status === 'victory' &&
    (row.currentAct >= 3 ||
      row.victoryBossId === 'malakor_abismo' ||
      row.victoryBossId === 'ignis_vulcao');
  const victoryBonus = isFullCampaignWin
    ? 5000
    : row.status === 'victory'
    ? 1500
    : 0;
  const raw =
    victoryBonus +
    row.currentAct * 600 +
    row.currentStage * 45 +
    row.level * 80 +
    row.gold * 2 -
    row.turnsTaken * 8;
  return Math.max(0, Math.round(raw));
}

// GET /api/leaderboard - lista runs finalizadas ordenadas por vitória, ato/estágio e menor número de turnos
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
        currentAct: runs.currentAct,
        currentBiome: runs.currentBiome,
        campaignRoute: runs.campaignRoute,
        victoryBossId: runs.victoryBossId,
        storyFlagsJson: runs.storyFlagsJson,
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
        desc(runs.currentAct),
        desc(runs.currentStage),
        asc(runs.turnsTaken),
        desc(runs.updatedAt)
      )
      .limit(limit);

    const entries: LeaderboardEntryDTO[] = rows.map((row) => {
      const status = row.status as 'victory' | 'defeat';
      const resolvedBiome = resolveBiomeId(
        row.currentBiome || row.biome,
        row.currentAct ?? 1
      );
      const resolvedRoute: CampaignRoute | null =
        row.campaignRoute ??
        ((row.storyFlagsJson?.campaign_route as CampaignRoute | undefined) ??
          null);
      const victoryBossId = row.victoryBossId ?? null;
      return {
        runId: row.runId,
        username: row.username,
        className: row.className,
        biome: row.biome,
        currentAct: row.currentAct ?? 1,
        currentBiome: resolvedBiome,
        campaignRoute: resolvedRoute,
        victoryBossId,
        routeBadge: computeRouteBadge(resolvedRoute, victoryBossId, status),
        score: computeCampaignScore({
          status,
          currentAct: row.currentAct ?? 1,
          currentStage: row.currentStage,
          level: row.level,
          gold: row.gold,
          turnsTaken: row.turnsTaken,
          victoryBossId,
        }),
        status,
        currentStage: row.currentStage,
        maxStages: row.maxStages,
        level: row.level,
        gold: row.gold,
        turnsTaken: row.turnsTaken,
        updatedAt: row.updatedAt.toISOString(),
      };
    });

    res.json({ leaderboard: entries });
  } catch (err) {
    next(err);
  }
});

export default router;
