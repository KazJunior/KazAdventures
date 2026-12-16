import crypto from 'node:crypto';
import { Router } from 'express';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import {
  rooms,
  roomMembers,
  runs,
  runEventsLog,
  playerUnlockedClasses,
  type RoomRow,
  type RoomMemberRow,
  type RunRow,
} from '../db/schema.js';
import { requireAuth } from '../middleware/requireAuth.js';
import {
  buildRoomPusherPayload,
  notifyClassUnlocked,
  notifyRoomUpdate,
} from '../lib/pusher.js';
import { getPlayerUnlockedClasses } from '../utils/auth.js';
import {
  computeClassSkillPicksGain,
  getFullCoreSkillKit,
  mapLearnedSkillsOnEvolution,
  resolveLearnedClassSkillIds,
} from '../../../shared/utils/heroSkills.js';
import { unlockRecipeForPlayer } from '../utils/recipes.js';
import {
  CLASS_TEMPLATES,
  buildCoopPartyStats,
  cloneConsumables,
  getServerXpToNext,
  normalizeClassName,
  recalculateServerHeroStats,
} from '../data/classes.js';
import {
  getClassIdFromName,
  getClassNameFromId,
} from '../../../shared/data/classes.js';
import { findEvolutionById } from '../../../shared/data/evolutions.js';
import { findBranchingEventById } from '../../../shared/data/branchingEvents.js';
import { findClassUnlockEventById } from '../../../shared/data/classUnlockEvents.js';
import { findEvolutionEventById } from '../../../shared/data/evolutionEvents.js';
import { pickNextEvent } from '../../../shared/utils/eventDirector.js';
import {
  RELICS_CATALOG,
  getAreaConfig,
  pickRandomRelic,
} from '../../../shared/data/areas.js';
import {
  BIOMES,
  getCampaignRouteForBiome,
  getNextBiomeChoices,
  isCampaignFinalBiome,
  isValidBiomeId,
  resolveBiomeId,
} from '../../../shared/data/biomes.js';
import { getEquipmentDef } from '../../../shared/data/itemsAndCrafting.js';
import {
  MAP_TOTAL_ROWS,
  generateAreaMap,
  normalizeMapState,
} from '../../../shared/utils/mapGenerator.js';
import {
  EVENTS_CATALOG,
} from '../../../shared/data/events.js';
import {
  findUnlockableSkillById,
  getUnlockableSkillsForClass,
} from '../../../shared/data/unlockableSkills.js';
import {
  UNLOCKABLE_CLASS_IDS,
  createEmptyPublicInventory,
  evaluateEventCondition,
  mergeMaterialStacks,
  pickWeightedRandomOutcome,
  resolveEventItemById,
  summarizeEventEffect,
  type ActiveBranchingEventState,
  type AllocatableStatKey,
  type AllocatedStats,
  type AreaTransitionMode,
  type BiomeId,
  type CampaignRoute,
  type EquipmentInstance,
  type EventEffect,
  type HeroClassId,
  type HeroClassName,
  type InventoryItem,
  type MapState,
  type MaterialStack,
  type NextCombatModifiers,
  type PartyMemberState,
  type RelicDTO,
  type RoomDTO,
  type RoomEvolutionEventState,
  type RoomMemberDTO,
  type RoomReadyChecksState,
  type RoomSyncState,
  type RoomVoteState,
  type RunDTO,
  type StoryFlags,
  type UnlockableClassId,
} from '../../../shared/types/index.js';

const router = Router();

// All multiplayer room routes require JWT auth
router.use(requireAuth);

// Legible uppercase room code alphabet (no 0/O/1/I)
const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 6;
const MAX_ROOM_PLAYERS = 4;

function generateRoomCode(): string {
  const bytes = crypto.randomBytes(ROOM_CODE_LENGTH);
  let out = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    out += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return out;
}

function normalizeCode(raw: string): string {
  return raw.trim().toUpperCase();
}

function getMaxClassesPerPlayer(memberCount: number): number {
  if (memberCount <= 1) return 4;
  if (memberCount === 2) return 2;
  return 1; // 3 or 4 players: max 1 class per player
}

/**
 * Applies a Branching EventEffect across individual room_members (gold, items, relics)
 * and run party heroes (XP with level-ups, % HP, % Mana, stat points, story flags, combat modifiers).
 */
async function applyBranchingEventEffectToRoom(
  effect: EventEffect | undefined,
  run: RunRow,
  members: RoomMemberRow[]
): Promise<{
  nextParty: PartyMemberState[];
  nextFlags: StoryFlags;
  nextMods: NextCombatModifiers;
  summaryTags: string[];
}> {
  const baseParty = [...(run.statsJson.party ?? [])];
  const nextFlags: StoryFlags = { ...(run.storyFlagsJson ?? {}) };
  const nextMods: NextCombatModifiers = {
    ...(run.nextCombatModifiersJson ?? {}),
  };

  if (!effect) {
    return { nextParty: baseParty, nextFlags, nextMods, summaryTags: [] };
  }

  let sampleGrantedRelicName: string | null = null;
  let sampleGrantedRecipeName: string | null = null;
  let grantedExclusiveItemName: string | null = null;

  // 1. Individual per-player rewards/costs on room_members (gold, items, relics, recipes, exclusive equipment)
  if (
    (effect.goldDelta && effect.goldDelta !== 0) ||
    effect.grantItemId ||
    effect.grantRandomRelic ||
    effect.grantRecipeId ||
    effect.grantExclusiveItemId
  ) {
    const grantedItem = effect.grantItemId
      ? resolveEventItemById(effect.grantItemId)
      : null;
    const exclusiveDef = effect.grantExclusiveItemId
      ? getEquipmentDef(effect.grantExclusiveItemId)
      : undefined;
    if (exclusiveDef) {
      grantedExclusiveItemName = exclusiveDef.name;
    }

    for (const m of members) {
      const nextGold = Math.max(0, m.gold + (effect.goldDelta ?? 0));
      const nextInv: InventoryItem[] = [...(m.inventoryJson ?? [])];
      const nextRelics: RelicDTO[] = [...(m.relicsJson ?? [])];
      const nextBag: EquipmentInstance[] = [...(m.equipmentBagJson ?? [])];

      if (grantedItem) {
        const idx = nextInv.findIndex((i) => i.id === grantedItem.id);
        if (idx >= 0) {
          nextInv[idx] = {
            ...nextInv[idx],
            quantity: nextInv[idx].quantity + grantedItem.quantity,
          };
        } else {
          nextInv.push({ ...grantedItem });
        }
      }

      if (effect.grantRandomRelic) {
        const picked = pickRandomRelic(nextRelics.map((r) => r.id), false);
        if (picked) {
          nextRelics.push(picked);
          if (!sampleGrantedRelicName) sampleGrantedRelicName = picked.name;
        }
      }

      if (exclusiveDef) {
        nextBag.push({
          instanceId: crypto.randomUUID(),
          itemId: exclusiveDef.id,
        });
      }

      if (effect.grantRecipeId) {
        const unlocked = await unlockRecipeForPlayer(
          m.playerId,
          effect.grantRecipeId
        );
        if (unlocked.resultItemName && !sampleGrantedRecipeName) {
          sampleGrantedRecipeName = unlocked.resultItemName;
        }
      }

      await db
        .update(roomMembers)
        .set({
          gold: nextGold,
          inventoryJson: nextInv,
          relicsJson: nextRelics,
          equipmentBagJson: nextBag,
        })
        .where(eq(roomMembers.id, m.id));
    }
  }

  // 2. Hero-level updates (HP %, Mana %, XP with level-up loop, Stat Points)
  const nextParty = baseParty.map((h) => {
    let hp = h.hp;
    let mana = h.mana;
    const prevLevel = h.level;
    let level = h.level;
    let xp = h.xp;
    let xpToNext = h.xpToNext || getServerXpToNext(level);
    let unspentStatPoints = h.unspentStatPoints + (effect.grantStatPoint ?? 0);
    const pendingSkillMilestones = [...(h.pendingSkillMilestones ?? [])];
    let pendingClassSkillPicks = Math.max(0, h.pendingClassSkillPicks ?? 0);

    if (effect.hpPercentDelta && hp > 0) {
      const delta = Math.round(h.maxHp * effect.hpPercentDelta);
      hp = Math.max(1, Math.min(h.maxHp, hp + delta));
    }

    if (effect.manaPercentDelta) {
      const delta = Math.round(h.maxMana * effect.manaPercentDelta);
      mana = Math.max(0, Math.min(h.maxMana, mana + delta));
    }

    let maxHp = h.maxHp;
    let maxMana = h.maxMana;
    let atk = h.atk;
    let mag = h.mag;
    let def = h.def;
    let res = h.res;
    let spd = h.spd;
    let crit = h.crit;

    if (effect.xpDelta && effect.xpDelta > 0) {
      xp += effect.xpDelta;
      while (xp >= xpToNext) {
        xp -= xpToNext;
        level += 1;
        xpToNext = getServerXpToNext(level);
        unspentStatPoints += 3;
        if (level % 5 === 0) {
          pendingSkillMilestones.push(level);
        }
        const computed = recalculateServerHeroStats(
          normalizeClassName(h.className),
          level,
          h.allocatedStats ?? { vit: 0, str: 0, int: 0, fort: 0, agi: 0 },
          {
            maxHp: h.bonusMaxHp,
            maxMana: h.bonusMaxMana,
            atk: h.bonusAtk,
            mag: h.bonusMag,
            def: h.bonusDef,
            res: h.bonusRes,
            spd: h.bonusSpd,
            crit: h.bonusCrit,
          },
          h.evolutionId,
          h.equipment
        );
        maxHp = computed.maxHp;
        maxMana = computed.maxMana;
        atk = computed.atk;
        mag = computed.mag;
        def = computed.def;
        res = computed.res;
        spd = computed.spd;
        crit = computed.crit;
        if (hp > 0) {
          hp = Math.min(maxHp, hp + Math.max(1, Math.round(maxHp * 0.15)));
        }
      }
      if (level > prevLevel) {
        const learnedCount = resolveLearnedClassSkillIds(
          normalizeClassName(h.className),
          h.evolutionId,
          h.learnedClassSkillIds
        ).length;
        pendingClassSkillPicks += computeClassSkillPicksGain(
          prevLevel,
          level,
          learnedCount,
          pendingClassSkillPicks
        );
      }
    }

    return {
      ...h,
      level,
      xp,
      xpToNext,
      unspentStatPoints,
      pendingClassSkillPicks,
      pendingSkillMilestones,
      hp,
      maxHp,
      mana,
      maxMana,
      atk,
      mag,
      def,
      res,
      spd,
      crit,
    };
  });

  if (effect.setStoryFlag) {
    nextFlags[effect.setStoryFlag.key] = effect.setStoryFlag.value;
  }

  if (effect.nextCombatModifier) {
    nextMods.customModifier = effect.nextCombatModifier;
    nextMods.sourceNote = effect.nextCombatModifier.label;
  }

  const summaryTags = summarizeEventEffect(effect, sampleGrantedRelicName, {
    recipeName: sampleGrantedRecipeName,
    exclusiveItemName: grantedExclusiveItemName,
  });
  return { nextParty, nextFlags, nextMods, summaryTags };
}

