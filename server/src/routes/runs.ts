import { Router } from 'express';
import { and, asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import {
  players,
  runs,
  runEventsLog,
  type PlayerRow,
  type RunRow,
  type RunEventLogRow,
} from '../db/schema.js';
import {
  CLASS_TEMPLATES,
  buildInitialPartyStats,
  normalizeClassName,
} from '../data/classes.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { getPlayerUnlockedClasses } from '../utils/auth.js';
import { getClassIdFromName } from '../../../shared/data/classes.js';
import { getAreaConfig } from '../../../shared/data/areas.js';
import { resolveBiomeId } from '../../../shared/data/biomes.js';
import {
  MAP_TOTAL_ROWS,
  generateAreaMap,
  normalizeMapState,
} from '../../../shared/utils/mapGenerator.js';
import type {
  HeroClassName,
  MapState,
  NextCombatModifiers,
  PlayerDTO,
  RelicDTO,
  RunDTO,
  RunEventLogDTO,
} from '../../../shared/types/index.js';

const router = Router();

function toPlayerDTO(row: PlayerRow): PlayerDTO {
  return {
    id: row.id,
    username: row.username,
    email: row.email ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

function toRunDTO(row: RunRow, username?: string): RunDTO {
  const currentBiome = resolveBiomeId(
    row.currentBiome || row.mapStateJson?.biomeId || row.biome,
    row.currentAct ?? 1
  );
  return {
    id: row.id,
    playerId: row.playerId,
    username,
    className: row.className,
    currentAct: row.currentAct ?? 1,
    biome: row.biome,
    currentBiome,
    campaignRoute: row.campaignRoute ?? null,
    victoryBossId: row.victoryBossId ?? null,
    currentStage: row.currentStage,
    maxStages: row.maxStages,
    status: row.status,
    level: row.level,
    xp: row.xp,
    xpToNext: row.xpToNext,
    hp: row.hp,
    maxHp: row.maxHp,
    mana: row.mana,
    maxMana: row.maxMana,
    gold: row.gold,
    turnsTaken: row.turnsTaken,
    statsJson: row.statsJson,
    inventoryJson: row.inventoryJson,
    storyFlagsJson: row.storyFlagsJson,
    visitedEventsJson: row.visitedEventsJson,
    mapStateJson: row.mapStateJson ? normalizeMapState(row.mapStateJson) : null,
    nextCombatModifiersJson: row.nextCombatModifiersJson ?? {},
    relicsJson: row.relicsJson ?? [],
    materialsJson: row.materialsJson ?? [],
    equipmentBagJson: row.equipmentBagJson ?? [],
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toEventLogDTO(row: RunEventLogRow): RunEventLogDTO {
  return {
    id: row.id,
    runId: row.runId,
    stageNumber: row.stageNumber,
    eventId: row.eventId,
    choiceId: row.choiceId,
    outcomeText: row.outcomeText,
    createdAt: row.createdAt.toISOString(),
  };
}

const validClassInput = z.enum([
  'Cavaleiro',
  'Curandeiro',
  'Arqueira',
  'Mago',
  'Ladino',
  'Lanceiro',
  'Berserker',
  'Bardo',
  'Necromante',
  'Alquimista',
  'Arqueiro',
  'Guerreiro',
]);

const validBaseClassId = z.enum([
  'cavaleiro',
  'curandeiro',
  'arqueira',
  'mago',
  'ladino',
  'lanceiro',
  'berserker',
  'bardo',
  'necromante',
  'alquimista',
]);

const createRunSchema = z.object({
  username: z.string().trim().min(2).max(32).optional(),
  className: validClassInput.default('Cavaleiro'),
  companionClassName: validClassInput.optional(),
  partyClasses: z.array(validClassInput).min(1).max(4).optional(),
  biome: z.string().trim().min(1).max(48).optional(),
});

const equippedItemSchema = z
  .object({
    instanceId: z.string().min(1),
    itemId: z.string().min(1),
  })
  .nullable();

const heroEquipmentSchema = z
  .object({
    capacete: equippedItemSchema.default(null),
    arma: equippedItemSchema.default(null),
    peitoral: equippedItemSchema.default(null),
    calca: equippedItemSchema.default(null),
    bota: equippedItemSchema.default(null),
    acessorio: equippedItemSchema.default(null),
  })
  .optional();

const materialStackSchema = z.object({
  materialId: z.string().min(1),
  quantity: z.number().int().min(0),
});

const equipmentInstanceSchema = z.object({
  instanceId: z.string().min(1),
  itemId: z.string().min(1),
});

const allocatedStatsSchema = z.object({
  vit: z.number().int().min(0),
  str: z.number().int().min(0),
  int: z.number().int().min(0),
  fort: z.number().int().min(0),
  agi: z.number().int().min(0),
});

const partyMemberSchema = z.object({
  slot: z.number().int().min(0).max(3),
  baseClassId: validBaseClassId.optional(),
  className: z.enum([
    'Cavaleiro',
    'Curandeiro',
    'Arqueira',
    'Mago',
    'Ladino',
    'Lanceiro',
    'Berserker',
    'Bardo',
    'Necromante',
    'Alquimista',
  ]),
  name: z.string(),
  ownerPlayerId: z.string().uuid().optional(),
  ownerUsername: z.string().optional(),
  evolutionId: z.string().nullable().optional(),
  evolutionName: z.string().nullable().optional(),
  evolutionPassiveId: z.string().nullable().optional(),
  evolutionPassiveDesc: z.string().nullable().optional(),
  learnedClassSkillIds: z.array(z.string()).optional(),
  recentlyAutoLearnedSkillIds: z.array(z.string()).optional(),
  masterySkillIds: z.array(z.string()).optional(),
  pendingRandomSkillOffers: z.array(z.array(z.string())).optional(),
  level: z.number().int().min(1).default(1),
  xp: z.number().int().min(0).default(0),
  xpToNext: z.number().int().min(1).default(30),
  unspentStatPoints: z.number().int().min(0).default(0),
  allocatedStats: allocatedStatsSchema.default({
    vit: 0,
    str: 0,
    int: 0,
    fort: 0,
    agi: 0,
  }),
  unlockedSkillIds: z.array(z.string()).default([]),
  upgradedSkillIds: z.array(z.string()).optional(),
  pendingSkillMilestones: z.array(z.number().int().min(1)).default([]),
  hp: z.number().int().min(0),
  maxHp: z.number().int().min(1),
  mana: z.number().int().min(0),
  maxMana: z.number().int().min(1),
  atk: z.number().int().min(0),
  mag: z.number().int().min(0),
  def: z.number().int().min(0),
  res: z.number().int().min(0),
  spd: z.number().int().min(0),
  crit: z.number().min(0).max(1),
  bonusAtk: z.number().optional(),
  bonusMag: z.number().optional(),
  bonusDef: z.number().optional(),
  bonusRes: z.number().optional(),
  bonusSpd: z.number().optional(),
  bonusMaxHp: z.number().optional(),
  bonusMaxMana: z.number().optional(),
  bonusCrit: z.number().optional(),
  equipment: heroEquipmentSchema,
});

const statsSchema = z
  .object({
    atk: z.number().int().min(0).optional(),
    mag: z.number().int().min(0).optional(),
    def: z.number().int().min(0).optional(),
    res: z.number().int().min(0).optional(),
    spd: z.number().int().min(0).optional(),
    crit: z.number().min(0).max(1).optional(),
    turns: z.number().int().min(0),
    monstersDefeated: z.number().int().min(0).optional(),
    party: z.array(partyMemberSchema).min(1).max(4).optional(),
    attack: z.number().int().min(0).optional(),
    defense: z.number().int().min(0).optional(),
    magic: z.number().int().min(0).optional(),
    speed: z.number().int().min(0).optional(),
    critChance: z.number().min(0).max(1).optional(),
  })
  .passthrough();

const inventoryItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(['consumable', 'relic', 'weapon']),
  description: z.string(),
  quantity: z.number().int().min(0),
  effect: z
    .object({
      hpRestore: z.number().optional(),
      manaRestore: z.number().optional(),
      attackBonus: z.number().optional(),
      defenseBonus: z.number().optional(),
      magicBonus: z.number().optional(),
    })
    .optional(),
});

const mapDecorationSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['tree', 'mountain']),
  x: z.number().min(0).max(100),
  y: z.number().min(0).max(100),
  scale: z.number().positive(),
  rotation: z.number(),
});