function toRoomDTO(row: RoomRow): RoomDTO {
  return {
    id: row.id,
    code: row.code,
    hostPlayerId: row.hostPlayerId,
    status: row.status,
    runId: row.runId ?? null,
    version: row.version,
    voteStateJson: row.voteStateJson ?? null,
    readyChecksJson: row.readyChecksJson ?? {},
    syncStateJson: row.syncStateJson ?? null,
    publicInventoryJson: row.publicInventoryJson ?? createEmptyPublicInventory(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toMemberDTO(row: RoomMemberRow): RoomMemberDTO {
  return {
    id: row.id,
    roomId: row.roomId,
    playerId: row.playerId,
    username: row.username,
    selectedClassesJson: row.selectedClassesJson ?? [],
    isReady: row.isReady,
    gold: row.gold,
    inventoryJson: row.inventoryJson ?? [],
    relicsJson: row.relicsJson ?? [],
    materialsJson: row.materialsJson ?? [],
    equipmentBagJson: row.equipmentBagJson ?? [],
    joinedAt: row.joinedAt.toISOString(),
  };
}

function toRunDTO(row: RunRow): RunDTO {
  return {
    id: row.id,
    playerId: row.playerId,
    className: row.className,
    currentAct: row.currentAct ?? 1,
    biome: row.biome,
    currentBiome: resolveBiomeId(
      row.currentBiome || row.mapStateJson?.biomeId || row.biome,
      row.currentAct ?? 1
    ),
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

async function loadRoomByCode(code: string): Promise<{
  room: RoomRow;
  members: RoomMemberRow[];
  run: RunRow | null;
} | null> {
  const [room] = await db
    .select()
    .from(rooms)
    .where(eq(rooms.code, normalizeCode(code)))
    .limit(1);

  if (!room) return null;

  // Parallelize independent NeonDB queries (members + run) to cut latency
  const [members, runRows] = await Promise.all([
    db
      .select()
      .from(roomMembers)
      .where(eq(roomMembers.roomId, room.id))
      .orderBy(asc(roomMembers.joinedAt)),
    room.runId
      ? db.select().from(runs).where(eq(runs.id, room.runId)).limit(1)
      : Promise.resolve([] as RunRow[]),
  ]);

  return { room, members, run: runRows[0] ?? null };
}

function markMapNodeCompleted(
  map: MapState | null | undefined,
  nodeId?: string
): MapState | null {
  if (!map) return null;
  const targetId = nodeId ?? map.currentNodeId;
  if (map.completedNodeIds.includes(targetId)) return map;
  return {
    ...map,
    completedNodeIds: [...map.completedNodeIds, targetId],
  };
}

function buildNextAreaTransition(
  currentRun: RunRow,
  chosenBiomeInput?: string | null
): {
  isCampaignVictory: boolean;
  completedRoute: CampaignRoute | null;
  victoryBossId: string | null;
  nextAct: number;
  nextBiomeId: BiomeId;
  nextBiome: string;
  nextMap: MapState | null;
  nextParty: PartyMemberState[];
  leader: PartyMemberState;
} {
  const currentAct = currentRun.currentAct ?? 1;
  const currentBiomeId = resolveBiomeId(
    currentRun.currentBiome ||
      currentRun.mapStateJson?.biomeId ||
      currentRun.mapStateJson?.areaId ||
      currentRun.biome,
    currentAct
  );
  const party = currentRun.statsJson.party ?? [];
  // Inter-act transition rest: +40% HP (revives fallen to 40%) and 100% Mana!
  const nextParty: PartyMemberState[] = party.map((h) => ({
    ...h,
    hp:
      h.hp <= 0
        ? Math.max(1, Math.round(h.maxHp * 0.4))
        : Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.4)),
    mana: h.maxMana,
  }));
  const leader = nextParty[0];

  const allowedNext = getNextBiomeChoices(currentBiomeId);
  if (isCampaignFinalBiome(currentBiomeId) || allowedNext.length === 0) {
    return {
      isCampaignVictory: true,
      completedRoute: getCampaignRouteForBiome(currentBiomeId),
      victoryBossId: BIOMES[currentBiomeId].bossId,
      nextAct: currentAct,
      nextBiomeId: currentBiomeId,
      nextBiome: currentRun.biome,
      nextMap: currentRun.mapStateJson,
      nextParty,
      leader,
    };
  }

  const nextBiomeId: BiomeId =
    isValidBiomeId(chosenBiomeInput) && allowedNext.includes(chosenBiomeInput)
      ? chosenBiomeInput
      : allowedNext[0];
  const nextAct = BIOMES[nextBiomeId].act;
  const nextArea = getAreaConfig(nextAct, nextBiomeId);
  const nextMap = generateAreaMap(nextAct, nextBiomeId);

  return {
    isCampaignVictory: false,
    completedRoute: getCampaignRouteForBiome(nextBiomeId),
    victoryBossId: null,
    nextAct,
    nextBiomeId,
    nextBiome: nextArea.name,
    nextMap,
    nextParty,
    leader,
  };
}

function applyXpToHero(hero: PartyMemberState, xpGain: number): PartyMemberState {
  if (xpGain <= 0) return hero;
  const prevLevel = hero.level;
  let level = hero.level;
  let xp = hero.xp + xpGain;
  let xpToNext = hero.xpToNext || getServerXpToNext(level);
  let unspentStatPoints = hero.unspentStatPoints;
  const pendingSkillMilestones = [...(hero.pendingSkillMilestones ?? [])];
  let gainedLevels = 0;

  while (xp >= xpToNext) {
    xp -= xpToNext;
    level += 1;
    gainedLevels += 1;
    unspentStatPoints += 3;
    xpToNext = getServerXpToNext(level);
    if (level % 5 === 0) {
      pendingSkillMilestones.push(level);
    }
  }

  const className = normalizeClassName(hero.className);
  const learnedCount = resolveLearnedClassSkillIds(
    className,
    hero.evolutionId,
    hero.learnedClassSkillIds
  ).length;
  const nextPendingClassSkillPicks =
    Math.max(0, hero.pendingClassSkillPicks ?? 0) +
    computeClassSkillPicksGain(
      prevLevel,
      level,
      learnedCount,
      hero.pendingClassSkillPicks ?? 0
    );
  const computed = recalculateServerHeroStats(
    className,
    level,
    hero.allocatedStats ?? { vit: 0, str: 0, int: 0, fort: 0, agi: 0 },
    {
      maxHp: hero.bonusMaxHp,
      maxMana: hero.bonusMaxMana,
      atk: hero.bonusAtk,
      mag: hero.bonusMag,
      def: hero.bonusDef,
      res: hero.bonusRes,
      spd: hero.bonusSpd,
      crit: hero.bonusCrit,
    },
    hero.evolutionId,
    hero.equipment
  );

  const levelHeal =
    gainedLevels > 0 ? Math.round(computed.maxHp * 0.15 * gainedLevels) : 0;
  const nextHp =
    hero.hp > 0
      ? Math.min(computed.maxHp, hero.hp + levelHeal)
      : Math.min(computed.maxHp, levelHeal);

  return {
    ...hero,
    level,
    xp,
    xpToNext,
    unspentStatPoints,
    pendingClassSkillPicks: nextPendingClassSkillPicks,
    pendingSkillMilestones,
    hp: nextHp,
    maxHp: computed.maxHp,
    mana: Math.min(computed.maxMana, hero.mana),
    maxMana: computed.maxMana,
    atk: computed.atk,
    mag: computed.mag,
    def: computed.def,
    res: computed.res,
    spd: computed.spd,
    crit: computed.crit,
  };
}

// =========================================================================
// Zod Schemas
// =========================================================================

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

const joinRoomSchema = z.object({
  code: z.string().trim().min(4).max(12),
});

const selectionSchema = z.object({
  classes: z.array(validClassInput).max(4),
  isReady: z.boolean().optional(),
});

const combatActionSchema = z.object({
  expectedVersion: z.number().int().min(1),
  nextCombatState: z.record(z.unknown()).nullable(),
  lastActionEvent: z
    .object({
      id: z.string().min(1),
      actorId: z.string().min(1),
      skillId: z.string().optional(),
      targetIds: z.array(z.string()),
      animationType: z.string().optional(),
      vfxColor: z.string().optional(),
      shakeIntensity: z.number().optional(),
      popups: z
        .array(
          z.object({
            position: z.tuple([z.number(), z.number(), z.number()]),
            text: z.string(),
            kind: z.enum(['normal', 'crit', 'heal', 'shield', 'status', 'xp']),
          })
        )
        .optional(),
      effectsSummary: z.string().optional(),
    })
    .nullable()
    .optional(),
  consumedItemId: z.string().min(1).optional(),
  goldDeltaByPlayer: z.record(z.number().int()).optional(),
  lootDropsByPlayer: z
    .record(
      z.object({
        materials: z
          .array(
            z.object({
              materialId: z.string().min(1),
              quantity: z.number().int().min(1),
            })
          )
          .optional(),
        recipeIds: z.array(z.string().min(1)).optional(),
        exclusiveItemIds: z.array(z.string().min(1)).optional(),
      })
    )
    .optional(),
  screenPhase: z
    .enum([
      'lobby',
      'map',
      'battle',
      'event',
      'event_result',
      'shop',
      'campfire',
      'levelup',
      'area_cleared',
      'campaign_victory',
      'victory',
      'defeat',
    ])
    .optional(),
  runPatch: z
    .object({
      status: z.enum(['active', 'victory', 'defeat']).optional(),
      currentBiome: z
        .enum(['floresta', 'cavernas', 'deserto', 'abismo', 'vulcao'])
        .optional(),
      campaignRoute: z
        .enum(['cavernas_abismo', 'deserto_vulcao'])
        .nullable()
        .optional(),
      victoryBossId: z.string().min(1).max(64).nullable().optional(),
      turnsTaken: z.number().int().min(0).optional(),
      monstersDefeated: z.number().int().min(0).optional(),
      party: z.array(z.record(z.unknown())).optional(),
      storyFlagsJson: z
        .record(z.union([z.boolean(), z.string(), z.number()]))
        .optional(),
      nextCombatModifiersJson: z.record(z.unknown()).optional(),
      markCurrentNodeCompleted: z.boolean().optional(),
    })
    .optional(),
});

const statKeyEnum = z.enum(['vit', 'str', 'int', 'fort', 'agi']);

const heroProgressionSchema = z.object({
  heroSlot: z.number().int().min(0).max(3).optional(),
  heroId: z.string().optional(),
  statKey: statKeyEnum.optional(),
  statDeltas: z
    .object({
      vit: z.number().int().min(0).default(0),
      str: z.number().int().min(0).default(0),
      int: z.number().int().min(0).default(0),
      fort: z.number().int().min(0).default(0),
      agi: z.number().int().min(0).default(0),
    })
    .optional(),
  classSkillId: z.string().min(1).optional(),
  milestoneSkillId: z.string().min(1).optional(),
});

const voteSchema = z.object({
  topic: z.enum(['map_node', 'event_choice', 'area_advance', 'act_branch']),
  contextId: z.string().min(1).max(120),
  optionId: z.string().min(1).max(120),
});

const inventoryItemSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  type: z.enum(['consumable', 'relic', 'weapon']),
  description: z.string(),
  quantity: z.number().int().min(1).default(1),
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

const playerActionSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('shop_buy_consumable'),
    item: inventoryItemSchema,
    price: z.number().int().min(0),
  }),
  z.object({
    action: z.literal('shop_buy_relic'),
    relicId: z.string().min(1),
    price: z.number().int().min(0),
  }),
  z.object({
    action: z.literal('shop_heal_hero'),
    heroSlot: z.number().int().min(0).max(3),
    price: z.number().int().min(0),
  }),
  z.object({
    action: z.literal('shop_revive_hero'),
    heroSlot: z.number().int().min(0).max(3),
    price: z.number().int().min(0),
  }),
  z.object({
    action: z.literal('campfire_rest'),
  }),
  z.object({
    action: z.literal('campfire_sharpen'),
  }),
  z.object({
    action: z.literal('campfire_stories'),
  }),
]);

const readyCheckSchema = z.object({
  phase: z.enum([
    'levelup',
    'event_result',
    'evolution_event',
    'shop',
    'campfire',
    'area_cleared',
  ]),
  ready: z.boolean().default(true),
  forceAdvance: z.boolean().optional(),
});

const evolveHeroSchema = z.object({
  heroSlot: z.number().int().min(0).max(3),
  evolutionId: z.string().min(1).max(64),
});

async function getLockedClassesAcrossMembers(
  members: RoomMemberRow[]
): Promise<UnlockableClassId[]> {
  const locked = new Set<UnlockableClassId>();
  const unlockedPerMember = await Promise.all(
    members.map((m) => getPlayerUnlockedClasses(m.playerId))
  );
  for (const list of unlockedPerMember) {
    const owned = new Set<string>(list);
    for (const cid of UNLOCKABLE_CLASS_IDS) {
      if (!owned.has(cid)) {
        locked.add(cid);
      }
    }
  }
  return Array.from(locked);
}