const mapNodeSchema = z.object({
  id: z.string().min(1),
  row: z.number().int().min(0).max(20),
  col: z.number().int().min(0),
  x: z.number().min(0).max(100),
  type: z.enum([
    'start',
    'combat',
    'elite',
    'event',
    'shop',
    'campfire',
    'boss',
  ]),
  difficulty: z.enum(['easy', 'hard', 'elite', 'boss']).optional(),
  connections: z.array(z.string()),
  label: z.string().optional(),
  encounterEnemyIds: z.array(z.string()).optional(),
  miniBossId: z.string().optional(),
  bossId: z.string().optional(),
});

const mapStateSchema = z.object({
  act: z.number().int().min(1),
  seed: z.number().int(),
  areaId: z.string(),
  areaName: z.string(),
  biomeId: z
    .enum(['floresta', 'cavernas', 'deserto', 'abismo', 'vulcao'])
    .optional(),
  totalRows: z.number().int().min(1).max(30).optional(),
  nodes: z.array(mapNodeSchema),
  decorations: z.array(mapDecorationSchema).optional(),
  currentNodeId: z.string(),
  visitedNodeIds: z.array(z.string()),
  completedNodeIds: z.array(z.string()),
});

const nextCombatModifiersSchema = z
  .object({
    combatModifier: z
      .enum([
        'emboscada',
        'inimigos_enfraquecidos',
        'combate_elite',
        'bencao_escudo',
      ])
      .nullable()
      .optional(),
    startCurse: z.enum(['veneno', 'hex']).nullable().optional(),
    partyDamageBonusPct: z.number().optional(),
    partyStartShieldPct: z.number().optional(),
    enemiesWeakenedPct: z.number().optional(),
    sourceNote: z.string().optional(),
  })
  .passthrough();

const relicSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string(),
  rarity: z.enum(['common', 'rare', 'boss']),
  icon: z.string(),
  effect: z.record(z.number()),
});

const updateRunSchema = z.object({
  currentAct: z.number().int().min(1).optional(),
  biome: z.string().trim().min(1).max(64).optional(),
  currentBiome: z
    .enum(['floresta', 'cavernas', 'deserto', 'abismo', 'vulcao'])
    .optional(),
  campaignRoute: z
    .enum(['cavernas_abismo', 'deserto_vulcao'])
    .nullable()
    .optional(),
  victoryBossId: z.string().trim().min(1).max(64).nullable().optional(),
  currentStage: z.number().int().min(1).optional(),
  maxStages: z.number().int().min(1).optional(),
  status: z.enum(['active', 'victory', 'defeat']).optional(),
  level: z.number().int().min(1).optional(),
  xp: z.number().int().min(0).optional(),
  xpToNext: z.number().int().min(1).optional(),
  hp: z.number().int().min(0).optional(),
  maxHp: z.number().int().min(1).optional(),
  mana: z.number().int().min(0).optional(),
  maxMana: z.number().int().min(0).optional(),
  gold: z.number().int().min(0).optional(),
  turnsTaken: z.number().int().min(0).optional(),
  statsJson: statsSchema.optional(),
  inventoryJson: z.array(inventoryItemSchema).optional(),
  storyFlagsJson: z.record(z.union([z.boolean(), z.string(), z.number()])).optional(),
  visitedEventsJson: z.array(z.string()).optional(),
  mapStateJson: mapStateSchema.nullable().optional(),
  nextCombatModifiersJson: nextCombatModifiersSchema.optional(),
  relicsJson: z.array(relicSchema).optional(),
  materialsJson: z.array(materialStackSchema).optional(),
  equipmentBagJson: z.array(equipmentInstanceSchema).optional(),
});

const logEventSchema = z.object({
  stageNumber: z.number().int().min(1),
  eventId: z.string().min(1),
  choiceId: z.string().min(1),
  outcomeText: z.string().min(1),
  storyFlagsPatch: z
    .record(z.union([z.boolean(), z.string(), z.number()]))
    .optional(),
});

const uuidSchema = z.string().uuid();