// =========================================================================
// 1. POST /api/rooms - Create a new co-op room with unique 6-char code
// =========================================================================
router.post('/', async (req, res, next) => {
  try {
    const authUser = req.user!;

    let code = generateRoomCode();
    for (let attempt = 0; attempt < 10; attempt++) {
      const [exists] = await db
        .select({ id: rooms.id })
        .from(rooms)
        .where(eq(rooms.code, code))
        .limit(1);
      if (!exists) break;
      code = generateRoomCode();
    }

    const [createdRoom] = await db
      .insert(rooms)
      .values({
        code,
        hostPlayerId: authUser.id,
        status: 'lobby',
        version: 1,
        voteStateJson: null,
        readyChecksJson: {},
        syncStateJson: {
          screenPhase: 'lobby',
          combatState: null,
          activeEvent: null,
          lastActionEvent: null,
        },
      })
      .returning();

    const [hostMember] = await db
      .insert(roomMembers)
      .values({
        roomId: createdRoom.id,
        playerId: authUser.id,
        username: authUser.username,
        selectedClassesJson: ['Cavaleiro'],
        isReady: false,
        gold: 30,
        inventoryJson: cloneConsumables(),
        relicsJson: [],
      })
      .returning();

    await notifyRoomUpdate(createdRoom.code, {
      version: createdRoom.version,
      reason: 'room_created',
      actorUsername: authUser.username,
    });

    res.status(201).json({
      room: toRoomDTO(createdRoom),
      members: [toMemberDTO(hostMember)],
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 2. POST /api/rooms/join - Join room by code (auto-trims 2->3 player picks)
// =========================================================================
router.post('/join', async (req, res, next) => {
  try {
    const parsed = joinRoomSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Código de sala inválido.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const authUser = req.user!;
    const code = normalizeCode(parsed.data.code);
    const loaded = await loadRoomByCode(code);

    if (!loaded) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }

    const { room, members, run } = loaded;

    // Already in room -> idempotently return current state (also supports reconnect!)
    const existingMember = members.find((m) => m.playerId === authUser.id);
    if (existingMember) {
      res.json({
        room: toRoomDTO(room),
        members: members.map(toMemberDTO),
        run: run ? toRunDTO(run) : null,
      });
      return;
    }

    if (room.status !== 'lobby') {
      res.status(409).json({
        code: 'ROOM_ALREADY_STARTED',
        error: 'Esta sala já iniciou a partida ou foi encerrada.',
      });
      return;
    }

    if (members.length >= MAX_ROOM_PLAYERS) {
      res.status(409).json({
        code: 'ROOM_FULL',
        error: 'Esta sala já atingiu o limite máximo de 4 jogadores.',
      });
      return;
    }

    const previousCount = members.length;

    await db.insert(roomMembers).values({
      roomId: room.id,
      playerId: authUser.id,
      username: authUser.username,
      selectedClassesJson: [],
      isReady: false,
      gold: 30,
      inventoryJson: cloneConsumables(),
      relicsJson: [],
    });

    // When room transitions from 2 -> 3 members (or 1 -> 2 with >2 picks),
    // automatically trim anyone exceeding the new per-player class limit & reset isReady!
    const newCount = previousCount + 1;
    const newMaxClasses = getMaxClassesPerPlayer(newCount);

    for (const member of members) {
      const currentPicks = member.selectedClassesJson ?? [];
      if (currentPicks.length > newMaxClasses) {
        const trimmed = currentPicks.slice(0, newMaxClasses);
        await db
          .update(roomMembers)
          .set({
            selectedClassesJson: trimmed,
            isReady: false,
          })
          .where(eq(roomMembers.id, member.id));
      } else if (previousCount === 2 && newCount === 3 && member.isReady) {
        await db
          .update(roomMembers)
          .set({ isReady: false })
          .where(eq(roomMembers.id, member.id));
      }
    }

    const nextVersion = room.version + 1;
    const [[updatedRoom], updatedMembers] = await Promise.all([
      db
        .update(rooms)
        .set({ version: nextVersion, updatedAt: new Date() })
        .where(eq(rooms.id, room.id))
        .returning(),
      db
        .select()
        .from(roomMembers)
        .where(eq(roomMembers.roomId, room.id))
        .orderBy(asc(roomMembers.joinedAt)),
    ]);

    await notifyRoomUpdate(
      updatedRoom.code,
      buildRoomPusherPayload({
        room: updatedRoom,
        members: updatedMembers,
        reason: 'member_joined',
        actorUsername: authUser.username,
      })
    );

    res.json({
      room: toRoomDTO(updatedRoom),
      members: updatedMembers.map(toMemberDTO),
      run: run ? toRunDTO(run) : null,
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 3. POST /api/rooms/:code/leave - Leave room & transfer Host if needed
// =========================================================================
router.post('/:code/leave', async (req, res, next) => {
  try {
    const authUser = req.user!;
    const loaded = await loadRoomByCode(req.params.code);
    if (!loaded) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }

    const { room, members } = loaded;
    const targetMember = members.find((m) => m.playerId === authUser.id);
    if (!targetMember) {
      res.status(404).json({ error: 'Você não está nesta sala.' });
      return;
    }

    await db.delete(roomMembers).where(eq(roomMembers.id, targetMember.id));

    const remaining = members.filter((m) => m.playerId !== authUser.id);
    const nextVersion = room.version + 1;

    if (remaining.length === 0) {
      const [closedRoom] = await db
        .update(rooms)
        .set({
          status: 'finished',
          version: nextVersion,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, room.id))
        .returning();

      await notifyRoomUpdate(closedRoom.code, {
        version: closedRoom.version,
        reason: 'room_closed',
        actorUsername: authUser.username,
      });

      res.json({
        left: true,
        room: toRoomDTO(closedRoom),
        members: [],
      });
      return;
    }

    const nextHostId =
      room.hostPlayerId === authUser.id
        ? remaining[0].playerId
        : room.hostPlayerId;

    // Clean any stale votes or ready-checks from the departed player
    let nextVote = room.voteStateJson;
    if (nextVote && nextVote.votes[authUser.id]) {
      const cleanedVotes = { ...nextVote.votes };
      delete cleanedVotes[authUser.id];
      nextVote = { ...nextVote, votes: cleanedVotes };
    }

    const prevReady = room.readyChecksJson ?? {};
    const nextReady: RoomReadyChecksState = prevReady.readyPlayerIds
      ? {
          ...prevReady,
          readyPlayerIds: prevReady.readyPlayerIds.filter(
            (id) => id !== authUser.id
          ),
        }
      : prevReady;

    const [updatedRoom] = await db
      .update(rooms)
      .set({
        hostPlayerId: nextHostId,
        voteStateJson: nextVote,
        readyChecksJson: nextReady,
        version: nextVersion,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, room.id))
      .returning();

    await notifyRoomUpdate(
      updatedRoom.code,
      buildRoomPusherPayload({
        room: updatedRoom,
        members: remaining,
        reason:
          nextHostId !== room.hostPlayerId ? 'host_transferred' : 'member_left',
        actorUsername: authUser.username,
      })
    );

    res.json({
      left: true,
      room: toRoomDTO(updatedRoom),
      members: remaining.map(toMemberDTO),
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 4. PATCH /api/rooms/:code/selection - Update player's class picks & ready
// =========================================================================
router.patch('/:code/selection', async (req, res, next) => {
  try {
    const parsed = selectionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Seleção de classes inválida.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const authUser = req.user!;
    const loaded = await loadRoomByCode(req.params.code);
    if (!loaded) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }

    const { room, members } = loaded;
    if (room.status !== 'lobby') {
      res.status(409).json({
        error: 'Não é possível alterar classes depois que a partida começou.',
      });
      return;
    }

    const member = members.find((m) => m.playerId === authUser.id);
    if (!member) {
      res.status(403).json({ error: 'Você não faz parte desta sala.' });
      return;
    }

    const normalizedClasses = parsed.data.classes.map(normalizeClassName);
    const maxAllowed = getMaxClassesPerPlayer(members.length);

    if (normalizedClasses.length > maxAllowed) {
      res.status(400).json({
        code: 'CLASS_LIMIT_EXCEEDED',
        maxAllowed,
        error: `Com ${members.length} jogador(es) na sala, cada jogador pode escolher no máximo ${maxAllowed} classe(s).`,
      });
      return;
    }

    // Security check: verify every chosen class is unlocked on THIS player's account
    const unlockedForMe = await getPlayerUnlockedClasses(authUser.id);
    const unlockedSet = new Set<string>(unlockedForMe);
    for (const cls of normalizedClasses) {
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

    const desiredReady =
      parsed.data.isReady !== undefined ? parsed.data.isReady : member.isReady;

    if (desiredReady && normalizedClasses.length === 0) {
      res.status(400).json({
        error: 'Escolha ao menos 1 classe antes de marcar Pronto.',
      });
      return;
    }

    await db
      .update(roomMembers)
      .set({
        selectedClassesJson: normalizedClasses,
        isReady: desiredReady,
      })
      .where(eq(roomMembers.id, member.id));

    const nextVersion = room.version + 1;
    const [[updatedRoom], updatedMembers] = await Promise.all([
      db
        .update(rooms)
        .set({ version: nextVersion, updatedAt: new Date() })
        .where(eq(rooms.id, room.id))
        .returning(),
      db
        .select()
        .from(roomMembers)
        .where(eq(roomMembers.roomId, room.id))
        .orderBy(asc(roomMembers.joinedAt)),
    ]);

    await notifyRoomUpdate(
      updatedRoom.code,
      buildRoomPusherPayload({
        room: updatedRoom,
        members: updatedMembers,
        reason: 'selection_updated',
        actorUsername: authUser.username,
      })
    );

    res.json({
      room: toRoomDTO(updatedRoom),
      members: updatedMembers.map(toMemberDTO),
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 5. POST /api/rooms/:code/start - Host starts the co-op expedition
// =========================================================================
router.post('/:code/start', async (req, res, next) => {
  try {
    const authUser = req.user!;
    const loaded = await loadRoomByCode(req.params.code);
    if (!loaded) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }

    const { room, members } = loaded;
    if (room.hostPlayerId !== authUser.id) {
      res.status(403).json({
        error: 'Apenas o Host da sala pode iniciar a expedição.',
      });
      return;
    }

    if (room.status !== 'lobby') {
      res.status(409).json({
        error: 'A expedição desta sala já foi iniciada.',
      });
      return;
    }

    if (members.length === 0) {
      res.status(400).json({ error: 'A sala não possui jogadores.' });
      return;
    }

    const maxAllowed = getMaxClassesPerPlayer(members.length);
    for (const m of members) {
      const picks = m.selectedClassesJson ?? [];
      if (picks.length === 0) {
        res.status(400).json({
          error: `${m.username} ainda não escolheu uma classe.`,
        });
        return;
      }
      if (picks.length > maxAllowed) {
        res.status(400).json({
          error: `${m.username} excedeu o limite de ${maxAllowed} classe(s).`,
        });
        return;
      }
      if (!m.isReady) {
        res.status(400).json({
          error: `${m.username} ainda não marcou Pronto.`,
        });
        return;
      }

      // Strict per-account ownership check: validate EACH member's picks against THAT member's own unlocked classes!
      const memberUnlocked = await getPlayerUnlockedClasses(m.playerId);
      const memberUnlockedSet = new Set<string>(memberUnlocked);
      for (const rawCls of picks) {
        const normalizedCls = normalizeClassName(rawCls);
        const clsId = getClassIdFromName(normalizedCls);
        if (!memberUnlockedSet.has(clsId)) {
          res.status(403).json({
            code: 'MEMBER_CLASS_LOCKED',
            lockedClassId: clsId,
            error: `O jogador @${m.username} não possui a classe ${normalizedCls} desbloqueada na própria conta.`,
          });
          return;
        }
      }
    }

    const heroSelections: Array<{
      ownerPlayerId: string;
      ownerUsername: string;
      className: HeroClassName;
    }> = [];

    for (const m of members) {
      for (const cls of m.selectedClassesJson ?? []) {
        heroSelections.push({
          ownerPlayerId: m.playerId,
          ownerUsername: m.username,
          className: normalizeClassName(cls),
        });
      }
    }

    const coopStats = buildCoopPartyStats(heroSelections);
    const leaderHero = coopStats.party![0];
    const leaderTpl = CLASS_TEMPLATES[leaderHero.className];
    const area1 = getAreaConfig(1, 'floresta');
    const initialMap = generateAreaMap(1, 'floresta');

    const [createdRun] = await db
      .insert(runs)
      .values({
        playerId: room.hostPlayerId,
        className: coopStats.party!.map((h) => h.className).join(', '),
        currentAct: 1,
        currentBiome: 'floresta',
        campaignRoute: null,
        victoryBossId: null,
        biome: area1.name,
        currentStage: 1,
        maxStages: MAP_TOTAL_ROWS,
        status: 'active',
        level: 1,
        xp: 0,
        xpToNext: leaderTpl.xpToNext,
        hp: leaderHero.hp,
        maxHp: leaderHero.maxHp,
        mana: leaderHero.mana,
        maxMana: leaderHero.maxMana,
        gold: members.reduce((sum, m) => sum + m.gold, 0),
        turnsTaken: 0,
        statsJson: coopStats,
        inventoryJson: cloneConsumables(),
        storyFlagsJson: {
          coop_room_code: room.code,
          party_size: coopStats.party!.length,
        },
        visitedEventsJson: [],
        mapStateJson: initialMap,
        nextCombatModifiersJson: {},
        relicsJson: [],
      })
      .returning();

    const initialSyncState: RoomSyncState = {
      screenPhase: 'map',
      combatState: null,
      activeEvent: null,
      lastActionEvent: null,
      activeNodeId: initialMap.currentNodeId,
      activeNodeType: 'start',
      campfireUsedByPlayerIds: [],
    };

    const nextVersion = room.version + 1;
    const [updatedRoom] = await db
      .update(rooms)
      .set({
        status: 'in_progress',
        runId: createdRun.id,
        version: nextVersion,
        voteStateJson: null,
        readyChecksJson: {},
        syncStateJson: initialSyncState,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, room.id))
      .returning();

    await notifyRoomUpdate(
      updatedRoom.code,
      buildRoomPusherPayload({
        room: updatedRoom,
        members,
        reason: 'match_started',
        actorUsername: authUser.username,
        forceFullSync: true,
      })
    );

    res.json({
      room: toRoomDTO(updatedRoom),
      members: members.map(toMemberDTO),
      run: toRunDTO(createdRun),
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 6. GET /api/rooms/:code/sync?sinceVersion=X - Efficient versioned sync
// =========================================================================
router.get('/:code/sync', async (req, res, next) => {
  try {
    const authUser = req.user!;
    const loaded = await loadRoomByCode(req.params.code);
    if (!loaded) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }

    const { room, members, run } = loaded;
    const isMember = members.some((m) => m.playerId === authUser.id);
    if (!isMember) {
      res.status(403).json({
        error: 'Você não tem permissão para sincronizar esta sala.',
      });
      return;
    }

    const sinceRaw = req.query.sinceVersion;
    const sinceVersion =
      typeof sinceRaw === 'string' && sinceRaw.trim().length > 0
        ? Number(sinceRaw)
        : 0;

    if (Number.isFinite(sinceVersion) && sinceVersion > 0 && room.version <= sinceVersion) {
      res.json({
        unchanged: true,
        version: room.version,
      });
      return;
    }

    res.json({
      unchanged: false,
      version: room.version,
      room: toRoomDTO(room),
      members: members.map(toMemberDTO),
      run: run ? toRunDTO(run) : null,
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 7. POST /api/rooms/:code/combat-action - Optimistic lock + strict ownership
// =========================================================================
router.post('/:code/combat-action', async (req, res, next) => {
  try {
    const parsed = combatActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Payload inválido para ação de combate.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const authUser = req.user!;
    const loaded = await loadRoomByCode(req.params.code);
    if (!loaded) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }

    const { room, members, run } = loaded;
    if (room.status !== 'in_progress' || !run) {
      res.status(409).json({ error: 'A partida desta sala não está ativa.' });
      return;
    }

    if (!members.some((m) => m.playerId === authUser.id)) {
      res.status(403).json({ error: 'Você não faz parte desta sala.' });
      return;
    }

    const {
      expectedVersion,
      nextCombatState,
      lastActionEvent,
      consumedItemId,
      goldDeltaByPlayer,
      lootDropsByPlayer,
      screenPhase,
      runPatch,
    } = parsed.data;

    // 1. Optimistic concurrency check
    if (room.version !== expectedVersion) {
      res.status(409).json({
        code: 'VERSION_CONFLICT',
        currentVersion: room.version,
        error: 'Estado da sala desatualizado. Sincronize antes de agir.',
      });
      return;
    }

    // 2. Strict ownership validation (Hero owner vs Host for Enemy turn)
    const prevCombat = room.syncStateJson?.combatState as
      | {
          activeCombatantId?: string;
          allies?: Array<{ id?: string; slot?: number; ownerPlayerId?: string }>;
          enemies?: Array<{ id?: string }>;
        }
      | null
      | undefined;

    const actorId =
      lastActionEvent?.actorId ?? prevCombat?.activeCombatantId ?? '';

    const prevAllies = Array.isArray(prevCombat?.allies) ? prevCombat!.allies : [];
    const prevEnemies = Array.isArray(prevCombat?.enemies) ? prevCombat!.enemies : [];
    const runParty = run.statsJson.party ?? [];

    const matchedAlly = prevAllies.find((a) => a.id === actorId);
    const matchedEnemy =
      prevEnemies.find((e) => e.id === actorId) || actorId.startsWith('enemy-');

    if (matchedAlly) {
      const ownerId =
        matchedAlly.ownerPlayerId ??
        (typeof matchedAlly.slot === 'number'
          ? runParty[matchedAlly.slot]?.ownerPlayerId
          : undefined);
      if (ownerId && ownerId !== authUser.id) {
        res.status(403).json({
          code: 'NOT_HERO_OWNER',
          error: 'Você só pode executar ações pelos seus próprios heróis.',
        });
        return;
      }
    } else if (matchedEnemy) {
      if (room.hostPlayerId !== authUser.id) {
        res.status(403).json({
          code: 'HOST_ONLY_ENEMY_TURN',
          error: 'Apenas o Host da sala pode resolver o turno dos inimigos.',
        });
        return;
      }
    } else if (actorId && actorId.startsWith('ally-')) {
      // Fallback matching by slot index from ally ID or party list when combat initializes
      const slotMatch = /^ally-(\d+)$/.exec(actorId);
      const slotIdx = slotMatch ? Number(slotMatch[1]) : 0;
      const partyHero = runParty[slotIdx];
      if (partyHero?.ownerPlayerId && partyHero.ownerPlayerId !== authUser.id) {
        res.status(403).json({
          code: 'NOT_HERO_OWNER',
          error: 'Você só pode executar ações pelos seus próprios heróis.',
        });
        return;
      }
    } else if (prevCombat && room.hostPlayerId !== authUser.id) {
      // Combat state already exists and actor is non-hero (e.g. initialization / round transition) -> Host only
      res.status(403).json({
        code: 'HOST_ONLY_COMBAT_SYNC',
        error: 'Apenas o Host pode sincronizar transições globais do combate.',
      });
      return;
    }

    // 3. Atomic optimistic version increment on rooms
    const nextVersion = room.version + 1;
    const prevSync = room.syncStateJson ?? { screenPhase: 'battle' as const };
    const combatVictory =
      (nextCombatState as { battleOutcome?: string } | null)?.battleOutcome ===
      'VICTORY';
    const pendingUnlockClassId =
      combatVictory && prevSync.unlockClassId ? prevSync.unlockClassId : null;

    const resolvedScreenPhase = screenPhase ?? prevSync.screenPhase ?? 'battle';
    const currentRunBiomeId = resolveBiomeId(
      run.currentBiome || run.mapStateJson?.biomeId || run.biome,
      run.currentAct ?? 1
    );
    const isAct3CampaignVictory =
      resolvedScreenPhase === 'campaign_victory' ||
      (resolvedScreenPhase === 'area_cleared' &&
        isCampaignFinalBiome(currentRunBiomeId));

    const finalScreenPhase: RoomSyncState['screenPhase'] = isAct3CampaignVictory
      ? 'campaign_victory'
      : resolvedScreenPhase;

    const nextTransitionMode: AreaTransitionMode | null =
      finalScreenPhase === 'area_cleared'
        ? currentRunBiomeId === 'floresta'
          ? 'act2_branch_vote'
          : 'act3_advance'
        : null;

    const nextSync: RoomSyncState = {
      ...prevSync,
      screenPhase: finalScreenPhase,
      transitionMode: nextTransitionMode,
      combatState: nextCombatState,
      lastActionEvent: lastActionEvent ?? null,
      ...(combatVictory
        ? {
            unlockClassId: null,
            activeUnlockEventId: null,
            pendingSpecialCombat: null,
          }
        : {}),
    };

    const nextRoomStatus =
      isAct3CampaignVictory ||
      runPatch?.status === 'victory' ||
      runPatch?.status === 'defeat'
        ? 'finished'
        : room.status;

    const [updatedRoom] = await db
      .update(rooms)
      .set({
        version: nextVersion,
        status: nextRoomStatus,
        syncStateJson: nextSync,
        voteStateJson:
          nextTransitionMode === 'act2_branch_vote' ? null : room.voteStateJson,
        readyChecksJson:
          nextSync.screenPhase === 'levelup'
            ? { phase: 'levelup', readyPlayerIds: [] }
            : nextSync.screenPhase === 'area_cleared' &&
              nextTransitionMode === 'act3_advance'
            ? { phase: 'area_cleared', readyPlayerIds: [] }
            : nextSync.screenPhase === 'area_cleared' ||
              nextSync.screenPhase === 'campaign_victory'
            ? {}
            : room.readyChecksJson,
        updatedAt: new Date(),
      })
      .where(and(eq(rooms.id, room.id), eq(rooms.version, expectedVersion)))
      .returning();

    if (!updatedRoom) {
      res.status(409).json({
        code: 'VERSION_CONFLICT',
        error: 'Conflito concorrente ao salvar ação de combate. Tente sincronizar.',
      });
      return;
    }

    // 4. Deduct consumed item from acting player's individual inventory if used
    if (consumedItemId) {
      const actingMember = members.find((m) => m.playerId === authUser.id);
      if (actingMember) {
        const nextInv = (actingMember.inventoryJson ?? [])
          .map((it) =>
            it.id === consumedItemId && it.type === 'consumable'
              ? { ...it, quantity: it.quantity - 1 }
              : it
          )
          .filter((it) => it.quantity > 0 || it.type !== 'consumable');
        await db
          .update(roomMembers)
          .set({ inventoryJson: nextInv })
          .where(eq(roomMembers.id, actingMember.id));
      }
    }

    // 5. Credit individual goldDeltaByPlayer & Killing-Blow lootDropsByPlayer (materials, exclusives, discovered recipes)
    if (goldDeltaByPlayer || lootDropsByPlayer) {
      for (const m of members) {
        const goldDelta = goldDeltaByPlayer?.[m.playerId] ?? 0;
        const loot = lootDropsByPlayer?.[m.playerId];
        if (!goldDelta && !loot) continue;

        const nextMaterials: MaterialStack[] = loot?.materials?.length
          ? mergeMaterialStacks(m.materialsJson ?? [], loot.materials)
          : m.materialsJson ?? [];
        const nextBag: EquipmentInstance[] = [...(m.equipmentBagJson ?? [])];
        if (loot?.exclusiveItemIds?.length) {
          for (const itemId of loot.exclusiveItemIds) {
            if (getEquipmentDef(itemId)) {
              nextBag.push({ instanceId: crypto.randomUUID(), itemId });
            }
          }
        }
        if (loot?.recipeIds?.length) {
          for (const rId of loot.recipeIds) {
            await unlockRecipeForPlayer(m.playerId, rId);
          }
        }

        await db
          .update(roomMembers)
          .set({
            gold: Math.max(0, m.gold + goldDelta),
            materialsJson: nextMaterials,
            equipmentBagJson: nextBag,
          })
          .where(eq(roomMembers.id, m.id));
      }
    }

    const updatedMembers = await db
      .select()
      .from(roomMembers)
      .where(eq(roomMembers.roomId, room.id))
      .orderBy(asc(roomMembers.joinedAt));

    // 5. Persist run snapshot if patched
    let updatedRun = run;
    if (runPatch || goldDeltaByPlayer) {
      const nextParty = (runPatch?.party as PartyMemberState[] | undefined) ?? run.statsJson.party ?? [];
      const leader = nextParty[0];
      const nextMap = runPatch?.markCurrentNodeCompleted
        ? markMapNodeCompleted(run.mapStateJson)
        : run.mapStateJson;

      const totalRoomGold = updatedMembers.reduce((sum, m) => sum + m.gold, 0);

      const act3Route = isAct3CampaignVictory
        ? getCampaignRouteForBiome(currentRunBiomeId)
        : null;
      const act3BossId = isAct3CampaignVictory
        ? BIOMES[currentRunBiomeId].bossId
        : null;

      const [savedRun] = await db
        .update(runs)
        .set({
          status: isAct3CampaignVictory
            ? 'victory'
            : runPatch?.status ?? run.status,
          currentBiome: runPatch?.currentBiome ?? run.currentBiome,
          campaignRoute:
            act3Route ?? runPatch?.campaignRoute ?? run.campaignRoute,
          victoryBossId:
            act3BossId ?? runPatch?.victoryBossId ?? run.victoryBossId,
          turnsTaken: runPatch?.turnsTaken ?? run.turnsTaken,
          gold: totalRoomGold,
          level: leader?.level ?? run.level,
          xp: leader?.xp ?? run.xp,
          xpToNext: leader?.xpToNext ?? run.xpToNext,
          hp: leader?.hp ?? run.hp,
          maxHp: leader?.maxHp ?? run.maxHp,
          mana: leader?.mana ?? run.mana,
          maxMana: leader?.maxMana ?? run.maxMana,
          statsJson: {
            ...run.statsJson,
            turns: runPatch?.turnsTaken ?? run.statsJson.turns,
            monstersDefeated:
              runPatch?.monstersDefeated ?? run.statsJson.monstersDefeated,
            party: nextParty,
          },
          storyFlagsJson: runPatch?.storyFlagsJson ?? run.storyFlagsJson,
          nextCombatModifiersJson:
            (runPatch?.nextCombatModifiersJson as RunRow['nextCombatModifiersJson']) ??
            run.nextCombatModifiersJson,
          mapStateJson: nextMap,
          updatedAt: new Date(),
        })
        .where(eq(runs.id, run.id))
        .returning();

      if (savedRun) updatedRun = savedRun;
    }

    // 6. Grant Special Combat Victory Relic to every member if pendingSpecialCombat had grantRelicOnVictory
    let finalMembers = updatedMembers;
    if (combatVictory && prevSync.pendingSpecialCombat?.grantRelicOnVictory) {
      for (const m of updatedMembers) {
        const nextRelics: RelicDTO[] = [...(m.relicsJson ?? [])];
        const picked = pickRandomRelic(nextRelics.map((r) => r.id), false);
        if (picked) {
          nextRelics.push(picked);
          await db
            .update(roomMembers)
            .set({ relicsJson: nextRelics })
            .where(eq(roomMembers.id, m.id));
        }
      }
      finalMembers = await db
        .select()
        .from(roomMembers)
        .where(eq(roomMembers.roomId, room.id))
        .orderBy(asc(roomMembers.joinedAt));
    }

    // 7. Permanent Class Unlock for ALL room members who didn't have this class yet!
    if (pendingUnlockClassId) {
      const unlockedForUsernames: string[] = [];
      for (const m of members) {
        const currentOwned = await getPlayerUnlockedClasses(m.playerId);
        if (!currentOwned.includes(pendingUnlockClassId)) {
          await db
            .insert(playerUnlockedClasses)
            .values({
              playerId: m.playerId,
              classId: pendingUnlockClassId,
            })
            .onConflictDoNothing();
          unlockedForUsernames.push(m.username);
        }
      }
      if (unlockedForUsernames.length > 0) {
        await notifyClassUnlocked(updatedRoom.code, {
          classId: pendingUnlockClassId,
          className: getClassNameFromId(pendingUnlockClassId),
          unlockedForUsernames,
        });
      }
    }

    await notifyRoomUpdate(
      updatedRoom.code,
      buildRoomPusherPayload({
        room: updatedRoom,
        members: finalMembers,
        party: updatedRun.statsJson.party,
        reason: 'combat_action',
        actorUsername: authUser.username,
      })
    );

    res.json({
      room: toRoomDTO(updatedRoom),
      members: finalMembers.map(toMemberDTO),
      run: toRunDTO(updatedRun),
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 8. POST /api/rooms/:code/hero-progression - Owner-only stat & Lv5+ skill
//    Atomic CAS retry merge: updates BOTH runs.stats_json.party AND
//    rooms.sync_state_json.combatState.allies without EVER touching readyChecksJson
//    and without rejecting concurrent players with 409!
// =========================================================================
router.post('/:code/hero-progression', async (req, res, next) => {
  try {
    const parsed = heroProgressionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Dados inválidos para evolução de herói.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const authUser = req.user!;
    const MAX_ATTEMPTS = 5;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const loaded = await loadRoomByCode(req.params.code);
      if (!loaded) {
        res.status(404).json({ error: 'Sala não encontrada.' });
        return;
      }

      const { room, members, run } = loaded;
      if (!run || !members.some((m) => m.playerId === authUser.id)) {
        res.status(403).json({ error: 'Você não tem acesso a esta sala/partida.' });
        return;
      }

      const party = [...(run.statsJson.party ?? [])];
      let targetIdx = -1;
      if (typeof parsed.data.heroSlot === 'number') {
        targetIdx = party.findIndex((h) => h.slot === parsed.data.heroSlot);
        if (targetIdx === -1 && parsed.data.heroSlot < party.length) {
          targetIdx = parsed.data.heroSlot;
        }
      } else if (parsed.data.heroId) {
        const m = /^ally-(\d+)$/.exec(parsed.data.heroId);
        if (m) {
          targetIdx = Number(m[1]);
        } else if (parsed.data.heroId === 'ally-main') {
          targetIdx = 0;
        }
      }

      if (targetIdx < 0 || targetIdx >= party.length) {
        res.status(404).json({ error: 'Herói não encontrado na party.' });
        return;
      }

      const hero = party[targetIdx];
      if (hero.ownerPlayerId && hero.ownerPlayerId !== authUser.id) {
        res.status(403).json({
          code: 'NOT_HERO_OWNER',
          error:
            'Você não pode alterar os atributos ou habilidades de heróis de outro jogador.',
        });
        return;
      }
      if (!hero.ownerPlayerId && room.hostPlayerId !== authUser.id) {
        res.status(403).json({
          code: 'NOT_HERO_OWNER',
          error:
            'Você não pode alterar os atributos ou habilidades de heróis de outro jogador.',
        });
        return;
      }

      const prevAlloc: AllocatedStats = {
        vit: hero.allocatedStats?.vit ?? 0,
        str: hero.allocatedStats?.str ?? 0,
        int: hero.allocatedStats?.int ?? 0,
        fort: hero.allocatedStats?.fort ?? 0,
        agi: hero.allocatedStats?.agi ?? 0,
      };

      const deltas: AllocatedStats = {
        vit: parsed.data.statDeltas?.vit ?? 0,
        str: parsed.data.statDeltas?.str ?? 0,
        int: parsed.data.statDeltas?.int ?? 0,
        fort: parsed.data.statDeltas?.fort ?? 0,
        agi: parsed.data.statDeltas?.agi ?? 0,
      };
      if (parsed.data.statKey) {
        deltas[parsed.data.statKey as AllocatableStatKey] += 1;
      }

      const totalSpent =
        deltas.vit + deltas.str + deltas.int + deltas.fort + deltas.agi;

      if (totalSpent > hero.unspentStatPoints) {
        res.status(400).json({
          error: `Pontos insuficientes (disponíveis: ${hero.unspentStatPoints}, solicitados: ${totalSpent}).`,
        });
        return;
      }

      const nextAlloc: AllocatedStats = {
        vit: prevAlloc.vit + deltas.vit,
        str: prevAlloc.str + deltas.str,
        int: prevAlloc.int + deltas.int,
        fort: prevAlloc.fort + deltas.fort,
        agi: prevAlloc.agi + deltas.agi,
      };

      const className = normalizeClassName(hero.className);
      const learnedClassSkillIds = resolveLearnedClassSkillIds(
        className,
        hero.evolutionId,
        hero.learnedClassSkillIds
      );
      let pendingClassSkillPicks = Math.max(0, hero.pendingClassSkillPicks ?? 0);
      const unlockedSkillIds = [...(hero.unlockedSkillIds ?? [])];
      const upgradedSkillIds = [...(hero.upgradedSkillIds ?? [])];
      const pendingSkillMilestones = [...(hero.pendingSkillMilestones ?? [])];

      if (parsed.data.classSkillId) {
        if (pendingClassSkillPicks <= 0) {
          res.status(400).json({
            error:
              'Este herói não possui aprendizado de habilidade de classe pendente.',
          });
          return;
        }

        const fullKit = getFullCoreSkillKit(className, hero.evolutionId);
        const targetCoreSkill = fullKit.find(
          (s) => s.id === parsed.data.classSkillId
        );
        if (!targetCoreSkill) {
          res.status(400).json({
            error: `A habilidade '${parsed.data.classSkillId}' não pertence ao kit atual de ${
              hero.evolutionName ?? className
            }.`,
          });
          return;
        }
        if (learnedClassSkillIds.includes(targetCoreSkill.id)) {
          res.status(400).json({
            error: `O herói ${hero.name} já aprendeu a habilidade ${targetCoreSkill.name}.`,
          });
          return;
        }

        learnedClassSkillIds.push(targetCoreSkill.id);
        pendingClassSkillPicks -= 1;
      }

      if (parsed.data.milestoneSkillId) {
        if (pendingSkillMilestones.length === 0) {
          res.status(400).json({
            error:
              'Este herói não possui escolha de habilidade de marco pendente.',
          });
          return;
        }

        const skillDef = findUnlockableSkillById(parsed.data.milestoneSkillId);
        const classSkills = getUnlockableSkillsForClass(className);
        if (!skillDef || !classSkills.some((s) => s.id === skillDef.id)) {
          res.status(400).json({
            error: `A habilidade '${parsed.data.milestoneSkillId}' não pertence à classe ${className}.`,
          });
          return;
        }

        if (unlockedSkillIds.includes(skillDef.id)) {
          upgradedSkillIds.push(skillDef.id);
        } else {
          unlockedSkillIds.push(skillDef.id);
        }
        pendingSkillMilestones.shift();
      }

      const prevComputed = recalculateServerHeroStats(
        className,
        hero.level,
        prevAlloc,
        {
          maxHp: hero.bonusMaxHp,
          maxMana: hero.bonusMaxMana,
          atk: hero.bonusAtk,
          mag: hero.bonusMag,
          def: hero.bonusDef,
          res: hero.bonusRes,
          spd: hero.bonusSpd,
          crit: hero.bonusCrit,
        },
        hero.evolutionId,
        hero.equipment
      );
      const nextComputed = recalculateServerHeroStats(
        className,
        hero.level,
        nextAlloc,
        {
          maxHp: hero.bonusMaxHp,
          maxMana: hero.bonusMaxMana,
          atk: hero.bonusAtk,
          mag: hero.bonusMag,
          def: hero.bonusDef,
          res: hero.bonusRes,
          spd: hero.bonusSpd,
          crit: hero.bonusCrit,
        },
        hero.evolutionId,
        hero.equipment
      );

      const hpGain = Math.max(0, nextComputed.maxHp - prevComputed.maxHp);
      const manaGain = Math.max(0, nextComputed.maxMana - prevComputed.maxMana);
      const nextMasteryIds = Array.from(
        new Set([...(hero.masterySkillIds ?? []), ...unlockedSkillIds])
      );

      const updatedHero: PartyMemberState = {
        ...hero,
        unspentStatPoints: hero.unspentStatPoints - totalSpent,
        allocatedStats: nextAlloc,
        learnedClassSkillIds,
        pendingClassSkillPicks,
        unlockedSkillIds,
        masterySkillIds: nextMasteryIds,
        upgradedSkillIds,
        pendingSkillMilestones,
        maxHp: nextComputed.maxHp,
        hp:
          hero.hp > 0
            ? Math.min(nextComputed.maxHp, hero.hp + hpGain)
            : hero.hp,
        maxMana: nextComputed.maxMana,
        mana: Math.min(nextComputed.maxMana, hero.mana + manaGain),
        atk: nextComputed.atk,
        mag: nextComputed.mag,
        def: nextComputed.def,
        res: nextComputed.res,
        spd: nextComputed.spd,
        crit: nextComputed.crit,
      };

      party[targetIdx] = updatedHero;
      const leader = party[0];

      // Mirror hero progression into rooms.sync_state_json.combatState.allies (if present)
      // while NEVER modifying or resetting rooms.ready_checks_json!
      let nextSyncState = room.syncStateJson;
      if (
        nextSyncState?.combatState &&
        Array.isArray(
          (nextSyncState.combatState as { allies?: unknown[] }).allies
        )
      ) {
        const cs = nextSyncState.combatState as Record<string, unknown> & {
          allies: Array<Record<string, unknown>>;
        };
        const patchedAllies = cs.allies.map((a, idx) => {
          const matchesSlot =
            typeof a.slot === 'number'
              ? a.slot === updatedHero.slot
              : idx === targetIdx;
          if (!matchesSlot) return a;
          return {
            ...a,
            unspentStatPoints: updatedHero.unspentStatPoints,
            allocatedStats: updatedHero.allocatedStats,
            learnedClassSkillIds: updatedHero.learnedClassSkillIds,
            pendingClassSkillPicks: updatedHero.pendingClassSkillPicks,
            unlockedSkillIds: updatedHero.unlockedSkillIds,
            masterySkillIds: updatedHero.masterySkillIds,
            upgradedSkillIds: updatedHero.upgradedSkillIds,
            pendingSkillMilestones: updatedHero.pendingSkillMilestones,
            hp: updatedHero.hp,
            maxHp: updatedHero.maxHp,
            mana: updatedHero.mana,
            maxMana: updatedHero.maxMana,
            atk: updatedHero.atk,
            mag: updatedHero.mag,
            def: updatedHero.def,
            res: updatedHero.res,
            spd: updatedHero.spd,
            crit: updatedHero.crit,
          };
        });
        nextSyncState = {
          ...nextSyncState,
          combatState: {
            ...cs,
            allies: patchedAllies,
          },
        };
      }

      const nextVersion = room.version + 1;
      // Atomic CAS on rooms.version (retries cleanly on concurrent edit from another player)
      const [updatedRoom] = await db
        .update(rooms)
        .set({
          version: nextVersion,
          ...(nextSyncState !== room.syncStateJson
            ? { syncStateJson: nextSyncState }
            : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(rooms.id, room.id), eq(rooms.version, room.version)))
        .returning();

      if (!updatedRoom) {
        // Another player saved simultaneously -> retry cleanly against fresh DB state!
        continue;
      }

      const [updatedRun] = await db
        .update(runs)
        .set({
          level: leader.level,
          hp: leader.hp,
          maxHp: leader.maxHp,
          mana: leader.mana,
          maxMana: leader.maxMana,
          statsJson: {
            ...run.statsJson,
            atk: leader.atk,
            mag: leader.mag,
            def: leader.def,
            res: leader.res,
            spd: leader.spd,
            crit: leader.crit,
            party,
          },
          updatedAt: new Date(),
        })
        .where(eq(runs.id, run.id))
        .returning();

      await notifyRoomUpdate(
        updatedRoom.code,
        buildRoomPusherPayload({
          room: updatedRoom,
          members,
          party: updatedRun.statsJson.party,
          reason: 'hero_progression',
          actorUsername: authUser.username,
        })
      );

      res.json({
        room: toRoomDTO(updatedRoom),
        members: members.map(toMemberDTO),
        run: toRunDTO(updatedRun),
      });
      return;
    }

    res.status(503).json({
      error: 'A sala está ocupada com outra atualização. Tente salvar novamente.',
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 9. POST /api/rooms/:code/vote - Consensus voting + server tiebreaker
// =========================================================================
router.post('/:code/vote', async (req, res, next) => {
  try {
    const parsed = voteSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Dados de votação inválidos.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const authUser = req.user!;
    const loaded = await loadRoomByCode(req.params.code);
    if (!loaded) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }

    const { room, members, run } = loaded;
    if (room.status !== 'in_progress' || !run) {
      res.status(409).json({ error: 'A partida desta sala não está ativa.' });
      return;
    }
    if (!members.some((m) => m.playerId === authUser.id)) {
      res.status(403).json({ error: 'Você não faz parte desta sala.' });
      return;
    }

    const { topic, contextId, optionId } = parsed.data;

    if (
      topic === 'act_branch' &&
      optionId !== 'cavernas' &&
      optionId !== 'deserto'
    ) {
      res.status(400).json({
        error: 'Opção de bioma inválida para o Ato 2. Escolha "cavernas" ou "deserto".',
      });
      return;
    }

    let voteState: RoomVoteState =
      room.voteStateJson &&
      room.voteStateJson.topic === topic &&
      room.voteStateJson.contextId === contextId
        ? {
            ...room.voteStateJson,
            votes: { ...room.voteStateJson.votes },
          }
        : {
            topic,
            contextId,
            votes: {},
          };
    let clearedVoteForNextStep = false;

    if (voteState.resolvedOptionId) {
      res.status(409).json({
        code: 'VOTE_ALREADY_RESOLVED',
        room: toRoomDTO(room),
        members: members.map(toMemberDTO),
        run: toRunDTO(run),
        error: 'Esta votação já foi concluída.',
      });
      return;
    }

    // Validate branching event choice conditions before accepting vote
    if (topic === 'event_choice' && room.syncStateJson?.activeEventState) {
      const evState = room.syncStateJson.activeEventState;
      const branchingEv = findBranchingEventById(evState.eventId);
      if (branchingEv && !evState.isFinished) {
        const expectedCtx = `${evState.eventId}::${evState.currentNodeId}`;
        if (contextId !== expectedCtx) {
          res.status(409).json({
            code: 'STALE_EVENT_NODE',
            room: toRoomDTO(room),
            members: members.map(toMemberDTO),
            run: toRunDTO(run),
            error: 'Esta etapa do diálogo já avançou.',
          });
          return;
        }
        const node = branchingEv.nodes[evState.currentNodeId];
        const choice = node?.choices.find((c) => c.id === optionId);
        if (!choice) {
          res.status(400).json({ error: 'Escolha de diálogo inválida.' });
          return;
        }
        const votingMember = members.find((m) => m.playerId === authUser.id);
        const avgGold = Math.round(
          members.reduce((sum, m) => sum + m.gold, 0) / Math.max(1, members.length)
        );
        const condCheck = evaluateEventCondition(choice.condition, {
          party: run.statsJson.party ?? [],
          gold: Math.max(votingMember?.gold ?? 0, avgGold),
          storyFlags: run.storyFlagsJson ?? {},
        });
        if (!condCheck.allowed) {
          res.status(400).json({
            error: condCheck.reason ?? 'Condição não atendida para esta opção.',
          });
          return;
        }
      }
    }

    // Register or update the player's vote
    voteState.votes[authUser.id] = optionId;

    const allVoted = members.every((m) => Boolean(voteState.votes[m.playerId]));
    let nextSync: RoomSyncState = room.syncStateJson ?? { screenPhase: 'map' };
    let nextReady: RoomReadyChecksState = room.readyChecksJson ?? {};
    let nextRoomStatus: 'lobby' | 'in_progress' | 'finished' | undefined;
    let updatedRun = run;

    if (allVoted) {
      // Tally votes on server
      const tally = new Map<string, number>();
      for (const m of members) {
        const choice = voteState.votes[m.playerId];
        tally.set(choice, (tally.get(choice) ?? 0) + 1);
      }

      let maxVotes = 0;
      for (const count of tally.values()) {
        if (count > maxVotes) maxVotes = count;
      }

      const tiedOptions = Array.from(tally.entries())
        .filter(([, count]) => count === maxVotes)
        .map(([opt]) => opt);

      const wasTie = tiedOptions.length > 1;
      const resolvedOptionId = wasTie
        ? tiedOptions[Math.floor(Math.random() * tiedOptions.length)]
        : tiedOptions[0];

      voteState = {
        ...voteState,
        resolvedOptionId,
        wasTie,
        tiedOptions: wasTie ? tiedOptions : undefined,
      };

      // Resolve server-side phase transition based on vote topic!
      if (topic === 'map_node' && run.mapStateJson) {
        const normalizedMap = normalizeMapState(run.mapStateJson);
        const currentNode = normalizedMap.nodes.find(
          (n) => n.id === normalizedMap.currentNodeId
        );
        const targetNode = normalizedMap.nodes.find(
          (n) => n.id === resolvedOptionId
        );

        if (
          targetNode &&
          (!currentNode || currentNode.connections.includes(targetNode.id))
        ) {
          const updatedMap: MapState = {
            ...normalizedMap,
            currentNodeId: targetNode.id,
            visitedNodeIds: Array.from(
              new Set([...normalizedMap.visitedNodeIds, targetNode.id])
            ),
          };

          const [savedRun] = await db
            .update(runs)
            .set({
              currentStage: targetNode.row + 1,
              mapStateJson: updatedMap,
              updatedAt: new Date(),
            })
            .where(eq(runs.id, run.id))
            .returning();
          if (savedRun) updatedRun = savedRun;

          if (
            targetNode.type === 'combat' ||
            targetNode.type === 'elite' ||
            targetNode.type === 'boss'
          ) {
            nextSync = {
              ...nextSync,
              screenPhase: 'battle',
              combatState: null,
              activeEvent: null,
              lastActionEvent: null,
              activeNodeId: targetNode.id,
              activeNodeType: targetNode.type,
              campfireUsedByPlayerIds: [],
            };
            nextReady = {};
          } else if (targetNode.type === 'event') {
            const lockedInRoom = await getLockedClassesAcrossMembers(members);
            const eventsSinceLastEvo = Number(
              updatedRun.storyFlagsJson?.events_since_last_evolution ?? 0
            );
            const directed = pickNextEvent({
              act: updatedRun.currentAct ?? 1,
              row: targetNode.row,
              party: updatedRun.statsJson.party ?? [],
              lockedClassesInRoom: lockedInRoom,
              visitedEventIds: updatedRun.visitedEventsJson ?? [],
              eventsSinceLastEvolution: eventsSinceLastEvo,
              storyFlags: updatedRun.storyFlagsJson ?? {},
            });

            if (directed.kind === 'evolution') {
              const nextVisited = Array.from(
                new Set([
                  ...(updatedRun.visitedEventsJson ?? []),
                  directed.event.id,
                ])
              );
              const nextFlags = {
                ...(updatedRun.storyFlagsJson ?? {}),
                events_since_last_evolution: 0,
              };
              const [evoSaved] = await db
                .update(runs)
                .set({
                  visitedEventsJson: nextVisited,
                  storyFlagsJson: nextFlags,
                  updatedAt: new Date(),
                })
                .where(eq(runs.id, run.id))
                .returning();
              if (evoSaved) updatedRun = evoSaved;

              const evoState: RoomEvolutionEventState = {
                eventId: directed.event.id,
                baseClassId: directed.event.baseClassId,
                evolvedHeroSlots: [],
                supportedPlayerIds: [],
              };
              nextSync = {
                ...nextSync,
                screenPhase: 'evolution_event',
                combatState: null,
                activeEvent: {
                  eventId: directed.event.id,
                  eventKind: 'evolution',
                },
                evolutionEventState: evoState,
                activeUnlockEventId: null,
                unlockClassId: null,
                activeNodeId: targetNode.id,
                activeNodeType: 'event',
              };
              nextReady = { phase: 'evolution_event', readyPlayerIds: [] };
            } else if (directed.kind === 'unlock') {
              const nextFlags = {
                ...(updatedRun.storyFlagsJson ?? {}),
                events_since_last_evolution: eventsSinceLastEvo + 1,
              };
              const [flagSaved] = await db
                .update(runs)
                .set({ storyFlagsJson: nextFlags, updatedAt: new Date() })
                .where(eq(runs.id, run.id))
                .returning();
              if (flagSaved) updatedRun = flagSaved;

              nextSync = {
                ...nextSync,
                screenPhase: 'event',
                combatState: null,
                activeEvent: {
                  eventId: directed.event.id,
                  eventKind: 'unlock',
                },
                activeUnlockEventId: directed.event.id,
                unlockClassId: directed.event.unlockClassId,
                evolutionEventState: null,
                activeNodeId: targetNode.id,
                activeNodeType: 'event',
              };
              nextReady = {};
            } else if (directed.kind === 'branching') {
              const nextFlags = {
                ...(updatedRun.storyFlagsJson ?? {}),
                events_since_last_evolution: eventsSinceLastEvo + 1,
              };
              const [flagSaved] = await db
                .update(runs)
                .set({ storyFlagsJson: nextFlags, updatedAt: new Date() })
                .where(eq(runs.id, run.id))
                .returning();
              if (flagSaved) updatedRun = flagSaved;

              const initialBranchState: ActiveBranchingEventState = {
                eventId: directed.event.id,
                currentNodeId: directed.event.startNodeId,
                stepIndex: 1,
                dialogueHistory: [],
                accumulatedEffectsSummary: [],
                isFinished: false,
                pendingSpecialCombat: null,
              };

              nextSync = {
                ...nextSync,
                screenPhase: 'event',
                combatState: null,
                activeEvent: {
                  eventId: directed.event.id,
                  eventKind: 'branching',
                },
                activeEventState: initialBranchState,
                pendingSpecialCombat: null,
                activeUnlockEventId: null,
                unlockClassId: null,
                evolutionEventState: null,
                activeNodeId: targetNode.id,
                activeNodeType: 'event',
              };
              nextReady = {};
            } else {
              const nextFlags = {
                ...(updatedRun.storyFlagsJson ?? {}),
                events_since_last_evolution: eventsSinceLastEvo + 1,
              };
              const [flagSaved] = await db
                .update(runs)
                .set({ storyFlagsJson: nextFlags, updatedAt: new Date() })
                .where(eq(runs.id, run.id))
                .returning();
              if (flagSaved) updatedRun = flagSaved;

              nextSync = {
                ...nextSync,
                screenPhase: 'event',
                combatState: null,
                activeEvent: {
                  eventId: directed.event.id,
                  eventKind: 'regular',
                },
                activeEventState: null,
                pendingSpecialCombat: null,
                activeUnlockEventId: null,
                unlockClassId: null,
                evolutionEventState: null,
                activeNodeId: targetNode.id,
                activeNodeType: 'event',
              };
              nextReady = {};
            }
          } else if (targetNode.type === 'shop') {
            nextSync = {
              ...nextSync,
              screenPhase: 'shop',
              combatState: null,
              activeEvent: null,
              activeNodeId: targetNode.id,
              activeNodeType: 'shop',
            };
            nextReady = { phase: 'shop', readyPlayerIds: [] };
          } else if (targetNode.type === 'campfire') {
            nextSync = {
              ...nextSync,
              screenPhase: 'campfire',
              combatState: null,
              activeEvent: null,
              activeNodeId: targetNode.id,
              activeNodeType: 'campfire',
              campfireUsedByPlayerIds: [],
            };
            nextReady = { phase: 'campfire', readyPlayerIds: [] };
          }
        }
      } else if (topic === 'event_choice') {
        const activeEventId =
          nextSync.activeEventState?.eventId ??
          nextSync.activeEvent?.eventId ??
          contextId.split('::')[0];
        const branchingEv = findBranchingEventById(activeEventId);
        const unlockEv = branchingEv
          ? undefined
          : findClassUnlockEventById(activeEventId);
        const eventDef =
          branchingEv || unlockEv
            ? undefined
            : EVENTS_CATALOG.find((e) => e.id === activeEventId);
        const choiceDef = eventDef?.choices.find((c) => c.id === resolvedOptionId);

        if (branchingEv) {
          const prevState: ActiveBranchingEventState =
            nextSync.activeEventState ?? {
              eventId: branchingEv.id,
              currentNodeId: branchingEv.startNodeId,
              stepIndex: 1,
              dialogueHistory: [],
              accumulatedEffectsSummary: [],
              isFinished: false,
              pendingSpecialCombat: null,
            };
          const currentNode = branchingEv.nodes[prevState.currentNodeId];
          const chosen = currentNode?.choices.find(
            (c) => c.id === resolvedOptionId
          );

          if (currentNode && chosen) {
            // 1. Apply immediate effects (if any)
            let workRun = updatedRun;
            let stepTags: string[] = [];

            if (chosen.immediateEffects) {
              const freshMembers = await db
                .select()
                .from(roomMembers)
                .where(eq(roomMembers.roomId, room.id))
                .orderBy(asc(roomMembers.joinedAt));
              const imm = await applyBranchingEventEffectToRoom(
                chosen.immediateEffects,
                workRun,
                freshMembers
              );
              stepTags = [...stepTags, ...imm.summaryTags];
              const leader = imm.nextParty[0];
              const [savedImm] = await db
                .update(runs)
                .set({
                  level: leader?.level ?? workRun.level,
                  xp: leader?.xp ?? workRun.xp,
                  xpToNext: leader?.xpToNext ?? workRun.xpToNext,
                  hp: leader?.hp ?? workRun.hp,
                  maxHp: leader?.maxHp ?? workRun.maxHp,
                  mana: leader?.mana ?? workRun.mana,
                  maxMana: leader?.maxMana ?? workRun.maxMana,
                  statsJson: { ...workRun.statsJson, party: imm.nextParty },
                  storyFlagsJson: imm.nextFlags,
                  nextCombatModifiersJson: imm.nextMods,
                  updatedAt: new Date(),
                })
                .where(eq(runs.id, run.id))
                .returning();
              if (savedImm) {
                workRun = savedImm;
                updatedRun = savedImm;
              }
            }

            const nextHistory = [
              ...prevState.dialogueHistory,
              {
                nodeId: currentNode.id,
                speaker: currentNode.speaker,
                text: currentNode.text,
                chosenLabel: chosen.label,
                choiceId: chosen.id,
                effectsSummary: stepTags.length > 0 ? stepTags : undefined,
              },
            ];

            // 2. Branch to next node OR conclude the dialogue tree!
            if (chosen.nextNodeId && branchingEv.nodes[chosen.nextNodeId]) {
              const nextState: ActiveBranchingEventState = {
                ...prevState,
                currentNodeId: chosen.nextNodeId,
                stepIndex: prevState.stepIndex + 1,
                dialogueHistory: nextHistory,
                accumulatedEffectsSummary: [
                  ...prevState.accumulatedEffectsSummary,
                  ...stepTags,
                ],
                isFinished: false,
                wasLastStepTie: wasTie,
                lastResolvedChoiceId: chosen.id,
              };

              nextSync = {
                ...nextSync,
                screenPhase: 'event',
                activeEvent: {
                  eventId: branchingEv.id,
                  eventKind: 'branching',
                },
                activeEventState: nextState,
              };
              // Clear voteState so the next dialogue step starts a fresh vote!
              clearedVoteForNextStep = true;
              nextReady = {};
            } else {
              // Terminal choice: resolve deterministic finalEffects OR server-side randomOutcomes!
              let finalOutcomeText = chosen.outcomeText ?? '';
              let finalEffect: EventEffect | undefined = chosen.finalEffects;

              if (chosen.randomOutcomes && chosen.randomOutcomes.length > 0) {
                const rolled = pickWeightedRandomOutcome(chosen.randomOutcomes);
                finalOutcomeText = rolled.outcomeText;
                finalEffect = rolled.effects;
              }

              let finalTags: string[] = [];
              const freshMembers = await db
                .select()
                .from(roomMembers)
                .where(eq(roomMembers.roomId, room.id))
                .orderBy(asc(roomMembers.joinedAt));

              const applied = await applyBranchingEventEffectToRoom(
                finalEffect,
                workRun,
                freshMembers
              );
              finalTags = applied.summaryTags;

              const visitedEvents = Array.from(
                new Set([...(workRun.visitedEventsJson ?? []), branchingEv.id])
              );
              const leader = applied.nextParty[0];

              const [savedFinal] = await db
                .update(runs)
                .set({
                  level: leader?.level ?? workRun.level,
                  xp: leader?.xp ?? workRun.xp,
                  xpToNext: leader?.xpToNext ?? workRun.xpToNext,
                  hp: leader?.hp ?? workRun.hp,
                  maxHp: leader?.maxHp ?? workRun.maxHp,
                  mana: leader?.mana ?? workRun.mana,
                  maxMana: leader?.maxMana ?? workRun.maxMana,
                  statsJson: { ...workRun.statsJson, party: applied.nextParty },
                  storyFlagsJson: applied.nextFlags,
                  nextCombatModifiersJson: applied.nextMods,
                  visitedEventsJson: visitedEvents,
                  updatedAt: new Date(),
                })
                .where(eq(runs.id, run.id))
                .returning();
              if (savedFinal) updatedRun = savedFinal;

              const pathTrail = nextHistory.map((h) => h.choiceId).join(' -> ');
              await db.insert(runEventsLog).values({
                runId: run.id,
                stageNumber: run.currentStage,
                eventId: branchingEv.id,
                choiceId: pathTrail,
                outcomeText: finalOutcomeText,
              });

              const allSummary = [
                ...prevState.accumulatedEffectsSummary,
                ...stepTags,
                ...finalTags,
              ];
              const pendingCombat = finalEffect?.triggerSpecialCombat ?? null;

              const finishedState: ActiveBranchingEventState = {
                ...prevState,
                dialogueHistory: nextHistory,
                accumulatedEffectsSummary: allSummary,
                isFinished: true,
                finalOutcomeText,
                pendingSpecialCombat: pendingCombat,
                wasLastStepTie: wasTie,
                lastResolvedChoiceId: chosen.id,
              };

              nextSync = {
                ...nextSync,
                screenPhase: 'event_result',
                activeEvent: {
                  eventId: branchingEv.id,
                  eventKind: 'branching',
                  choiceId: chosen.id,
                  outcomeText: finalOutcomeText,
                  summaryTags: allSummary,
                },
                activeEventState: finishedState,
                pendingSpecialCombat: pendingCombat,
              };
              nextReady = { phase: 'event_result', readyPlayerIds: [] };
            }
          }
        } else if (unlockEv) {
          const visitedEvents = Array.from(
            new Set([...(run.visitedEventsJson ?? []), unlockEv.id])
          );

          if (resolvedOptionId === 'accept') {
            await db.insert(runEventsLog).values({
              runId: run.id,
              stageNumber: run.currentStage,
              eventId: unlockEv.id,
              choiceId: 'accept',
              outcomeText: `O grupo aceitou o desafio: ${unlockEv.combatMetadata.encounterTitle}!`,
            });
            const [savedRun] = await db
              .update(runs)
              .set({ visitedEventsJson: visitedEvents, updatedAt: new Date() })
              .where(eq(runs.id, run.id))
              .returning();
            if (savedRun) updatedRun = savedRun;

            nextSync = {
              ...nextSync,
              screenPhase: 'battle',
              combatState: null,
              activeEvent: null,
              lastActionEvent: null,
              activeUnlockEventId: unlockEv.id,
              unlockClassId: unlockEv.unlockClassId,
              activeNodeType: 'elite',
            };
            nextReady = {};
          } else {
            await db.insert(runEventsLog).values({
              runId: run.id,
              stageNumber: run.currentStage,
              eventId: unlockEv.id,
              choiceId: 'avoid',
              outcomeText: unlockEv.avoidOutcomeText,
            });
            if (unlockEv.avoidGoldLoss && unlockEv.avoidGoldLoss > 0) {
              for (const m of members) {
                await db
                  .update(roomMembers)
                  .set({ gold: Math.max(0, m.gold - unlockEv.avoidGoldLoss) })
                  .where(eq(roomMembers.id, m.id));
              }
            }
            const nextParty = (run.statsJson.party ?? []).map((h) => {
              if (!unlockEv.avoidHpLossPct || h.hp <= 0) return h;
              const loss = Math.max(1, Math.round(h.maxHp * unlockEv.avoidHpLossPct));
              return { ...h, hp: Math.max(1, h.hp - loss) };
            });
            const leader = nextParty[0];
            const [savedRun] = await db
              .update(runs)
              .set({
                hp: leader?.hp ?? run.hp,
                statsJson: { ...run.statsJson, party: nextParty },
                visitedEventsJson: visitedEvents,
                updatedAt: new Date(),
              })
              .where(eq(runs.id, run.id))
              .returning();
            if (savedRun) updatedRun = savedRun;

            const tags: string[] = [];
            if (unlockEv.avoidGoldLoss) tags.push(`-${unlockEv.avoidGoldLoss} Ouro`);
            if (unlockEv.avoidHpLossPct)
              tags.push(`-${Math.round(unlockEv.avoidHpLossPct * 100)}% HP`);
            nextSync = {
              ...nextSync,
              screenPhase: 'event_result',
              activeUnlockEventId: null,
              unlockClassId: null,
              activeEvent: {
                eventId: unlockEv.id,
                eventKind: 'unlock',
                choiceId: 'avoid',
                outcomeText: unlockEv.avoidOutcomeText,
                summaryTags: tags,
              },
            };
            nextReady = { phase: 'event_result', readyPlayerIds: [] };
          }
        } else if (eventDef && choiceDef) {
          const runDto = toRunDTO(run);
          const resolution = choiceDef.resolve(runDto);

          await db.insert(runEventsLog).values({
            runId: run.id,
            stageNumber: run.currentStage,
            eventId: eventDef.id,
            choiceId: choiceDef.id,
            outcomeText: resolution.outcomeText,
          });

          // Apply event deltas to party & individual members' gold
          const nextParty = (run.statsJson.party ?? []).map((h) => {
            const bonusMaxHp = (h.bonusMaxHp ?? 0) + (resolution.permanentBuffs?.maxHp ?? 0);
            const bonusMaxMana =
              (h.bonusMaxMana ?? 0) + (resolution.permanentBuffs?.maxMana ?? 0);
            const bonusAtk = (h.bonusAtk ?? 0) + (resolution.permanentBuffs?.attack ?? 0);
            const bonusMag = (h.bonusMag ?? 0) + (resolution.permanentBuffs?.magic ?? 0);
            const bonusDef = (h.bonusDef ?? 0) + (resolution.permanentBuffs?.defense ?? 0);
            const bonusRes = (h.bonusRes ?? 0) + (resolution.permanentBuffs?.defense ?? 0);
            const bonusSpd = (h.bonusSpd ?? 0) + (resolution.permanentBuffs?.speed ?? 0);

            const className = normalizeClassName(h.className);
            const computed = recalculateServerHeroStats(
              className,
              h.level,
              h.allocatedStats ?? { vit: 0, str: 0, int: 0, fort: 0, agi: 0 },
              {
                maxHp: bonusMaxHp,
                maxMana: bonusMaxMana,
                atk: bonusAtk,
                mag: bonusMag,
                def: bonusDef,
                res: bonusRes,
                spd: bonusSpd,
                crit: h.bonusCrit,
              },
              h.evolutionId
            );

            return {
              ...h,
              bonusMaxHp,
              bonusMaxMana,
              bonusAtk,
              bonusMag,
              bonusDef,
              bonusRes,
              bonusSpd,
              maxHp: computed.maxHp,
              maxMana: computed.maxMana,
              hp: Math.max(
                1,
                Math.min(computed.maxHp, h.hp + (resolution.hpDelta ?? 0))
              ),
              mana: Math.max(
                0,
                Math.min(computed.maxMana, h.mana + (resolution.manaDelta ?? 0))
              ),
              atk: computed.atk,
              mag: computed.mag,
              def: computed.def,
              res: computed.res,
              spd: computed.spd,
              crit: computed.crit,
            };
          });

          if (
            (resolution.goldDelta && resolution.goldDelta !== 0) ||
            (resolution.addItems && resolution.addItems.length > 0)
          ) {
            for (const m of members) {
              const nextInv: InventoryItem[] = [...(m.inventoryJson ?? [])];
              if (resolution.addItems && resolution.addItems.length > 0) {
                for (const rewardItem of resolution.addItems) {
                  const foundIdx = nextInv.findIndex((i) => i.id === rewardItem.id);
                  if (foundIdx >= 0) {
                    nextInv[foundIdx] = {
                      ...nextInv[foundIdx],
                      quantity: nextInv[foundIdx].quantity + rewardItem.quantity,
                    };
                  } else {
                    nextInv.push({ ...rewardItem });
                  }
                }
              }
              await db
                .update(roomMembers)
                .set({
                  gold: Math.max(0, m.gold + (resolution.goldDelta ?? 0)),
                  inventoryJson: nextInv,
                })
                .where(eq(roomMembers.id, m.id));
            }
          }

          const visitedEvents = Array.from(
            new Set([...(run.visitedEventsJson ?? []), eventDef.id])
          );
          const mergedFlags = {
            ...(run.storyFlagsJson ?? {}),
            ...(resolution.storyFlagsPatch ?? {}),
          };
          const nextMods = {
            ...(run.nextCombatModifiersJson ?? {}),
            ...(resolution.nextCombatModifier
              ? {
                  combatModifier:
                    resolution.nextCombatModifier === 'elite_recompensa_dobrada'
                      ? ('combate_elite' as const)
                      : resolution.nextCombatModifier,
                }
              : {}),
            ...(resolution.startNextCombatWithCurse
              ? { startCurse: resolution.startNextCombatWithCurse }
              : {}),
          };

          const leader = nextParty[0];
          const [savedRun] = await db
            .update(runs)
            .set({
              hp: leader?.hp ?? run.hp,
              maxHp: leader?.maxHp ?? run.maxHp,
              mana: leader?.mana ?? run.mana,
              maxMana: leader?.maxMana ?? run.maxMana,
              statsJson: { ...run.statsJson, party: nextParty },
              visitedEventsJson: visitedEvents,
              storyFlagsJson: mergedFlags,
              nextCombatModifiersJson: nextMods,
              updatedAt: new Date(),
            })
            .where(eq(runs.id, run.id))
            .returning();
          if (savedRun) updatedRun = savedRun;

          nextSync = {
            ...nextSync,
            screenPhase: 'event_result',
            activeEvent: {
              eventId: eventDef.id,
              choiceId: choiceDef.id,
              outcomeText: resolution.outcomeText,
              summaryTags: resolution.summaryTags,
            },
          };
          nextReady = { phase: 'event_result', readyPlayerIds: [] };
        }
      } else if (topic === 'act_branch' || topic === 'area_advance') {
        const trans = buildNextAreaTransition(run, resolvedOptionId);
        if (trans.isCampaignVictory) {
          const [savedRun] = await db
            .update(runs)
            .set({
              status: 'victory',
              currentBiome: trans.nextBiomeId,
              campaignRoute: trans.completedRoute,
              victoryBossId: trans.victoryBossId,
              storyFlagsJson: {
                ...(run.storyFlagsJson ?? {}),
                ...(trans.completedRoute
                  ? { campaign_route: trans.completedRoute }
                  : {}),
              },
              updatedAt: new Date(),
            })
            .where(eq(runs.id, run.id))
            .returning();
          if (savedRun) updatedRun = savedRun;

          nextRoomStatus = 'finished';
          nextSync = {
            ...nextSync,
            screenPhase: 'campaign_victory',
            transitionMode: null,
            combatState: null,
            activeEvent: null,
            lastActionEvent: null,
            campfireUsedByPlayerIds: [],
          };
          nextReady = {};
        } else {
          const [savedRun] = await db
            .update(runs)
            .set({
              currentAct: trans.nextAct,
              currentBiome: trans.nextBiomeId,
              campaignRoute: trans.completedRoute,
              biome: trans.nextBiome,
              currentStage: 1,
              maxStages: MAP_TOTAL_ROWS,
              hp: trans.leader?.hp ?? run.hp,
              mana: trans.leader?.mana ?? run.mana,
              statsJson: { ...run.statsJson, party: trans.nextParty },
              mapStateJson: trans.nextMap,
              nextCombatModifiersJson: {},
              storyFlagsJson: {
                ...(run.storyFlagsJson ?? {}),
                current_biome_id: trans.nextBiomeId,
                ...(trans.completedRoute
                  ? { campaign_route: trans.completedRoute }
                  : {}),
              },
              updatedAt: new Date(),
            })
            .where(eq(runs.id, run.id))
            .returning();
          if (savedRun) updatedRun = savedRun;

          nextSync = {
            ...nextSync,
            screenPhase: 'map',
            transitionMode: null,
            combatState: null,
            activeEvent: null,
            lastActionEvent: null,
            activeNodeId: trans.nextMap?.currentNodeId ?? null,
            activeNodeType: 'start',
            campfireUsedByPlayerIds: [],
          };
          nextReady = {};
        }
      }
    }

    const nextVersion = room.version + 1;
    const [[updatedRoom], updatedMembers] = await Promise.all([
      db
        .update(rooms)
        .set({
          version: nextVersion,
          ...(nextRoomStatus ? { status: nextRoomStatus } : {}),
          voteStateJson: clearedVoteForNextStep ? null : voteState,
          readyChecksJson: nextReady,
          syncStateJson: nextSync,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, room.id))
        .returning(),
      db
        .select()
        .from(roomMembers)
        .where(eq(roomMembers.roomId, room.id))
        .orderBy(asc(roomMembers.joinedAt)),
    ]);

    const needsFullMapSync =
      allVoted &&
      (topic === 'act_branch' || topic === 'area_advance' || topic === 'event_choice');
    await notifyRoomUpdate(
      updatedRoom.code,
      buildRoomPusherPayload({
        room: updatedRoom,
        members: updatedMembers,
        party: updatedRun.statsJson.party,
        reason: allVoted ? `vote_resolved:${topic}` : `vote_cast:${topic}`,
        actorUsername: authUser.username,
        forceFullSync: needsFullMapSync,
      })
    );

    res.json({
      room: toRoomDTO(updatedRoom),
      members: updatedMembers.map(toMemberDTO),
      run: toRunDTO(updatedRun),
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 10. POST /api/rooms/:code/player-action - Individual Shop & Campfire
// =========================================================================
router.post('/:code/player-action', async (req, res, next) => {
  try {
    const parsed = playerActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Ação de jogador inválida.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const authUser = req.user!;
    const loaded = await loadRoomByCode(req.params.code);
    if (!loaded) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }

    const { room, members, run } = loaded;
    if (room.status !== 'in_progress' || !run) {
      res.status(409).json({ error: 'A partida desta sala não está ativa.' });
      return;
    }

    const member = members.find((m) => m.playerId === authUser.id);
    if (!member) {
      res.status(403).json({ error: 'Você não faz parte desta sala.' });
      return;
    }

    const body = parsed.data;
    let updatedRun = run;
    let nextSync: RoomSyncState = room.syncStateJson ?? { screenPhase: 'map' };

    if (body.action === 'shop_buy_consumable') {
      if (member.gold < body.price) {
        res.status(400).json({ error: 'Ouro insuficiente para comprar este item.' });
        return;
      }
      const nextInventory: InventoryItem[] = [...(member.inventoryJson ?? [])];
      const existingIdx = nextInventory.findIndex((i) => i.id === body.item.id);
      if (existingIdx >= 0) {
        nextInventory[existingIdx] = {
          ...nextInventory[existingIdx],
          quantity: nextInventory[existingIdx].quantity + body.item.quantity,
        };
      } else {
        nextInventory.push(body.item);
      }

      await db
        .update(roomMembers)
        .set({
          gold: member.gold - body.price,
          inventoryJson: nextInventory,
        })
        .where(eq(roomMembers.id, member.id));
    } else if (body.action === 'shop_buy_relic') {
      if (member.gold < body.price) {
        res.status(400).json({ error: 'Ouro insuficiente para comprar esta relíquia.' });
        return;
      }
      const relicDef = RELICS_CATALOG.find((r) => r.id === body.relicId);
      if (!relicDef) {
        res.status(404).json({ error: 'Relíquia não encontrada no catálogo.' });
        return;
      }
      const currentRelics: RelicDTO[] = [...(member.relicsJson ?? [])];
      if (currentRelics.some((r) => r.id === relicDef.id)) {
        res.status(409).json({ error: 'Você já possui esta relíquia.' });
        return;
      }
      currentRelics.push(relicDef);

      await db
        .update(roomMembers)
        .set({
          gold: member.gold - body.price,
          relicsJson: currentRelics,
        })
        .where(eq(roomMembers.id, member.id));
    } else if (
      body.action === 'shop_heal_hero' ||
      body.action === 'shop_revive_hero'
    ) {
      if (member.gold < body.price) {
        res.status(400).json({ error: 'Ouro insuficiente para este serviço.' });
        return;
      }
      const party = [...(run.statsJson.party ?? [])];
      const idx = party.findIndex((h) => h.slot === body.heroSlot);
      if (idx < 0) {
        res.status(404).json({ error: 'Herói não encontrado.' });
        return;
      }
      if (party[idx].ownerPlayerId !== authUser.id) {
        res.status(403).json({
          error: 'Você só pode curar/reviver seus próprios heróis na loja.',
        });
        return;
      }

      const target = party[idx];
      const nextHp =
        body.action === 'shop_revive_hero'
          ? Math.max(1, Math.round(target.maxHp * 0.5))
          : Math.min(target.maxHp, target.hp + Math.round(target.maxHp * 0.4));

      party[idx] = { ...target, hp: nextHp };
      await db
        .update(roomMembers)
        .set({ gold: member.gold - body.price })
        .where(eq(roomMembers.id, member.id));

      const [savedRun] = await db
        .update(runs)
        .set({
          hp: party[0]?.hp ?? run.hp,
          statsJson: { ...run.statsJson, party },
          updatedAt: new Date(),
        })
        .where(eq(runs.id, run.id))
        .returning();
      if (savedRun) updatedRun = savedRun;
    } else {
      // Campfire action applied EXCLUSIVELY to the caller's own heroes!
      const usedIds = new Set(nextSync.campfireUsedByPlayerIds ?? []);
      if (usedIds.has(authUser.id)) {
        res.status(409).json({
          error: 'Você já realizou sua ação nesta fogueira.',
        });
        return;
      }

      const act = run.currentAct ?? 1;
      const xpGain = Math.round(35 * (1 + (act - 1) * 0.25));
      const party = (run.statsJson.party ?? []).map((hero) => {
        if (hero.ownerPlayerId !== authUser.id) return hero;

        if (body.action === 'campfire_rest') {
          const nextHp =
            hero.hp <= 0
              ? Math.max(1, Math.round(hero.maxHp * 0.4))
              : Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.55));
          return { ...hero, hp: nextHp, mana: hero.maxMana };
        }

        if (body.action === 'campfire_sharpen') {
          const nextHp =
            hero.hp <= 0
              ? hero.hp
              : Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.25));
          const nextMana = Math.min(
            hero.maxMana,
            hero.mana + Math.round(hero.maxMana * 0.6)
          );
          return { ...hero, hp: nextHp, mana: nextMana };
        }

        // campfire_stories: +30% HP, +70% Mana, +35 XP (scaled by Act)
        const healedHp =
          hero.hp <= 0
            ? hero.hp
            : Math.min(hero.maxHp, hero.hp + Math.round(hero.maxHp * 0.3));
        const healedMana = Math.min(
          hero.maxMana,
          hero.mana + Math.round(hero.maxMana * 0.7)
        );
        return applyXpToHero({ ...hero, hp: healedHp, mana: healedMana }, xpGain);
      });

      const nextMods =
        body.action === 'campfire_sharpen'
          ? {
              ...(run.nextCombatModifiersJson ?? {}),
              partyDamageBonusPct: Math.max(
                run.nextCombatModifiersJson?.partyDamageBonusPct ?? 0,
                0.18
              ),
              sourceNote: 'Fogueira: +18% ATK/MAG no próximo combate',
            }
          : run.nextCombatModifiersJson;

      const leader = party[0];
      const [savedRun] = await db
        .update(runs)
        .set({
          level: leader?.level ?? run.level,
          xp: leader?.xp ?? run.xp,
          xpToNext: leader?.xpToNext ?? run.xpToNext,
          hp: leader?.hp ?? run.hp,
          maxHp: leader?.maxHp ?? run.maxHp,
          mana: leader?.mana ?? run.mana,
          maxMana: leader?.maxMana ?? run.maxMana,
          statsJson: { ...run.statsJson, party },
          nextCombatModifiersJson: nextMods,
          updatedAt: new Date(),
        })
        .where(eq(runs.id, run.id))
        .returning();
      if (savedRun) updatedRun = savedRun;

      usedIds.add(authUser.id);
      nextSync = {
        ...nextSync,
        campfireUsedByPlayerIds: Array.from(usedIds),
      };
    }

    const nextVersion = room.version + 1;
    const [[updatedRoom], updatedMembers] = await Promise.all([
      db
        .update(rooms)
        .set({
          version: nextVersion,
          syncStateJson: nextSync,
          updatedAt: new Date(),
        })
        .where(eq(rooms.id, room.id))
        .returning(),
      db
        .select()
        .from(roomMembers)
        .where(eq(roomMembers.roomId, room.id))
        .orderBy(asc(roomMembers.joinedAt)),
    ]);

    await notifyRoomUpdate(
      updatedRoom.code,
      buildRoomPusherPayload({
        room: updatedRoom,
        members: updatedMembers,
        party: updatedRun.statsJson.party,
        reason: `player_action:${body.action}`,
        actorUsername: authUser.username,
      })
    );

    res.json({
      room: toRoomDTO(updatedRoom),
      members: updatedMembers.map(toMemberDTO),
      run: toRunDTO(updatedRun),
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 10b. POST /api/rooms/:code/evolve-hero - Owner-only Mid-Run Evolution!
// (NO group vote: only the owner of an eligible hero chooses Path A or B)
// =========================================================================
router.post('/:code/evolve-hero', async (req, res, next) => {
  try {
    const parsed = evolveHeroSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Payload inválido para evolução de herói.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const authUser = req.user!;
    const loaded = await loadRoomByCode(req.params.code);
    if (!loaded) {
      res.status(404).json({ error: 'Sala não encontrada.' });
      return;
    }

    const { room, members, run } = loaded;
    if (room.status !== 'in_progress' || !run) {
      res.status(409).json({ error: 'A partida desta sala não está ativa.' });
      return;
    }

    const { heroSlot, evolutionId } = parsed.data;
    const evo = findEvolutionById(evolutionId);
    if (!evo) {
      res.status(404).json({ error: 'Evolução não encontrada no catálogo.' });
      return;
    }

    const party = [...(run.statsJson.party ?? [])];
    const heroIdx = party.findIndex((h) => h.slot === heroSlot);
    if (heroIdx < 0) {
      res.status(404).json({ error: 'Herói não encontrado na party.' });
      return;
    }

    const hero = party[heroIdx];
    if (hero.ownerPlayerId !== authUser.id) {
      res.status(403).json({
        code: 'NOT_HERO_OWNER',
        error: 'Apenas o jogador dono deste herói pode escolher sua evolução.',
      });
      return;
    }

    const heroClassName = normalizeClassName(hero.className);
    const heroBaseClassId: HeroClassId =
      hero.baseClassId ?? getClassIdFromName(heroClassName);

    if (evo.baseClassId !== heroBaseClassId) {
      res.status(400).json({
        error: `A evolução ${evo.name} não pertence à classe ${heroClassName}.`,
      });
      return;
    }
    if (hero.evolutionId) {
      res.status(409).json({
        error: `${hero.name} já evoluiu para ${hero.evolutionName ?? hero.evolutionId}.`,
      });
      return;
    }

    const prevSync: RoomSyncState = room.syncStateJson ?? { screenPhase: 'map' };
    const evoState = prevSync.evolutionEventState;
    if (evoState && evoState.baseClassId !== heroBaseClassId) {
      res.status(400).json({
        error: 'Este evento de evolução não corresponde à classe deste herói.',
      });
      return;
    }

    // Apply evolution stats deterministically + preserve masterySkillIds
    const preservedMastery = Array.from(
      new Set([
        ...(hero.masterySkillIds ?? []),
        ...(hero.unlockedSkillIds ?? []),
      ])
    );
    const computed = recalculateServerHeroStats(
      heroClassName,
      hero.level,
      hero.allocatedStats ?? { vit: 0, str: 0, int: 0, fort: 0, agi: 0 },
      {
        maxHp: hero.bonusMaxHp,
        maxMana: hero.bonusMaxMana,
        atk: hero.bonusAtk,
        mag: hero.bonusMag,
        def: hero.bonusDef,
        res: hero.bonusRes,
        spd: hero.bonusSpd,
        crit: hero.bonusCrit,
      },
      evo.id,
      hero.equipment
    );

    const hpGain = Math.max(0, computed.maxHp - hero.maxHp);
    const manaGain = Math.max(0, computed.maxMana - hero.maxMana);
    const nextLearnedClassSkills = mapLearnedSkillsOnEvolution(
      evo.id,
      hero.learnedClassSkillIds,
      hero.level
    );
    const nextPendingClassPicks = Math.min(
      Math.max(0, hero.pendingClassSkillPicks ?? 0),
      Math.max(0, evo.skills.length - nextLearnedClassSkills.length)
    );

    party[heroIdx] = {
      ...hero,
      baseClassId: heroBaseClassId,
      evolutionId: evo.id,
      evolutionName: evo.name,
      evolutionPassiveId: evo.passiveId,
      evolutionPassiveDesc: evo.passiveDescription,
      learnedClassSkillIds: nextLearnedClassSkills,
      pendingClassSkillPicks: nextPendingClassPicks,
      masterySkillIds: preservedMastery,
      unlockedSkillIds: preservedMastery,
      hp: hero.hp > 0 ? Math.min(computed.maxHp, hero.hp + hpGain) : hero.hp,
      maxHp: computed.maxHp,
      mana: Math.min(computed.maxMana, hero.mana + manaGain),
      maxMana: computed.maxMana,
      atk: computed.atk,
      mag: computed.mag,
      def: computed.def,
      res: computed.res,
      spd: computed.spd,
      crit: computed.crit,
    };

    const nextEvolvedSlots = Array.from(
      new Set([...(evoState?.evolvedHeroSlots ?? []), heroSlot])
    );
    let nextEvoState: RoomEvolutionEventState | null = evoState
      ? { ...evoState, evolvedHeroSlots: nextEvolvedSlots }
      : null;

    // Auto-mark owner ready if all of their eligible heroes of this baseClassId are now evolved!
    const prevReady = room.readyChecksJson ?? {};
    const readySet = new Set(
      prevReady.phase === 'evolution_event' ? prevReady.readyPlayerIds ?? [] : []
    );
    if (nextEvoState) {
      const ownerStillPending = party.some(
        (h) =>
          h.ownerPlayerId === authUser.id &&
          (h.baseClassId ?? getClassIdFromName(h.className)) ===
            nextEvoState!.baseClassId &&
          !h.evolutionId
      );
      if (!ownerStillPending) {
        readySet.add(authUser.id);
      }
    }

    const anyPartyHeroStillPending = nextEvoState
      ? party.some(
          (h) =>
            (h.baseClassId ?? getClassIdFromName(h.className)) ===
              nextEvoState!.baseClassId && !h.evolutionId
        )
      : false;
    const allMembersReady =
      Boolean(nextEvoState) &&
      !anyPartyHeroStillPending &&
      members.every((m) => readySet.has(m.playerId));

    let nextSync: RoomSyncState = {
      ...prevSync,
      evolutionEventState: nextEvoState,
    };
    let nextReady: RoomReadyChecksState = nextEvoState
      ? { phase: 'evolution_event', readyPlayerIds: Array.from(readySet) }
      : prevReady;
    let nextMap = run.mapStateJson;

    if (allMembersReady) {
      nextMap = markMapNodeCompleted(run.mapStateJson);
      nextSync = {
        ...nextSync,
        screenPhase: 'map',
        activeEvent: null,
        evolutionEventState: null,
        combatState: null,
      };
      nextReady = {};
    }

    const leader = party[0];
    const [savedRun] = await db
      .update(runs)
      .set({
        hp: leader?.hp ?? run.hp,
        maxHp: leader?.maxHp ?? run.maxHp,
        mana: leader?.mana ?? run.mana,
        maxMana: leader?.maxMana ?? run.maxMana,
        statsJson: { ...run.statsJson, party },
        mapStateJson: nextMap,
        updatedAt: new Date(),
      })
      .where(eq(runs.id, run.id))
      .returning();

    const nextVersion = room.version + 1;
    const [updatedRoom] = await db
      .update(rooms)
      .set({
        version: nextVersion,
        syncStateJson: nextSync,
        readyChecksJson: nextReady,
        updatedAt: new Date(),
      })
      .where(eq(rooms.id, room.id))
      .returning();

    await notifyRoomUpdate(
      updatedRoom.code,
      buildRoomPusherPayload({
        room: updatedRoom,
        members,
        party: (savedRun ?? run).statsJson.party,
        reason: `evolve_hero:${evo.id}`,
        actorUsername: authUser.username,
      })
    );

    res.json({
      room: toRoomDTO(updatedRoom),
      members: members.map(toMemberDTO),
      run: toRunDTO(savedRun ?? run),
    });
  } catch (err) {
    next(err);
  }
});

// =========================================================================
// 11. POST /api/rooms/:code/ready-check - Synchronized phase transition
//     Atomic CAS retry merge: zero 409 conflicts on concurrent "Pronto" clicks,
//     exclusively stores player_id (req.user.id) without duplicates, and supports
//     Host-only `{ forceAdvance: true }` emergency escape!
// =========================================================================
router.post('/:code/ready-check', async (req, res, next) => {
  try {
    const parsed = readyCheckSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Payload de ready-check inválido.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const authUser = req.user!;
    const { phase, ready, forceAdvance } = parsed.data;
    const MAX_ATTEMPTS = 5;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const loaded = await loadRoomByCode(req.params.code);
      if (!loaded) {
        res.status(404).json({ error: 'Sala não encontrada.' });
        return;
      }

      const { room, members, run } = loaded;
      if (room.status !== 'in_progress' || !run) {
        res.status(409).json({ error: 'A partida desta sala não está ativa.' });
        return;
      }
      if (!members.some((m) => m.playerId === authUser.id)) {
        res.status(403).json({ error: 'Você não faz parte desta sala.' });
        return;
      }

      if (forceAdvance && authUser.id !== room.hostPlayerId) {
        res.status(403).json({
          error: 'Apenas o Host da sala pode forçar o retorno ao Mapa.',
        });
        return;
      }

      const validMemberPlayerIds = new Set(members.map((m) => m.playerId));
      const prevReady = room.readyChecksJson ?? {};
      // Store EXCLUSIVELY valid player_id values (req.user.id), deduplicated
      const readySet = new Set<string>(
        prevReady.phase === phase
          ? (prevReady.readyPlayerIds ?? []).filter((id) =>
              validMemberPlayerIds.has(id)
            )
          : []
      );

      let nextSync: RoomSyncState = room.syncStateJson ?? { screenPhase: 'map' };
      let nextVote: RoomVoteState | null = room.voteStateJson;
      let updatedRun = run;
      let updatedMembersList = members;

      // Special rules for evolution_event (unless Host forced advance)
      if (
        !forceAdvance &&
        phase === 'evolution_event' &&
        ready &&
        nextSync.evolutionEventState
      ) {
        const evoState = nextSync.evolutionEventState;
        const evoEventDef = findEvolutionEventById(evoState.eventId);
        const party = [...(run.statsJson.party ?? [])];
        const myEligiblePending = party.some(
          (h) =>
            h.ownerPlayerId === authUser.id &&
            (h.baseClassId ?? getClassIdFromName(h.className)) ===
              evoState.baseClassId &&
            !h.evolutionId
        );
        if (myEligiblePending) {
          res.status(400).json({
            error:
              'Escolha o caminho de evolução do seu herói antes de marcar Pronto.',
          });
          return;
        }

        const myHasClass = party.some(
          (h) =>
            h.ownerPlayerId === authUser.id &&
            (h.baseClassId ?? getClassIdFromName(h.className)) ===
              evoState.baseClassId
        );
        const supportedSet = new Set(evoState.supportedPlayerIds ?? []);
        if (!myHasClass && !supportedSet.has(authUser.id)) {
          const goldBonus = evoEventDef?.supportGoldReward ?? 25;
          const xpBonus = evoEventDef?.supportXpReward ?? 30;
          const callerMember = members.find((m) => m.playerId === authUser.id);
          const nextParty = party.map((h) =>
            h.ownerPlayerId === authUser.id ? applyXpToHero(h, xpBonus) : h
          );
          const leader = nextParty[0];

          const [savedRuns] = await Promise.all([
            db
              .update(runs)
              .set({
                level: leader?.level ?? run.level,
                xp: leader?.xp ?? run.xp,
                xpToNext: leader?.xpToNext ?? run.xpToNext,
                statsJson: { ...run.statsJson, party: nextParty },
                updatedAt: new Date(),
              })
              .where(eq(runs.id, run.id))
              .returning(),
            callerMember
              ? db
                  .update(roomMembers)
                  .set({ gold: callerMember.gold + goldBonus })
                  .where(eq(roomMembers.id, callerMember.id))
              : Promise.resolve(),
          ]);
          if (savedRuns[0]) updatedRun = savedRuns[0];

          supportedSet.add(authUser.id);
          nextSync = {
            ...nextSync,
            evolutionEventState: {
              ...evoState,
              supportedPlayerIds: Array.from(supportedSet),
            },
          };
          updatedMembersList = await db
            .select()
            .from(roomMembers)
            .where(eq(roomMembers.roomId, room.id))
            .orderBy(asc(roomMembers.joinedAt));
        }
      }

      if (ready || forceAdvance) {
        readySet.add(authUser.id);
      } else {
        readySet.delete(authUser.id);
      }

      const evoStillPending =
        !forceAdvance &&
        phase === 'evolution_event' &&
        Boolean(nextSync.evolutionEventState) &&
        (updatedRun.statsJson.party ?? []).some(
          (h) =>
            (h.baseClassId ?? getClassIdFromName(h.className)) ===
              nextSync.evolutionEventState!.baseClassId && !h.evolutionId
        );

      const allReady =
        Boolean(forceAdvance) ||
        (!evoStillPending && members.every((m) => readySet.has(m.playerId)));

      let nextReady: RoomReadyChecksState = {
        phase,
        readyPlayerIds: Array.from(readySet),
      };

      let pendingRunUpdate: Partial<typeof runs.$inferInsert> | null = null;
      let nextRoomStatus: 'lobby' | 'in_progress' | 'finished' | undefined;
      let needsFullMapSync = false;

      if (allReady) {
        nextReady = {};
        nextVote = null;

        if (phase === 'area_cleared') {
          const trans = buildNextAreaTransition(updatedRun);
          needsFullMapSync = true;
          if (trans.isCampaignVictory) {
            pendingRunUpdate = {
              status: 'victory',
              currentBiome: trans.nextBiomeId,
              campaignRoute: trans.completedRoute,
              victoryBossId: trans.victoryBossId,
              storyFlagsJson: {
                ...(updatedRun.storyFlagsJson ?? {}),
                ...(trans.completedRoute
                  ? { campaign_route: trans.completedRoute }
                  : {}),
              },
              updatedAt: new Date(),
            };
            nextRoomStatus = 'finished';
            nextSync = {
              ...nextSync,
              screenPhase: 'campaign_victory',
              transitionMode: null,
              combatState: null,
              activeEvent: null,
              lastActionEvent: null,
              campfireUsedByPlayerIds: [],
            };
          } else {
            pendingRunUpdate = {
              currentAct: trans.nextAct,
              currentBiome: trans.nextBiomeId,
              campaignRoute: trans.completedRoute,
              biome: trans.nextBiome,
              currentStage: 1,
              maxStages: MAP_TOTAL_ROWS,
              hp: trans.leader?.hp ?? updatedRun.hp,
              mana: trans.leader?.mana ?? updatedRun.mana,
              statsJson: { ...updatedRun.statsJson, party: trans.nextParty },
              mapStateJson: trans.nextMap,
              nextCombatModifiersJson: {},
              storyFlagsJson: {
                ...(updatedRun.storyFlagsJson ?? {}),
                current_biome_id: trans.nextBiomeId,
                ...(trans.completedRoute
                  ? { campaign_route: trans.completedRoute }
                  : {}),
              },
              updatedAt: new Date(),
            };
            nextSync = {
              ...nextSync,
              screenPhase: 'map',
              transitionMode: null,
              combatState: null,
              activeEvent: null,
              lastActionEvent: null,
              activeNodeId: trans.nextMap?.currentNodeId ?? null,
              activeNodeType: 'start',
              campfireUsedByPlayerIds: [],
            };
          }
        } else if (
          phase === 'event_result' &&
          (nextSync.pendingSpecialCombat ||
            nextSync.activeEventState?.pendingSpecialCombat)
        ) {
          const spec =
            nextSync.pendingSpecialCombat ??
            nextSync.activeEventState?.pendingSpecialCombat ??
            null;
          nextSync = {
            ...nextSync,
            screenPhase: 'battle',
            combatState: null,
            activeEvent: null,
            activeEventState: null,
            pendingSpecialCombat: spec,
            lastActionEvent: null,
            activeNodeType: spec?.difficulty === 'elite' ? 'elite' : 'combat',
            campfireUsedByPlayerIds: [],
          };
        } else {
          // shop, campfire, event_result, levelup -> complete node & advance to 'map' (or 'area_cleared'/'campaign_victory' after Boss levelup)
          const wasBossNode = nextSync.activeNodeType === 'boss';
          const completedMap = markMapNodeCompleted(updatedRun.mapStateJson);
          pendingRunUpdate = {
            mapStateJson: completedMap,
            updatedAt: new Date(),
          };

          if (phase === 'levelup' && wasBossNode && !forceAdvance) {
            const currentBiomeId = resolveBiomeId(
              updatedRun.currentBiome ||
                updatedRun.mapStateJson?.biomeId ||
                updatedRun.biome,
              updatedRun.currentAct ?? 1
            );
            if (isCampaignFinalBiome(currentBiomeId)) {
              const completedRoute = getCampaignRouteForBiome(currentBiomeId);
              const victoryBossId = BIOMES[currentBiomeId].bossId;
              pendingRunUpdate = {
                mapStateJson: completedMap,
                status: 'victory',
                currentBiome: currentBiomeId,
                campaignRoute: completedRoute,
                victoryBossId,
                storyFlagsJson: {
                  ...(updatedRun.storyFlagsJson ?? {}),
                  ...(completedRoute ? { campaign_route: completedRoute } : {}),
                },
                updatedAt: new Date(),
              };
              nextRoomStatus = 'finished';
              needsFullMapSync = true;
              nextSync = {
                ...nextSync,
                screenPhase: 'campaign_victory',
                transitionMode: null,
                combatState: null,
                activeEvent: null,
                activeEventState: null,
                pendingSpecialCombat: null,
                campfireUsedByPlayerIds: [],
              };
              nextReady = {};
            } else {
              const allowedNext = getNextBiomeChoices(currentBiomeId);
              const isAct1Branch = allowedNext.length > 1;
              nextSync = {
                ...nextSync,
                screenPhase: 'area_cleared',
                transitionMode: isAct1Branch
                  ? 'act2_branch_vote'
                  : 'act3_advance',
                combatState: null,
                activeEvent: null,
                activeEventState: null,
                pendingSpecialCombat: null,
                campfireUsedByPlayerIds: [],
              };
              nextReady = isAct1Branch
                ? {}
                : { phase: 'area_cleared', readyPlayerIds: [] };
            }
          } else {
            nextSync = {
              ...nextSync,
              screenPhase: 'map',
              transitionMode: null,
              combatState: null,
              activeEvent: null,
              activeEventState: null,
              pendingSpecialCombat: null,
              evolutionEventState: null,
              activeUnlockEventId: null,
              unlockClassId: null,
              lastActionEvent: null,
              campfireUsedByPlayerIds: [],
            };
          }
        }
      }

      const nextVersion = room.version + 1;
      const [updatedRoom] = await db
        .update(rooms)
        .set({
          version: nextVersion,
          ...(nextRoomStatus ? { status: nextRoomStatus } : {}),
          readyChecksJson: nextReady,
          voteStateJson: nextVote,
          syncStateJson: nextSync,
          updatedAt: new Date(),
        })
        .where(and(eq(rooms.id, room.id), eq(rooms.version, room.version)))
        .returning();

      if (!updatedRoom) {
        // Concurrent update from another player -> retry cleanly against fresh DB state!
        continue;
      }

      if (pendingRunUpdate) {
        const [savedRun] = await db
          .update(runs)
          .set(pendingRunUpdate)
          .where(eq(runs.id, updatedRun.id))
          .returning();
        if (savedRun) updatedRun = savedRun;
      }

      await notifyRoomUpdate(
        updatedRoom.code,
        buildRoomPusherPayload({
          room: updatedRoom,
          members: updatedMembersList,
          party: updatedRun.statsJson.party,
          reason: forceAdvance
            ? `ready_forced:${phase}`
            : allReady
            ? `ready_resolved:${phase}`
            : `ready_check:${phase}`,
          actorUsername: authUser.username,
          forceFullSync: needsFullMapSync,
        })
      );

      res.json({
        room: toRoomDTO(updatedRoom),
        members: updatedMembersList.map(toMemberDTO),
        run: toRunDTO(updatedRun),
      });
      return;
    }

    res.status(503).json({
      error: 'A sala está ocupada com outra confirmação. Tente novamente.',
    });
  } catch (err) {
    next(err);
  }
});

export default router;