// POST /api/runs - cria nova run para o jogador autenticado (via JWT)
router.post('/', requireAuth, async (req, res, next) => {
  try {
    const parsed = createRunSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Dados inválidos para criar run',
        details: parsed.error.flatten(),
      });
      return;
    }

    const authUser = req.user!;
    const { className, companionClassName, partyClasses, biome } = parsed.data;

    const [player] = await db
      .select()
      .from(players)
      .where(eq(players.id, authUser.id))
      .limit(1);

    if (!player) {
      res.status(401).json({ error: 'Jogador autenticado não encontrado.' });
      return;
    }

    let resolvedParty: HeroClassName[];
    if (partyClasses && partyClasses.length > 0) {
      resolvedParty = partyClasses.slice(0, 4).map(normalizeClassName);
    } else {
      const leaderClass = normalizeClassName(className);
      if (companionClassName) {
        resolvedParty = [leaderClass, normalizeClassName(companionClassName)];
      } else {
        resolvedParty = [
          leaderClass,
          leaderClass === 'Cavaleiro' ? 'Curandeiro' : 'Cavaleiro',
        ];
      }
    }

    // Security check: enforce that every selected class is unlocked on this account!
    const unlockedClasses = await getPlayerUnlockedClasses(authUser.id);
    const unlockedSet = new Set<string>(unlockedClasses);
    for (const cls of resolvedParty) {
      const clsId = getClassIdFromName(cls);
      if (!unlockedSet.has(clsId)) {
        res.status(403).json({
          code: 'CLASS_LOCKED',
          lockedClassId: clsId,
          error: `Você ainda não desbloqueou a classe ${cls} na sua conta.`,
        });
        return;
      }
    }

    const leaderClass = resolvedParty[0];
    const template = CLASS_TEMPLATES[leaderClass];
    const initialStats = buildInitialPartyStats(resolvedParty, player.username);
    const partyLabel = resolvedParty.join(', ');

    // Encerra qualquer run ativa anterior deste jogador como derrota/abandonada
    await db
      .update(runs)
      .set({ status: 'defeat', updatedAt: new Date() })
      .where(and(eq(runs.playerId, player.id), eq(runs.status, 'active')));

    const area1 = getAreaConfig(1, 'floresta');
    const initialMap = generateAreaMap(1, 'floresta');

    const [createdRun] = await db
      .insert(runs)
      .values({
        playerId: player.id,
        className: partyLabel,
        currentAct: 1,
        biome: biome ?? area1.name,
        currentBiome: 'floresta',
        campaignRoute: null,
        victoryBossId: null,
        currentStage: 1,
        maxStages: MAP_TOTAL_ROWS,
        status: 'active',
        level: 1,
        xp: 0,
        xpToNext: template.xpToNext,
        hp: template.hp,
        maxHp: template.maxHp,
        mana: template.mana,
        maxMana: template.maxMana,
        gold: template.gold,
        turnsTaken: 0,
        statsJson: initialStats,
        inventoryJson: template.inventory.map((item) => ({
          ...item,
          effect: item.effect ? { ...item.effect } : undefined,
        })),
        storyFlagsJson: {
          leader_class: leaderClass,
          party_size: resolvedParty.length,
        },
        visitedEventsJson: [],
        mapStateJson: initialMap,
        nextCombatModifiersJson: {},
        relicsJson: [],
      })
      .returning();

    res.status(201).json({
      player: toPlayerDTO(player),
      run: toRunDTO(createdRun, player.username),
    });
  } catch (err) {
    next(err);
  }
});

async function respondWithActiveRunForPlayer(
  playerId: string,
  res: import('express').Response
) {
  const [player] = await db
    .select()
    .from(players)
    .where(eq(players.id, playerId))
    .limit(1);

  if (!player) {
    res.status(404).json({ error: 'Jogador não encontrado' });
    return;
  }

  const [activeRun] = await db
    .select()
    .from(runs)
    .where(and(eq(runs.playerId, player.id), eq(runs.status, 'active')))
    .orderBy(desc(runs.updatedAt))
    .limit(1);

  if (!activeRun) {
    res
      .status(404)
      .json({ error: 'Nenhuma run ativa encontrada para este jogador' });
    return;
  }

  let resolvedRun = activeRun;
  if (!resolvedRun.mapStateJson) {
    const act = resolvedRun.currentAct ?? 1;
    const area = getAreaConfig(act);
    const generated = generateAreaMap(act);
    const [patched] = await db
      .update(runs)
      .set({
        currentAct: act,
        biome: area.name,
        mapStateJson: generated,
        updatedAt: new Date(),
      })
      .where(eq(runs.id, resolvedRun.id))
      .returning();
    if (patched) resolvedRun = patched;
  }

  const eventsLog = await db
    .select()
    .from(runEventsLog)
    .where(eq(runEventsLog.runId, resolvedRun.id))
    .orderBy(asc(runEventsLog.createdAt));

  res.json({
    player: toPlayerDTO(player),
    run: toRunDTO(resolvedRun, player.username),
    eventsLog: eventsLog.map(toEventLogDTO),
  });
}

// GET /api/runs/active - recupera run ativa do jogador logado direto pelo JWT
router.get('/active', requireAuth, async (req, res, next) => {
  try {
    await respondWithActiveRunForPlayer(req.user!.id, res);
  } catch (err) {
    next(err);
  }
});

// GET /api/runs/active/:username - compatibilidade protegida (apenas para o próprio usuário autenticado)
router.get('/active/:username', requireAuth, async (req, res, next) => {
  try {
    const requestedUsername = req.params.username.trim();
    if (requestedUsername !== req.user!.username) {
      res.status(403).json({
        error: 'Você não tem permissão para acessar a run de outro jogador.',
      });
      return;
    }
    await respondWithActiveRunForPlayer(req.user!.id, res);
  } catch (err) {
    next(err);
  }
});

// PATCH /api/runs/:id - salva progresso após combates ou eventos (apenas dono da run)
router.patch('/:id', requireAuth, async (req, res, next) => {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      res.status(400).json({ error: 'ID da run inválido' });
      return;
    }

    const parsed = updateRunSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Payload inválido para atualizar run',
        details: parsed.error.flatten(),
      });
      return;
    }

    const [existingRun] = await db
      .select({ id: runs.id, playerId: runs.playerId })
      .from(runs)
      .where(eq(runs.id, idCheck.data))
      .limit(1);

    if (!existingRun) {
      res.status(404).json({ error: 'Run não encontrada' });
      return;
    }

    if (existingRun.playerId !== req.user!.id) {
      res.status(403).json({
        error: 'Você não tem permissão para alterar esta run.',
      });
      return;
    }

    const data = parsed.data;
    const syncedTurns =
      data.turnsTaken !== undefined
        ? data.turnsTaken
        : data.statsJson?.turns;

    const updatePayload: Partial<typeof runs.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (data.currentAct !== undefined) updatePayload.currentAct = data.currentAct;
    if (data.biome !== undefined) updatePayload.biome = data.biome;
    if (data.currentBiome !== undefined) {
      updatePayload.currentBiome = data.currentBiome;
    }
    if (data.campaignRoute !== undefined) {
      updatePayload.campaignRoute = data.campaignRoute;
    }
    if (data.victoryBossId !== undefined) {
      updatePayload.victoryBossId = data.victoryBossId;
    }
    if (data.currentStage !== undefined) updatePayload.currentStage = data.currentStage;
    if (data.maxStages !== undefined) updatePayload.maxStages = data.maxStages;
    if (data.status !== undefined) updatePayload.status = data.status;
    if (data.level !== undefined) updatePayload.level = data.level;
    if (data.xp !== undefined) updatePayload.xp = data.xp;
    if (data.xpToNext !== undefined) updatePayload.xpToNext = data.xpToNext;
    if (data.hp !== undefined) updatePayload.hp = data.hp;
    if (data.maxHp !== undefined) updatePayload.maxHp = data.maxHp;
    if (data.mana !== undefined) updatePayload.mana = data.mana;
    if (data.maxMana !== undefined) updatePayload.maxMana = data.maxMana;
    if (data.gold !== undefined) updatePayload.gold = data.gold;
    if (syncedTurns !== undefined) updatePayload.turnsTaken = syncedTurns;
    if (data.statsJson !== undefined) {
      updatePayload.statsJson = {
        atk: data.statsJson.atk ?? data.statsJson.attack ?? 10,
        mag: data.statsJson.mag ?? data.statsJson.magic ?? 10,
        def: data.statsJson.def ?? data.statsJson.defense ?? 8,
        res: data.statsJson.res ?? 8,
        spd: data.statsJson.spd ?? data.statsJson.speed ?? 10,
        crit: data.statsJson.crit ?? data.statsJson.critChance ?? 0.1,
        turns: syncedTurns ?? data.statsJson.turns,
        monstersDefeated: data.statsJson.monstersDefeated,
        party: data.statsJson.party,
      };
    }
    if (data.inventoryJson !== undefined) updatePayload.inventoryJson = data.inventoryJson;
    if (data.storyFlagsJson !== undefined) updatePayload.storyFlagsJson = data.storyFlagsJson;
    if (data.visitedEventsJson !== undefined) {
      updatePayload.visitedEventsJson = data.visitedEventsJson;
    }
    if (data.mapStateJson !== undefined) {
      updatePayload.mapStateJson = data.mapStateJson as MapState | null;
    }
    if (data.nextCombatModifiersJson !== undefined) {
      updatePayload.nextCombatModifiersJson =
        data.nextCombatModifiersJson as NextCombatModifiers;
    }
    if (data.relicsJson !== undefined) {
      updatePayload.relicsJson = (data.relicsJson as RelicDTO[]).slice(0, 1);
    }
    if (data.materialsJson !== undefined) {
      updatePayload.materialsJson = data.materialsJson;
    }
    if (data.equipmentBagJson !== undefined) {
      updatePayload.equipmentBagJson = data.equipmentBagJson;
    }

    const [updatedRun] = await db
      .update(runs)
      .set(updatePayload)
      .where(eq(runs.id, idCheck.data))
      .returning();

    if (!updatedRun) {
      res.status(404).json({ error: 'Run não encontrada' });
      return;
    }

    const [player] = await db
      .select()
      .from(players)
      .where(eq(players.id, updatedRun.playerId))
      .limit(1);

    res.json({ run: toRunDTO(updatedRun, player?.username) });
  } catch (err) {
    next(err);
  }
});

// GET /api/runs/:id/events - retorna a linha do tempo de escolhas da run (apenas dono da run)
router.get('/:id/events', requireAuth, async (req, res, next) => {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      res.status(400).json({ error: 'ID da run inválido' });
      return;
    }

    const [existingRun] = await db
      .select({ id: runs.id, playerId: runs.playerId })
      .from(runs)
      .where(eq(runs.id, idCheck.data))
      .limit(1);

    if (!existingRun) {
      res.status(404).json({ error: 'Run não encontrada' });
      return;
    }

    if (existingRun.playerId !== req.user!.id) {
      res.status(403).json({
        error: 'Você não tem permissão para visualizar os eventos desta run.',
      });
      return;
    }

    const logs = await db
      .select()
      .from(runEventsLog)
      .where(eq(runEventsLog.runId, idCheck.data))
      .orderBy(asc(runEventsLog.createdAt));

    res.json({ eventsLog: logs.map(toEventLogDTO) });
  } catch (err) {
    next(err);
  }
});

// POST /api/runs/:id/events - registra decisão de evento aleatório no histórico (apenas dono da run)
router.post('/:id/events', requireAuth, async (req, res, next) => {
  try {
    const idCheck = uuidSchema.safeParse(req.params.id);
    if (!idCheck.success) {
      res.status(400).json({ error: 'ID da run inválido' });
      return;
    }

    const parsed = logEventSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Payload inválido para registrar evento',
        details: parsed.error.flatten(),
      });
      return;
    }

    const [existingRun] = await db
      .select()
      .from(runs)
      .where(eq(runs.id, idCheck.data))
      .limit(1);

    if (!existingRun) {
      res.status(404).json({ error: 'Run não encontrada' });
      return;
    }

    if (existingRun.playerId !== req.user!.id) {
      res.status(403).json({
        error: 'Você não tem permissão para registrar eventos nesta run.',
      });
      return;
    }

    const { stageNumber, eventId, choiceId, outcomeText, storyFlagsPatch } =
      parsed.data;

    const [createdLog] = await db
      .insert(runEventsLog)
      .values({
        runId: existingRun.id,
        stageNumber,
        eventId,
        choiceId,
        outcomeText,
      })
      .returning();

    const visitedSet = new Set(existingRun.visitedEventsJson ?? []);
    visitedSet.add(eventId);

    const mergedFlags = {
      ...(existingRun.storyFlagsJson ?? {}),
      ...(storyFlagsPatch ?? {}),
    };

    const [updatedRun] = await db
      .update(runs)
      .set({
        visitedEventsJson: Array.from(visitedSet),
        storyFlagsJson: mergedFlags,
        updatedAt: new Date(),
      })
      .where(eq(runs.id, existingRun.id))
      .returning();

    const [player] = await db
      .select()
      .from(players)
      .where(eq(players.id, updatedRun.playerId))
      .limit(1);

    res.status(201).json({
      eventLog: toEventLogDTO(createdLog),
      run: toRunDTO(updatedRun, player?.username),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
