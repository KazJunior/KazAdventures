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
  playerDiscoveredRecipes,
  type RoomRow,
  type RoomMemberRow,
  type RunRow,
} from '../db/schema.js';
import { seedCraftingRecipes } from '../db/seedCraftingRecipes.js';
import { requireAuth } from '../middleware/requireAuth.js';
import {
  buildRoomPusherPayload,
  notifyClassUnlocked,
  notifyRoomUpdate,
} from '../lib/pusher.js';
import {
  getDiscoveredRecipesForPlayer,
  getPlayerUnlockedClasses,
} from '../utils/auth.js';
import { generatePlayerShopStock } from '../../../shared/utils/shopGenerator.js';
import {
  mapLearnedSkillsOnEvolution,
  resolveLearnedClassSkillIds,
} from '../../../shared/utils/heroSkills.js';
import {
  MAX_MASTERY_SKILLS,
  applyLevelUpSkillProgression,
  findGlobalRandomSkillById,
} from '../../../shared/utils/skillPool.js';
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
import {
  findClassUnlockEventById,
  type ClassUnlockEventDefinition,
} from '../../../shared/data/classUnlockEvents.js';
import { findEvolutionEventById } from '../../../shared/data/evolutionEvents.js';
import {
  ENEMIES_CATALOG,
  getBiomeBoss,
  getEnemyDef,
  resolveRenderableEnemyModelPath,
  type EnemyDefinition,
} from '../../../shared/data/enemies.js';
import { pickNextEvent } from '../../../shared/utils/eventDirector.js';
import {
  MAX_ARTIFACTS_PER_PLAYER,
  RELICS_CATALOG,
  getActiveArtifactFromList,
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
import {
  getEquipmentDef,
  getMaterialDef,
  getRecipeDef,
  pickRandomCraftableEquipment,
} from '../../../shared/data/itemsAndCrafting.js';
import {
  MAP_TOTAL_ROWS,
  MAX_ARENA_ENEMIES,
  formatDuplicateEnemySuffix,
  generateAreaMap,
  generateEliteEncounter,
  getEliteBalanceMultipliers,
  getEnemySlotPositions,
  inferNodeDifficulty,
  normalizeMapState,
} from '../../../shared/utils/mapGenerator.js';
import {
  EVENTS_CATALOG,
} from '../../../shared/data/events.js';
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
  type EventSpecialCombatSpec,
  type HeroClassId,
  type HeroClassName,
  type InventoryItem,
  type MapNodeDifficulty,
  type MapNodeType,
  type MapState,
  type MaterialStack,
  type NextCombatModifiers,
  type PartyMemberState,
  type PendingCombatRewards,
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

  let sampleGrantedRecipeName: string | null = null;
  let grantedExclusiveItemName: string | null = null;
  let grantedEquipmentName: string | null = null;
  let transmutedEquipmentName: string | null = null;

  const hasPerMemberChanges = Boolean(
    (effect.goldDelta && effect.goldDelta !== 0) ||
      effect.grantItemId ||
      effect.grantConsumable ||
      effect.costMaterial ||
      effect.grantMaterial ||
      (effect.grantMaterials && effect.grantMaterials.length > 0) ||
      effect.grantEquipmentItemId ||
      effect.grantRandomEquipment ||
      effect.grantExclusiveItemId ||
      effect.grantRecipeId ||
      effect.transmuteBagEquipment
  );

  // 1. Individual per-player rewards/costs on room_members (NO permanent stat buffs or relics!)
  if (hasPerMemberChanges) {
    const grantedItem = effect.grantItemId
      ? resolveEventItemById(effect.grantItemId)
      : null;
    const grantedConsumable = effect.grantConsumable
      ? resolveEventItemById(effect.grantConsumable.itemId)
      : null;
    const fixedEquipDef = effect.grantEquipmentItemId
      ? getEquipmentDef(effect.grantEquipmentItemId)
      : undefined;
    const exclusiveDef = effect.grantExclusiveItemId
      ? getEquipmentDef(effect.grantExclusiveItemId)
      : undefined;
    if (fixedEquipDef) grantedEquipmentName = fixedEquipDef.name;
    if (exclusiveDef) grantedExclusiveItemName = exclusiveDef.name;

    const materialsToGrant: MaterialStack[] = [];
    if (effect.grantMaterial && effect.grantMaterial.quantity > 0) {
      materialsToGrant.push(effect.grantMaterial);
    }
    if (effect.grantMaterials && effect.grantMaterials.length > 0) {
      for (const mStack of effect.grantMaterials) {
        if (mStack.quantity > 0) materialsToGrant.push(mStack);
      }
    }

    for (const m of members) {
      const nextGold = Math.max(0, m.gold + (effect.goldDelta ?? 0));
      const nextInv: InventoryItem[] = [...(m.inventoryJson ?? [])];
      let nextMaterials: MaterialStack[] = [...(m.materialsJson ?? [])];
      const nextBag: EquipmentInstance[] = [...(m.equipmentBagJson ?? [])];

      const pushConsumable = (item: InventoryItem, qty: number) => {
        const idx = nextInv.findIndex((i) => i.id === item.id);
        if (idx >= 0) {
          nextInv[idx] = {
            ...nextInv[idx],
            quantity: nextInv[idx].quantity + qty,
          };
        } else {
          nextInv.push({ ...item, quantity: qty });
        }
      };

      if (grantedItem) {
        pushConsumable(grantedItem, grantedItem.quantity);
      }
      if (grantedConsumable && effect.grantConsumable) {
        pushConsumable(
          grantedConsumable,
          Math.max(1, effect.grantConsumable.quantity)
        );
      }

      if (effect.costMaterial && effect.costMaterial.quantity > 0) {
        const cm = effect.costMaterial;
        nextMaterials = nextMaterials
          .map((s) =>
            s.materialId === cm.materialId
              ? { ...s, quantity: Math.max(0, s.quantity - cm.quantity) }
              : s
          )
          .filter((s) => s.quantity > 0);
      }

      if (materialsToGrant.length > 0) {
        nextMaterials = mergeMaterialStacks(nextMaterials, materialsToGrant);
      }

      if (fixedEquipDef) {
        nextBag.push({
          instanceId: crypto.randomUUID(),
          itemId: fixedEquipDef.id,
        });
      }

      if (effect.grantRandomEquipment) {
        const rolledEq = pickRandomCraftableEquipment(
          effect.grantRandomEquipment.tier,
          { slot: effect.grantRandomEquipment.slot }
        );
        if (rolledEq) {
          nextBag.push({
            instanceId: crypto.randomUUID(),
            itemId: rolledEq.id,
          });
          if (!grantedEquipmentName) grantedEquipmentName = rolledEq.name;
        }
      }

      if (effect.transmuteBagEquipment && nextBag.length > 0) {
        const removed = nextBag.shift()!;
        const removedDef = getEquipmentDef(removed.itemId);
        const transmuted = pickRandomCraftableEquipment(
          effect.transmuteBagEquipment.targetTier,
          { excludeSlot: removedDef?.slot }
        );
        if (transmuted) {
          nextBag.push({
            instanceId: crypto.randomUUID(),
            itemId: transmuted.id,
          });
          if (!transmutedEquipmentName) transmutedEquipmentName = transmuted.name;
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
          materialsJson: nextMaterials,
          equipmentBagJson: nextBag,
        })
        .where(eq(roomMembers.id, m.id));
    }
  }

  // 2. Hero-level updates (HP %, Mana %, XP with level-up loop — ZERO permanent event stat points!)
  const nextParty = baseParty.map((h) => {
    let hp = h.hp;
    let mana = h.mana;
    const prevLevel = h.level;
    let level = h.level;
    let xp = h.xp;
    let xpToNext = h.xpToNext || getServerXpToNext(level);
    let unspentStatPoints = h.unspentStatPoints;
    const pendingSkillMilestones: number[] = [];
    let learnedClassSkillIds = resolveLearnedClassSkillIds(
      normalizeClassName(h.className),
      h.evolutionId,
      h.learnedClassSkillIds,
      h.level
    );
    let recentlyAutoLearnedSkillIds = [...(h.recentlyAutoLearnedSkillIds ?? [])];
    let pendingRandomSkillOffers = Array.isArray(h.pendingRandomSkillOffers)
      ? h.pendingRandomSkillOffers.map((o) => [...o])
      : [];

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
          h.equipment,
          getServerHeroActiveArtifact(h, members)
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
        const prog = applyLevelUpSkillProgression(
          {
            className: normalizeClassName(h.className),
            evolutionId: h.evolutionId,
            level: prevLevel,
            learnedClassSkillIds,
            recentlyAutoLearnedSkillIds,
            masterySkillIds: h.masterySkillIds,
            unlockedSkillIds: h.unlockedSkillIds,
            pendingRandomSkillOffers,
          },
          prevLevel,
          level
        );
        learnedClassSkillIds = prog.learnedClassSkillIds;
        recentlyAutoLearnedSkillIds = prog.recentlyAutoLearnedSkillIds;
        pendingRandomSkillOffers = prog.pendingRandomSkillOffers;
      }
    }

    return {
      ...h,
      level,
      xp,
      xpToNext,
      unspentStatPoints,
      learnedClassSkillIds,
      recentlyAutoLearnedSkillIds,
      pendingRandomSkillOffers,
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

  const summaryTags = summarizeEventEffect(effect, {
    recipeName: sampleGrantedRecipeName,
    exclusiveItemName: grantedExclusiveItemName,
    equipmentName: grantedEquipmentName,
    transmutedName: transmutedEquipmentName,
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

function getServerBiomeFallbackEnemy(biomeId: BiomeId): EnemyDefinition {
  const pool = BIOMES[biomeId]?.commonEncounterPools?.easy?.[0];
  const fallbackId = pool?.[0] ?? 'rato_clareira';
  return (
    getEnemyDef(fallbackId) ??
    ENEMIES_CATALOG.rato_clareira ??
    Object.values(ENEMIES_CATALOG)[0]
  );
}

function buildServerEnemyInstance(
  def: EnemyDefinition,
  opts: {
    id: string;
    position: [number, number, number];
    act: number;
    row: number;
    hpMult?: number;
    dmgMult?: number;
    isEliteNode?: boolean;
    isMiniBoss?: boolean;
    isEliteEscort?: boolean;
    customName?: string;
    customTitle?: string;
    bonusGold?: number;
    bonusXp?: number;
    xpMult?: number;
  }
): Record<string, unknown> {
  const safeRow = Math.max(1, opts.row);
  const isBoss = def.tier === 'boss';
  const isMiniBoss = Boolean(opts.isMiniBoss || def.tier === 'elite');
  const isEliteEscort = Boolean(opts.isEliteEscort && !isBoss && !isMiniBoss);
  const isElite = Boolean(!isEliteEscort && (opts.isEliteNode || isMiniBoss));
  const rowHpScale = isBoss || isMiniBoss ? 1.0 : 1 + Math.max(0, safeRow - 1) * 0.04;
  const rowDmgScale = isBoss || isMiniBoss ? 1.0 : 1 + Math.max(0, safeRow - 1) * 0.04;
  const hpMult = (opts.hpMult ?? 1) * rowHpScale;
  const dmgMult = (opts.dmgMult ?? 1) * rowDmgScale;

  const maxHp = Math.max(12, Math.round(def.maxHp * hpMult));
  const atk = Math.max(4, Math.round(def.atk * dmgMult));
  const mag = Math.max(4, Math.round(def.mag * dmgMult));
  const defStat = Math.max(2, Math.round(def.def));
  const resStat = Math.max(2, Math.round(def.res));
  const spd = Math.max(5, Math.round(def.spd));
  const rewardScale = isEliteEscort ? 0.7 : 1.0;
  const xpBase = Math.max(
    10,
    Math.round(
      def.baseXp * (1 + (opts.act - 1) * 0.25) * (opts.xpMult ?? 1) * rewardScale
    )
  );
  const goldBase = Math.max(
    5,
    Math.round(def.goldReward * (1 + (opts.act - 1) * 0.2) * rewardScale)
  );
  const safeSkills =
    Array.isArray(def.skills) && def.skills.length > 0
      ? def.skills
      : [
          {
            id: `ataque_basico_${def.id}`,
            name: 'Golpe Hostil',
            description: 'Ataque básico (1.0x ATK).',
            damageType: 'physical',
            targetMode: 'single_tactical',
            animationType: 'melee_slash',
            vfxColor: '#f87171',
            powerMultiplier: 1.0,
            cooldown: 0,
          },
        ];

  return {
    id: opts.id,
    enemyId: def.id,
    name: opts.customName ?? def.name,
    className: def.title,
    title: opts.customTitle ?? def.title,
    team: 'enemy',
    isEnemy: true,
    modelPath: resolveRenderableEnemyModelPath(def.modelFile, def.fallbackModel),
    position: opts.position,
    evolutionId: null,
    evolutionName: null,
    evolutionPassiveId: null,
    evolutionPassiveDesc: null,
    level: safeRow + (opts.act - 1) * 5 + (isBoss ? 3 : isElite ? 1 : 0),
    xp: 0,
    xpToNext: 1,
    unspentStatPoints: 0,
    allocatedStats: { vit: 0, str: 0, int: 0, fort: 0, agi: 0 },
    learnedClassSkillIds: [],
    recentlyAutoLearnedSkillIds: [],
    unlockedSkillIds: [],
    masterySkillIds: [],
    pendingRandomSkillOffers: [],
    upgradedSkillIds: [],
    pendingSkillMilestones: [],
    eventBonuses: {},
    hp: maxHp,
    maxHp,
    mana: Math.max(0, def.maxMana),
    maxMana: Math.max(0, def.maxMana),
    shield: 0,
    atk,
    mag,
    def: defStat,
    res: resStat,
    spd,
    crit: def.crit,
    xpReward: xpBase + (opts.bonusXp ?? 0),
    xpAwarded: false,
    goldReward: goldBase + (opts.bonusGold ?? 0),
    floating: Boolean(def.floating),
    isBoss,
    isElite,
    isMiniBoss,
    isEliteEscort,
    bossPhase: isBoss ? 1 : undefined,
    telegraphedAttack: null,
    tintColor: def.tintColor ?? null,
    aiTurnCount: 0,
    isCharging: false,
    tookDamageSinceLastTurn: false,
    skills: safeSkills.map((sk) => ({
      id: sk.id,
      name: sk.name,
      description: sk.description,
      manaCost: 0,
      cooldown: sk.cooldown ?? 0,
      damageType: sk.damageType,
      multiplier: sk.powerMultiplier,
      targetType: sk.targetMode,
      animationType: sk.animationType,
      vfxColor: sk.vfxColor,
    })),
    skillCooldowns: {},
    hudHeight: def.hudHeight || (isBoss ? 3.4 : 2.1),
    scale: def.scale || 1.0,
    anim: 'idle',
    motion: null,
    lastHitAt: 0,
    statuses: [],
  };
}

/**
 * Authoritatively builds a complete initial combatState on the server for ANY battle entry
 * (regular map node, Elite, Act Boss, Branching Event special combat, or Class Unlock event).
 * Guarantees non-empty valid enemies (never enemies: []), sorted turnOrder, bossPhase: 1,
 * telegraphedAttack: null, pendingCombatRewards, and unlockClassId.
 */
function buildServerInitialCombatState(opts: {
  run: RunRow;
  nodeType: MapNodeType;
  row: number;
  difficulty?: MapNodeDifficulty;
  encounterEnemyIds?: string[];
  unlockEvent?: ClassUnlockEventDefinition | null;
  specialCombat?: EventSpecialCombatSpec | null;
  pendingCombatRewards?: PendingCombatRewards | null;
}): Record<string, unknown> {
  const act = opts.run.currentAct ?? 1;
  const biomeId = resolveBiomeId(
    opts.run.currentBiome || opts.run.mapStateJson?.biomeId || opts.run.biome,
    act
  );
  const safeRow = Math.max(1, opts.row);
  const fallbackDef = getServerBiomeFallbackEnemy(biomeId);
  const enemies: Array<Record<string, unknown>> = [];

  if (opts.unlockEvent) {
    const specs = opts.unlockEvent.combatMetadata.enemies.slice(0, MAX_ARENA_ENEMIES);
    const slots = getEnemySlotPositions(specs.length);
    specs.forEach((spec, idx) => {
      const def = getEnemyDef(spec.archetypeKey);
      if (!def) {
        console.error(
          `[CombatInit] Enemy ID inválido '${spec.archetypeKey}' no evento de desbloqueio '${opts.unlockEvent!.id}'. Usando fallback '${fallbackDef.id}'.`
        );
      }
      const resolvedDef = def ?? fallbackDef;
      enemies.push(
        buildServerEnemyInstance(resolvedDef, {
          id: `enemy-unlock-${opts.unlockEvent!.unlockClassId}-${idx}-${resolvedDef.id}`,
          position: slots[idx] ?? slots[0],
          act,
          row: safeRow,
          hpMult: spec.hpMult ?? 1.15,
          dmgMult: spec.dmgMult ?? 1.12,
          isEliteNode: Boolean(spec.isMiniBoss),
          isMiniBoss: Boolean(spec.isMiniBoss),
          customName: spec.customName ?? resolvedDef.name,
          customTitle: spec.isMiniBoss
            ? `Mini-Chefe • ${opts.unlockEvent!.unlockClassName}`
            : resolvedDef.title,
          bonusGold: idx === 0 ? opts.unlockEvent!.combatMetadata.goldBonus : 0,
          xpMult: opts.unlockEvent!.combatMetadata.xpMult / 1.5,
        })
      );
    });
  } else if (opts.specialCombat) {
    const spec = opts.specialCombat;
    const isElite = spec.difficulty === 'elite';
    const rawIds = (
      spec.enemies && spec.enemies.length > 0 ? spec.enemies : [fallbackDef.id]
    ).slice(0, MAX_ARENA_ENEMIES);
    const slots = getEnemySlotPositions(rawIds.length);
    rawIds.forEach((rawId, idx) => {
      const def = getEnemyDef(rawId);
      if (!def) {
        console.error(
          `[CombatInit] Enemy ID inválido '${rawId}' no combate especial '${spec.title}'. Usando fallback '${fallbackDef.id}'.`
        );
      }
      const resolvedDef = def ?? fallbackDef;
      enemies.push(
        buildServerEnemyInstance(resolvedDef, {
          id: `enemy-special-${idx}-${resolvedDef.id}`,
          position: slots[idx] ?? slots[0],
          act,
          row: safeRow,
          hpMult: isElite ? 1.25 : 1.1,
          dmgMult: isElite ? 1.14 : 1.06,
          isEliteNode: isElite && idx === 0,
          isMiniBoss: isElite && idx === 0,
          customName:
            idx === 0 && rawIds.length === 1 ? spec.title : resolvedDef.name,
          customTitle: isElite ? `Elite • ${spec.title}` : spec.title,
          bonusGold: idx === 0 ? spec.bonusGold : 0,
          bonusXp: idx === 0 ? spec.bonusXp : 0,
        })
      );
    });
  } else if (opts.nodeType === 'boss' || opts.difficulty === 'boss') {
    const bossDef =
      (opts.encounterEnemyIds?.[0] ? getEnemyDef(opts.encounterEnemyIds[0]) : undefined) ??
      getBiomeBoss(biomeId);
    enemies.push(
      buildServerEnemyInstance(bossDef, {
        id: `enemy-act${act}-${biomeId}-boss-${bossDef.id}`,
        position: getEnemySlotPositions(1)[0],
        act,
        row: safeRow,
        hpMult: 1.0,
        dmgMult: 1.0,
      })
    );
  } else {
    const isElite = opts.nodeType === 'elite' || opts.difficulty === 'elite';
    const isHard = opts.difficulty === 'hard';
    let ids = (opts.encounterEnemyIds ?? []).slice(
      0,
      isElite ? MAX_ARENA_ENEMIES : 3
    );
    if (isElite && ids.length < 3) {
      const preferredMb =
        ids[0] && BIOMES[biomeId].miniBossIds.includes(ids[0])
          ? ids[0]
          : undefined;
      ids = generateEliteEncounter(biomeId, act, Math.random, preferredMb)
        .enemyIds;
    } else if (!isElite && ids.length === 0) {
      const pool = isHard
        ? BIOMES[biomeId].commonEncounterPools.hard
        : BIOMES[biomeId].commonEncounterPools.easy;
      ids = (pool[0] ?? [fallbackDef.id]).slice(0, 3);
    }
    const slots = getEnemySlotPositions(ids.length);
    const counts = new Map<string, number>();
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
    const seen = new Map<string, number>();

    ids.forEach((rawId, idx) => {
      const def = getEnemyDef(rawId);
      if (!def) {
        console.error(
          `[CombatInit] Enemy ID inválido '${rawId}' no bioma '${biomeId}'. Usando fallback '${fallbackDef.id}'.`
        );
      }
      const resolvedDef = def ?? fallbackDef;
      const totalOfType = counts.get(rawId) ?? 1;
      const nextNum = (seen.get(rawId) ?? 0) + 1;
      seen.set(rawId, nextNum);

      const isMiniBossUnit = isElite && (idx === 0 || resolvedDef.tier === 'elite');
      const isEscortUnit = isElite && !isMiniBossUnit;
      const eliteBalance = isElite
        ? getEliteBalanceMultipliers(ids.length, resolvedDef.id, isMiniBossUnit)
        : null;

      enemies.push(
        buildServerEnemyInstance(resolvedDef, {
          id: isElite
            ? `enemy-a${act}-r${safeRow}-elite-${idx}-${resolvedDef.id}`
            : `enemy-a${act}-r${safeRow}-${idx}-${resolvedDef.id}`,
          position: slots[idx] ?? slots[0],
          act,
          row: safeRow,
          hpMult: eliteBalance
            ? eliteBalance.hpMult
            : isHard
            ? 1.12
            : 1.0,
          dmgMult: eliteBalance
            ? eliteBalance.dmgMult
            : isHard
            ? 1.1
            : 1.0,
          isEliteNode: isMiniBossUnit,
          isMiniBoss: isMiniBossUnit,
          isEliteEscort: isEscortUnit,
          customName:
            totalOfType > 1
              ? `${resolvedDef.name}${formatDuplicateEnemySuffix(nextNum)}`
              : resolvedDef.name,
        })
      );
    });
  }

  // Final hard safety net: NEVER allow enemies: []
  if (enemies.length === 0) {
    enemies.push(
      buildServerEnemyInstance(fallbackDef, {
        id: `enemy-fallback-0-${fallbackDef.id}`,
        position: getEnemySlotPositions(1)[0],
        act,
        row: safeRow,
      })
    );
  }

  // Build authoritative initiativeOrder sorted by SPD (matching client ally IDs!)
  const party = opts.run.statsJson.party ?? [];
  const participants: Array<{ id: string; spd: number; isAlly: boolean }> = [];
  party.slice(0, 4).forEach((member, idx) => {
    if (member.hp > 0) {
      participants.push({
        id: idx === 0 ? 'ally-main' : `ally-member-${idx}`,
        spd: member.spd ?? 10,
        isAlly: true,
      });
    }
  });
  for (const e of enemies) {
    participants.push({
      id: String(e.id),
      spd: Number(e.spd ?? 10),
      isAlly: false,
    });
  }
  participants.sort((a, b) => {
    if (b.spd !== a.spd) return b.spd - a.spd;
    return a.isAlly === b.isAlly ? 0 : a.isAlly ? -1 : 1;
  });

  const initiativeOrder = participants.map((p) => p.id);
  const activeCombatantId = initiativeOrder[0] ?? String(enemies[0].id);
  const firstIsEnemy = participants[0] ? !participants[0].isAlly : false;

  return {
    enemies,
    initiativeOrder,
    turnOrder: initiativeOrder,
    currentTurnIndex: 0,
    activeTurnIndex: 0,
    activeCombatantId,
    phase: firstIsEnemy ? 'ENEMY_TURN' : 'PLAYER_TURN',
    roundNumber: 1,
    battleOutcome: 'NONE',
    bossPhase: 1,
    bossChargingWarning: null,
    pendingCombatRewards: opts.pendingCombatRewards ?? null,
    unlockClassId:
      opts.unlockEvent?.unlockClassId ??
      opts.pendingCombatRewards?.unlockClassId ??
      null,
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

function getServerHeroActiveArtifact(
  hero: Pick<PartyMemberState, 'ownerPlayerId'>,
  members: Array<Pick<RoomMemberRow, 'playerId' | 'relicsJson'>>
): RelicDTO | null {
  if (!hero.ownerPlayerId) return null;
  const owner = members.find((m) => m.playerId === hero.ownerPlayerId);
  return owner ? getActiveArtifactFromList(owner.relicsJson) : null;
}

function applyXpToHero(
  hero: PartyMemberState,
  xpGain: number,
  activeArtifact?: RelicDTO | null
): PartyMemberState {
  if (xpGain <= 0) return hero;
  const prevLevel = hero.level;
  let level = hero.level;
  let xp = hero.xp + xpGain;
  let xpToNext = hero.xpToNext || getServerXpToNext(level);
  let unspentStatPoints = hero.unspentStatPoints;
  let gainedLevels = 0;

  while (xp >= xpToNext) {
    xp -= xpToNext;
    level += 1;
    gainedLevels += 1;
    unspentStatPoints += 3;
    xpToNext = getServerXpToNext(level);
  }

  const className = normalizeClassName(hero.className);
  const prog =
    gainedLevels > 0
      ? applyLevelUpSkillProgression(
          {
            className,
            evolutionId: hero.evolutionId,
            level: prevLevel,
            learnedClassSkillIds: hero.learnedClassSkillIds,
            recentlyAutoLearnedSkillIds: hero.recentlyAutoLearnedSkillIds,
            masterySkillIds: hero.masterySkillIds,
            unlockedSkillIds: hero.unlockedSkillIds,
            pendingRandomSkillOffers: hero.pendingRandomSkillOffers,
          },
          prevLevel,
          level
        )
      : {
          learnedClassSkillIds: resolveLearnedClassSkillIds(
            className,
            hero.evolutionId,
            hero.learnedClassSkillIds,
            level
          ),
          recentlyAutoLearnedSkillIds: [...(hero.recentlyAutoLearnedSkillIds ?? [])],
          pendingRandomSkillOffers: Array.isArray(hero.pendingRandomSkillOffers)
            ? hero.pendingRandomSkillOffers.map((o) => [...o])
            : [],
        };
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
    hero.equipment,
    activeArtifact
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
    learnedClassSkillIds: prog.learnedClassSkillIds,
    recentlyAutoLearnedSkillIds: prog.recentlyAutoLearnedSkillIds,
    pendingRandomSkillOffers: prog.pendingRandomSkillOffers,
    pendingSkillMilestones: [],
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

const randomSkillPickSchema = z.object({
  heroId: z.string().min(1),
  chosenSkillId: z.string().min(1),
  replaceMasterySkillId: z.string().min(1).optional(),
});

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
  randomSkillPicks: z.array(randomSkillPickSchema).optional(),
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
    action: z.literal('buy_shop_offer'),
    offerId: z.string().min(1),
    replaceExistingArtifact: z.boolean().optional(),
  }),
  z.object({
    action: z.literal('shop_buy_relic'),
    relicId: z.string().min(1),
    price: z.number().int().min(0),
    replaceExisting: z.boolean().optional(),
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
      combatVictory
        ? prevSync.unlockClassId ?? prevSync.pendingCombatRewards?.unlockClassId ?? null
        : null;
    const pendingVictoryRewards = combatVictory
      ? prevSync.pendingCombatRewards ?? null
      : null;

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
            pendingCombatRewards: null,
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
            combatVictory ||
            nextSync.screenPhase === 'defeat' ||
            nextSync.screenPhase === 'victory' ||
            nextSync.screenPhase === 'levelup' ||
            nextSync.screenPhase === 'area_cleared' ||
            nextSync.screenPhase === 'campaign_victory'
              ? {}
              : (runPatch?.nextCombatModifiersJson as RunRow['nextCombatModifiersJson']) ??
                run.nextCombatModifiersJson,
          mapStateJson: nextMap,
          updatedAt: new Date(),
        })
        .where(eq(runs.id, run.id))
        .returning();

      if (savedRun) updatedRun = savedRun;
    }

    // 6. Grant Special Combat Victory Equipment & Deferred Exclusive Item ONLY after actual combat victory!
    let finalMembers = updatedMembers;
    const grantVictoryEqSpec = combatVictory
      ? prevSync.pendingSpecialCombat?.grantRandomEquipmentOnVictory ??
        pendingVictoryRewards?.grantRandomEquipmentOnVictory ??
        null
      : null;
    const deferredExclusiveId = combatVictory
      ? pendingVictoryRewards?.grantExclusiveItemId ?? null
      : null;

    if (grantVictoryEqSpec || (deferredExclusiveId && getEquipmentDef(deferredExclusiveId))) {
      for (const m of updatedMembers) {
        const nextBag: EquipmentInstance[] = [...(m.equipmentBagJson ?? [])];
        if (grantVictoryEqSpec) {
          const rolled = pickRandomCraftableEquipment(grantVictoryEqSpec.tier, {
            slot: grantVictoryEqSpec.slot,
          });
          if (rolled) {
            nextBag.push({
              instanceId: crypto.randomUUID(),
              itemId: rolled.id,
            });
          }
        }
        if (deferredExclusiveId && getEquipmentDef(deferredExclusiveId)) {
          nextBag.push({
            instanceId: crypto.randomUUID(),
            itemId: deferredExclusiveId,
          });
        }
        await db
          .update(roomMembers)
          .set({
            equipmentBagJson: nextBag,
          })
          .where(eq(roomMembers.id, m.id));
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
      const resolveHeroIndex = (
        heroSlot?: number,
        heroId?: string
      ): number => {
        if (typeof heroSlot === 'number') {
          const bySlot = party.findIndex((h) => h.slot === heroSlot);
          if (bySlot !== -1) return bySlot;
          if (heroSlot >= 0 && heroSlot < party.length) return heroSlot;
          return -1;
        }
        if (heroId) {
          if (heroId === 'ally-main') return 0;
          const m = /^(?:ally-(?:member-)?)?(\d+)$/.exec(heroId);
          if (m) {
            const slotNum = Number(m[1]);
            const bySlot = party.findIndex((h) => h.slot === slotNum);
            if (bySlot !== -1) return bySlot;
            if (slotNum >= 0 && slotNum < party.length) return slotNum;
          }
        }
        return -1;
      };

      const checkHeroOwner = (hero: PartyMemberState): boolean => {
        if (hero.ownerPlayerId) return hero.ownerPlayerId === authUser.id;
        return room.hostPlayerId === authUser.id;
      };

      const touchedIndices = new Set<number>();

      // 1) Process Level 5+ Global Random Skill Picks FIRST (so skip_for_stat_point +1 can be spent in the same request!)
      if (parsed.data.randomSkillPicks && parsed.data.randomSkillPicks.length > 0) {
        for (const pick of parsed.data.randomSkillPicks) {
          const pickIdx = resolveHeroIndex(undefined, pick.heroId);
          if (pickIdx < 0 || pickIdx >= party.length) {
            res.status(404).json({
              error: `Herói '${pick.heroId}' não encontrado na party.`,
            });
            return;
          }
          const targetHero = party[pickIdx];
          if (!checkHeroOwner(targetHero)) {
            res.status(403).json({
              code: 'NOT_HERO_OWNER',
              error:
                'Você não pode alterar os atributos ou habilidades de heróis de outro jogador.',
            });
            return;
          }

          const offers = Array.isArray(targetHero.pendingRandomSkillOffers)
            ? targetHero.pendingRandomSkillOffers.map((o) => [...o])
            : [];
          if (offers.length === 0) {
            res.status(400).json({
              error: `O herói ${targetHero.name} não possui ofertas de habilidades aleatórias pendentes.`,
            });
            return;
          }

          const currentOffer = offers[0] ?? [];
          const className = normalizeClassName(targetHero.className);
          const learnedClassSkillIds = resolveLearnedClassSkillIds(
            className,
            targetHero.evolutionId,
            targetHero.learnedClassSkillIds,
            targetHero.level
          );
          const nextMasteryIds = Array.from(
            new Set([
              ...(targetHero.masterySkillIds ?? []),
              ...(targetHero.unlockedSkillIds ?? []),
            ])
          );
          let nextUnspentStatPoints = targetHero.unspentStatPoints;

          if (pick.chosenSkillId === 'skip_for_stat_point') {
            offers.shift();
            nextUnspentStatPoints += 1;
          } else {
            if (!currentOffer.includes(pick.chosenSkillId)) {
              res.status(400).json({
                error: `A habilidade '${pick.chosenSkillId}' não está entre as 3 opções sorteadas atualmente para ${targetHero.name}.`,
              });
              return;
            }
            const poolEntry = findGlobalRandomSkillById(pick.chosenSkillId);
            if (!poolEntry) {
              res.status(400).json({
                error: `Habilidade '${pick.chosenSkillId}' inválida no pool global.`,
              });
              return;
            }
            if (
              nextMasteryIds.includes(poolEntry.id) ||
              learnedClassSkillIds.includes(poolEntry.id)
            ) {
              res.status(400).json({
                error: `O herói ${targetHero.name} já possui a habilidade ${poolEntry.name}.`,
              });
              return;
            }

            if (nextMasteryIds.length >= MAX_MASTERY_SKILLS) {
              if (!pick.replaceMasterySkillId) {
                res.status(400).json({
                  error: `O herói ${targetHero.name} já atingiu o limite de ${MAX_MASTERY_SKILLS} habilidades extras. Selecione qual habilidade substituir.`,
                });
                return;
              }
              const replaceIdx = nextMasteryIds.indexOf(
                pick.replaceMasterySkillId
              );
              if (replaceIdx === -1) {
                res.status(400).json({
                  error: `Habilidade a substituir '${pick.replaceMasterySkillId}' não encontrada nas habilidades extras de ${targetHero.name}.`,
                });
                return;
              }
              nextMasteryIds[replaceIdx] = poolEntry.id;
            } else {
              nextMasteryIds.push(poolEntry.id);
            }
            offers.shift();
          }

          party[pickIdx] = {
            ...targetHero,
            unspentStatPoints: nextUnspentStatPoints,
            learnedClassSkillIds,
            masterySkillIds: nextMasteryIds,
            unlockedSkillIds: [...nextMasteryIds],
            pendingRandomSkillOffers: offers,
            pendingSkillMilestones: [],
          };
          touchedIndices.add(pickIdx);
        }
      }

      // 2) Process stat allocations (if statDeltas / statKey provided)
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

      if (
        totalSpent > 0 ||
        typeof parsed.data.heroSlot === 'number' ||
        parsed.data.heroId
      ) {
        const targetIdx = resolveHeroIndex(
          parsed.data.heroSlot,
          parsed.data.heroId
        );
        if (targetIdx < 0 || targetIdx >= party.length) {
          res.status(404).json({ error: 'Herói não encontrado na party.' });
          return;
        }

        const hero = party[targetIdx];
        if (!checkHeroOwner(hero)) {
          res.status(403).json({
            code: 'NOT_HERO_OWNER',
            error:
              'Você não pode alterar os atributos ou habilidades de heróis de outro jogador.',
          });
          return;
        }

        if (totalSpent > hero.unspentStatPoints) {
          res.status(400).json({
            error: `Pontos insuficientes (disponíveis: ${hero.unspentStatPoints}, solicitados: ${totalSpent}).`,
          });
          return;
        }

        if (totalSpent > 0) {
          const prevAlloc: AllocatedStats = {
            vit: hero.allocatedStats?.vit ?? 0,
            str: hero.allocatedStats?.str ?? 0,
            int: hero.allocatedStats?.int ?? 0,
            fort: hero.allocatedStats?.fort ?? 0,
            agi: hero.allocatedStats?.agi ?? 0,
          };
          const nextAlloc: AllocatedStats = {
            vit: prevAlloc.vit + deltas.vit,
            str: prevAlloc.str + deltas.str,
            int: prevAlloc.int + deltas.int,
            fort: prevAlloc.fort + deltas.fort,
            agi: prevAlloc.agi + deltas.agi,
          };

          const heroActiveArtifact = getServerHeroActiveArtifact(hero, members);
          const className = normalizeClassName(hero.className);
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
            hero.equipment,
            heroActiveArtifact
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
            hero.equipment,
            heroActiveArtifact
          );

          const hpGain = Math.max(0, nextComputed.maxHp - prevComputed.maxHp);
          const manaGain = Math.max(
            0,
            nextComputed.maxMana - prevComputed.maxMana
          );

          party[targetIdx] = {
            ...hero,
            unspentStatPoints: hero.unspentStatPoints - totalSpent,
            allocatedStats: nextAlloc,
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
          touchedIndices.add(targetIdx);
        }
      }

      if (touchedIndices.size === 0) {
        res.status(400).json({
          error: 'Nenhuma alteração de atributo ou habilidade foi enviada.',
        });
        return;
      }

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
          const matchedPartyIdx = party.findIndex((p, pIdx) =>
            typeof a.slot === 'number' ? a.slot === p.slot : pIdx === idx
          );
          if (matchedPartyIdx === -1 || !touchedIndices.has(matchedPartyIdx)) {
            return a;
          }
          const updatedHero = party[matchedPartyIdx];
          return {
            ...a,
            unspentStatPoints: updatedHero.unspentStatPoints,
            allocatedStats: updatedHero.allocatedStats,
            learnedClassSkillIds: updatedHero.learnedClassSkillIds,
            recentlyAutoLearnedSkillIds: updatedHero.recentlyAutoLearnedSkillIds,
            unlockedSkillIds: updatedHero.unlockedSkillIds,
            masterySkillIds: updatedHero.masterySkillIds,
            pendingRandomSkillOffers: updatedHero.pendingRandomSkillOffers,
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
          materials: votingMember?.materialsJson ?? [],
          inventory: votingMember?.inventoryJson ?? [],
          equipmentBag: votingMember?.equipmentBagJson ?? [],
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
            const initialCombat = buildServerInitialCombatState({
              run: updatedRun,
              nodeType: targetNode.type,
              row: targetNode.row,
              difficulty: inferNodeDifficulty(targetNode),
              encounterEnemyIds: targetNode.encounterEnemyIds,
            });
            nextSync = {
              ...nextSync,
              screenPhase: 'battle',
              combatState: initialCombat,
              activeEvent: null,
              activeEventState: null,
              pendingSpecialCombat: null,
              pendingCombatRewards: null,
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
            const currentBiomeId = resolveBiomeId(
              updatedRun.currentBiome ||
                updatedRun.mapStateJson?.biomeId ||
                updatedRun.biome,
              updatedRun.currentAct ?? 1
            );
            const directed = pickNextEvent({
              act: updatedRun.currentAct ?? 1,
              row: targetNode.row,
              currentBiome: currentBiomeId,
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
            const shopAct = updatedRun.currentAct ?? 1;
            const shopBiome = resolveBiomeId(
              updatedRun.currentBiome ||
                updatedRun.mapStateJson?.biomeId ||
                updatedRun.biome,
              shopAct
            );
            const stockByPlayer: Record<
              string,
              ReturnType<typeof generatePlayerShopStock>
            > = {};
            for (const m of members) {
              const knownRecipes = await getDiscoveredRecipesForPlayer(
                m.playerId
              );
              const currentArt = getActiveArtifactFromList(m.relicsJson);
              stockByPlayer[m.playerId] = generatePlayerShopStock({
                act: shopAct,
                biome: shopBiome,
                knownRecipeIds: knownRecipes,
                currentArtifactId: currentArt?.id ?? null,
              });
            }
            nextSync = {
              ...nextSync,
              screenPhase: 'shop',
              combatState: null,
              activeEvent: null,
              activeNodeId: targetNode.id,
              activeNodeType: 'shop',
              shopState: {
                nodeId: targetNode.id,
                stockByPlayer,
              },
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

              const pendingCombat = finalEffect?.triggerSpecialCombat ?? null;
              // CRITICAL: If this dialogue triggers a special combat, DO NOT award combat-victory
              // rewards (exclusive item / bonus gold / bonus xp / relic) before the battle is won!
              const deferredRewards: PendingCombatRewards | null = pendingCombat
                ? {
                    bonusGold: pendingCombat.bonusGold,
                    bonusXp: pendingCombat.bonusXp,
                    grantRandomEquipmentOnVictory:
                      pendingCombat.grantRandomEquipmentOnVictory,
                    grantExclusiveItemId: finalEffect?.grantExclusiveItemId ?? null,
                  }
                : null;
              const preCombatEffect: EventEffect | undefined =
                pendingCombat && finalEffect
                  ? {
                      ...finalEffect,
                      grantExclusiveItemId: undefined,
                      goldDelta:
                        (finalEffect.goldDelta ?? 0) > 0
                          ? undefined
                          : finalEffect.goldDelta,
                      xpDelta: undefined,
                    }
                  : finalEffect;

              let finalTags: string[] = [];
              const freshMembers = await db
                .select()
                .from(roomMembers)
                .where(eq(roomMembers.roomId, room.id))
                .orderBy(asc(roomMembers.joinedAt));

              const applied = await applyBranchingEventEffectToRoom(
                preCombatEffect,
                workRun,
                freshMembers
              );
              finalTags = applied.summaryTags;
              if (pendingCombat) {
                finalTags.push(`⚔ Combate Especial: ${pendingCombat.title}`);
                if (deferredRewards?.grantExclusiveItemId) {
                  finalTags.push('🎁 Item Exclusivo ao vencer o combate');
                }
              }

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
                pendingCombatRewards: deferredRewards,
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

            const unlockPendingRewards: PendingCombatRewards = {
              bonusGold: unlockEv.combatMetadata.goldBonus,
              unlockClassId: unlockEv.unlockClassId,
              unlockEventId: unlockEv.id,
            };
            const curRow =
              updatedRun.mapStateJson?.nodes.find(
                (n) => n.id === updatedRun.mapStateJson?.currentNodeId
              )?.row ?? Math.max(1, updatedRun.currentStage - 1);
            const initialUnlockCombat = buildServerInitialCombatState({
              run: updatedRun,
              nodeType: 'elite',
              row: curRow,
              difficulty: 'elite',
              unlockEvent: unlockEv,
              pendingCombatRewards: unlockPendingRewards,
            });

            nextSync = {
              ...nextSync,
              screenPhase: 'battle',
              combatState: initialUnlockCombat,
              activeEvent: null,
              activeEventState: null,
              pendingSpecialCombat: null,
              pendingCombatRewards: unlockPendingRewards,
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

          // Apply event HP/Mana deltas (NO permanent stat buffs from events!)
          const nextParty = (run.statsJson.party ?? []).map((h) => ({
            ...h,
            hp: Math.max(1, Math.min(h.maxHp, h.hp + (resolution.hpDelta ?? 0))),
            mana: Math.max(
              0,
              Math.min(h.maxMana, h.mana + (resolution.manaDelta ?? 0))
            ),
          }));

          if (
            (resolution.goldDelta && resolution.goldDelta !== 0) ||
            (resolution.addItems && resolution.addItems.length > 0) ||
            (resolution.grantMaterials && resolution.grantMaterials.length > 0) ||
            resolution.grantRandomEquipment ||
            resolution.grantRecipeId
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
              const nextMaterials: MaterialStack[] =
                resolution.grantMaterials && resolution.grantMaterials.length > 0
                  ? mergeMaterialStacks(
                      m.materialsJson ?? [],
                      resolution.grantMaterials
                    )
                  : m.materialsJson ?? [];
              const nextBag: EquipmentInstance[] = [...(m.equipmentBagJson ?? [])];
              if (resolution.grantRandomEquipment) {
                const rolled = pickRandomCraftableEquipment(
                  resolution.grantRandomEquipment.tier,
                  { slot: resolution.grantRandomEquipment.slot }
                );
                if (rolled) {
                  nextBag.push({
                    instanceId: crypto.randomUUID(),
                    itemId: rolled.id,
                  });
                }
              }
              if (resolution.grantRecipeId) {
                await unlockRecipeForPlayer(m.playerId, resolution.grantRecipeId);
              }
              await db
                .update(roomMembers)
                .set({
                  gold: Math.max(0, m.gold + (resolution.goldDelta ?? 0)),
                  inventoryJson: nextInv,
                  materialsJson: nextMaterials,
                  equipmentBagJson: nextBag,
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
      (topic === 'act_branch' ||
        topic === 'area_advance' ||
        topic === 'event_choice' ||
        (topic === 'map_node' && nextSync.screenPhase === 'battle'));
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
    let discoveredRecipeIdsResponse: string[] | undefined;

    if (body.action === 'buy_shop_offer') {
      const shopState = nextSync.shopState;
      const myOffers = shopState?.stockByPlayer?.[authUser.id];
      if (!shopState || !Array.isArray(myOffers)) {
        res.status(409).json({
          error: 'O estoque pessoal desta loja não está disponível.',
        });
        return;
      }

      const offerIdx = myOffers.findIndex((o) => o.offerId === body.offerId);
      if (offerIdx === -1) {
        res.status(404).json({
          error: 'Oferta não encontrada na sua vitrine pessoal da loja.',
        });
        return;
      }

      const offer = myOffers[offerIdx];
      if (offer.purchased) {
        res.status(409).json({ error: 'Esta oferta já foi comprada.' });
        return;
      }

      if (member.gold < offer.price) {
        res
          .status(400)
          .json({ error: 'Ouro insuficiente para comprar esta oferta.' });
        return;
      }

      // Pre-validate item definitions & 1-artifact rule before mutating DB
      if (offer.kind === 'equipment') {
        const eqDef = getEquipmentDef(offer.itemId);
        if (!eqDef || !eqDef.isCraftable || eqDef.rarity === 'exclusive') {
          res.status(400).json({ error: 'Equipamento inválido para venda na loja.' });
          return;
        }
      } else if (offer.kind === 'material') {
        if (!getMaterialDef(offer.itemId)) {
          res.status(400).json({ error: 'Material inválido para venda na loja.' });
          return;
        }
      } else if (offer.kind === 'recipe') {
        if (!getRecipeDef(offer.itemId)) {
          res.status(400).json({ error: 'Receita inválida para venda na loja.' });
          return;
        }
        await seedCraftingRecipes();
      } else if (offer.kind === 'artifact') {
        const relicDef = RELICS_CATALOG.find((r) => r.id === offer.itemId);
        if (!relicDef) {
          res.status(404).json({ error: 'Artefato não encontrado no catálogo.' });
          return;
        }
        const currentArtifact = getActiveArtifactFromList(member.relicsJson);
        if (currentArtifact && currentArtifact.id === relicDef.id) {
          res.status(409).json({
            code: 'ARTIFACT_ALREADY_EQUIPPED',
            error: 'Você já possui este artefato equipado.',
          });
          return;
        }
        if (
          currentArtifact &&
          (member.relicsJson?.length ?? 0) >= MAX_ARTIFACTS_PER_PLAYER &&
          body.replaceExistingArtifact !== true
        ) {
          res.status(409).json({
            code: 'ARTIFACT_REPLACEMENT_REQUIRED',
            requiresConfirmation: true,
            currentArtifactId: currentArtifact.id,
            error:
              'Você já tem um artefato equipado. Confirme a substituição para continuar.',
          });
          return;
        }
      }

      // Mark offer purchased in player's personal stock
      const nextPlayerOffers = myOffers.map((o, idx) =>
        idx === offerIdx ? { ...o, purchased: true } : o
      );
      nextSync = {
        ...nextSync,
        shopState: {
          ...shopState,
          stockByPlayer: {
            ...shopState.stockByPlayer,
            [authUser.id]: nextPlayerOffers,
          },
        },
      };

      // Atomic transaction: deduct gold, deliver item/material/recipe/artifact, update run if artifact
      await db.transaction(async (tx) => {
        if (offer.kind === 'equipment') {
          const nextBag: EquipmentInstance[] = [
            ...(member.equipmentBagJson ?? []),
            { instanceId: crypto.randomUUID(), itemId: offer.itemId },
          ];
          await tx
            .update(roomMembers)
            .set({
              gold: member.gold - offer.price,
              equipmentBagJson: nextBag,
            })
            .where(eq(roomMembers.id, member.id));
        } else if (offer.kind === 'material') {
          const nextMaterials = mergeMaterialStacks(
            member.materialsJson ?? [],
            [{ materialId: offer.itemId, quantity: Math.max(1, offer.quantity) }]
          );
          await tx
            .update(roomMembers)
            .set({
              gold: member.gold - offer.price,
              materialsJson: nextMaterials,
            })
            .where(eq(roomMembers.id, member.id));
        } else if (offer.kind === 'recipe') {
          await tx
            .update(roomMembers)
            .set({
              gold: member.gold - offer.price,
            })
            .where(eq(roomMembers.id, member.id));
          await tx
            .insert(playerDiscoveredRecipes)
            .values({
              playerId: authUser.id,
              recipeId: offer.itemId,
            })
            .onConflictDoNothing();
        } else if (offer.kind === 'artifact') {
          const relicDef = RELICS_CATALOG.find((r) => r.id === offer.itemId)!;
          const nextRelicsList: RelicDTO[] = [relicDef];
          const party = (run.statsJson.party ?? []).map((hero) => {
            const isOwner = hero.ownerPlayerId
              ? hero.ownerPlayerId === authUser.id
              : room.hostPlayerId === authUser.id;
            if (!isOwner) return hero;

            const computed = recalculateServerHeroStats(
              normalizeClassName(hero.className),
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
              hero.evolutionId,
              hero.equipment,
              relicDef
            );
            const hpGain = Math.max(0, computed.maxHp - hero.maxHp);
            const manaGain = Math.max(0, computed.maxMana - hero.maxMana);
            return {
              ...hero,
              hp:
                hero.hp > 0
                  ? Math.max(1, Math.min(computed.maxHp, hero.hp + hpGain))
                  : 0,
              maxHp: computed.maxHp,
              mana: Math.max(0, Math.min(computed.maxMana, hero.mana + manaGain)),
              maxMana: computed.maxMana,
              atk: computed.atk,
              mag: computed.mag,
              def: computed.def,
              res: computed.res,
              spd: computed.spd,
              crit: computed.crit,
            };
          });
          const leader = party[0];

          await tx
            .update(roomMembers)
            .set({
              gold: member.gold - offer.price,
              relicsJson: nextRelicsList,
            })
            .where(eq(roomMembers.id, member.id));

          const [savedRun] = await tx
            .update(runs)
            .set({
              hp: leader?.hp ?? run.hp,
              maxHp: leader?.maxHp ?? run.maxHp,
              mana: leader?.mana ?? run.mana,
              maxMana: leader?.maxMana ?? run.maxMana,
              statsJson: {
                ...run.statsJson,
                atk: leader?.atk ?? run.statsJson.atk,
                mag: leader?.mag ?? run.statsJson.mag,
                def: leader?.def ?? run.statsJson.def,
                res: leader?.res ?? run.statsJson.res,
                spd: leader?.spd ?? run.statsJson.spd,
                crit: leader?.crit ?? run.statsJson.crit,
                party,
              },
              updatedAt: new Date(),
            })
            .where(eq(runs.id, run.id))
            .returning();
          if (savedRun) updatedRun = savedRun;
        }
      });

      if (offer.kind === 'recipe') {
        discoveredRecipeIdsResponse = await getDiscoveredRecipesForPlayer(
          authUser.id
        );
      }
    } else if (body.action === 'shop_buy_consumable') {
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
      const relicDef = RELICS_CATALOG.find((r) => r.id === body.relicId);
      if (!relicDef) {
        res.status(404).json({ error: 'Artefato não encontrado no catálogo.' });
        return;
      }

      const currentArtifact = getActiveArtifactFromList(member.relicsJson);
      if (currentArtifact && currentArtifact.id === relicDef.id) {
        res.status(409).json({
          code: 'ARTIFACT_ALREADY_EQUIPPED',
          error: 'Você já possui este artefato equipado.',
        });
        return;
      }

      if (member.gold < body.price) {
        res
          .status(400)
          .json({ error: 'Ouro insuficiente para comprar este artefato.' });
        return;
      }

      if (
        currentArtifact &&
        (member.relicsJson?.length ?? 0) >= MAX_ARTIFACTS_PER_PLAYER &&
        body.replaceExisting !== true
      ) {
        res.status(409).json({
          code: 'ARTIFACT_REPLACEMENT_REQUIRED',
          requiresConfirmation: true,
          currentArtifactId: currentArtifact.id,
          error:
            'Você já tem um artefato equipado. Confirme a substituição para continuar.',
        });
        return;
      }

      // Replace relics_json strictly with [relicDef] (max 1 artifact per player)
      const nextRelicsList: RelicDTO[] = [relicDef];

      // Deterministically recalculate ONLY the buyer's own heroes (zero leakage to other players!)
      const party = (run.statsJson.party ?? []).map((hero) => {
        const isOwner = hero.ownerPlayerId
          ? hero.ownerPlayerId === authUser.id
          : room.hostPlayerId === authUser.id;
        if (!isOwner) return hero;

        const computed = recalculateServerHeroStats(
          normalizeClassName(hero.className),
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
          hero.evolutionId,
          hero.equipment,
          relicDef
        );

        const hpGain = Math.max(0, computed.maxHp - hero.maxHp);
        const manaGain = Math.max(0, computed.maxMana - hero.maxMana);
        const nextHp =
          hero.hp > 0
            ? Math.max(1, Math.min(computed.maxHp, hero.hp + hpGain))
            : 0;
        const nextMana = Math.max(
          0,
          Math.min(computed.maxMana, hero.mana + manaGain)
        );

        return {
          ...hero,
          hp: nextHp,
          maxHp: computed.maxHp,
          mana: nextMana,
          maxMana: computed.maxMana,
          atk: computed.atk,
          mag: computed.mag,
          def: computed.def,
          res: computed.res,
          spd: computed.spd,
          crit: computed.crit,
        };
      });

      const leader = party[0];

      await db
        .update(roomMembers)
        .set({
          gold: member.gold - body.price,
          relicsJson: nextRelicsList,
        })
        .where(eq(roomMembers.id, member.id));

      const [savedRun] = await db
        .update(runs)
        .set({
          hp: leader?.hp ?? run.hp,
          maxHp: leader?.maxHp ?? run.maxHp,
          mana: leader?.mana ?? run.mana,
          maxMana: leader?.maxMana ?? run.maxMana,
          statsJson: {
            ...run.statsJson,
            atk: leader?.atk ?? run.statsJson.atk,
            mag: leader?.mag ?? run.statsJson.mag,
            def: leader?.def ?? run.statsJson.def,
            res: leader?.res ?? run.statsJson.res,
            spd: leader?.spd ?? run.statsJson.spd,
            crit: leader?.crit ?? run.statsJson.crit,
            party,
          },
          updatedAt: new Date(),
        })
        .where(eq(runs.id, run.id))
        .returning();
      if (savedRun) updatedRun = savedRun;

      // Mirror updated stats into syncState.combatState.allies if present
      if (
        nextSync?.combatState &&
        Array.isArray((nextSync.combatState as { allies?: unknown[] }).allies)
      ) {
        const cs = nextSync.combatState as Record<string, unknown> & {
          allies: Array<Record<string, unknown>>;
        };
        const patchedAllies = cs.allies.map((a, idx) => {
          const matched = party.find((p, pIdx) =>
            typeof a.slot === 'number' ? a.slot === p.slot : pIdx === idx
          );
          if (!matched) return a;
          const isOwner = matched.ownerPlayerId
            ? matched.ownerPlayerId === authUser.id
            : room.hostPlayerId === authUser.id;
          if (!isOwner) return a;
          return {
            ...a,
            hp: matched.hp,
            maxHp: matched.maxHp,
            mana: matched.mana,
            maxMana: matched.maxMana,
            atk: matched.atk,
            mag: matched.mag,
            def: matched.def,
            res: matched.res,
            spd: matched.spd,
            crit: matched.crit,
          };
        });
        nextSync = {
          ...nextSync,
          combatState: {
            ...cs,
            allies: patchedAllies,
          },
        };
      }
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
        return applyXpToHero(
          { ...hero, hp: healedHp, mana: healedMana },
          xpGain,
          getActiveArtifactFromList(member.relicsJson)
        );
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
      ...(discoveredRecipeIdsResponse
        ? { discoveredRecipeIds: discoveredRecipeIdsResponse }
        : {}),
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
      hero.equipment,
      getServerHeroActiveArtifact(hero, members)
    );

    const hpGain = Math.max(0, computed.maxHp - hero.maxHp);
    const manaGain = Math.max(0, computed.maxMana - hero.maxMana);
    const nextLearnedClassSkills = mapLearnedSkillsOnEvolution(
      evo.id,
      hero.learnedClassSkillIds,
      hero.level
    );

    party[heroIdx] = {
      ...hero,
      baseClassId: heroBaseClassId,
      evolutionId: evo.id,
      evolutionName: evo.name,
      evolutionPassiveId: evo.passiveId,
      evolutionPassiveDesc: evo.passiveDescription,
      learnedClassSkillIds: nextLearnedClassSkills,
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
            h.ownerPlayerId === authUser.id
              ? applyXpToHero(
                  h,
                  xpBonus,
                  getActiveArtifactFromList(callerMember?.relicsJson)
                )
              : h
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

      // Block ready-up on levelup if caller still has unresolved Lv5+ random skill offers on their own hero
      if (!forceAdvance && phase === 'levelup' && ready) {
        const party = updatedRun.statsJson.party ?? [];
        const hasPendingOffers = party.some((h) => {
          const isOwner = h.ownerPlayerId
            ? h.ownerPlayerId === authUser.id
            : room.hostPlayerId === authUser.id;
          return (
            isOwner &&
            Array.isArray(h.pendingRandomSkillOffers) &&
            h.pendingRandomSkillOffers.length > 0
          );
        });
        if (hasPendingOffers) {
          res.status(400).json({
            error:
              'Escolha ou recuse a habilidade aleatória pendente do seu herói antes de marcar Pronto.',
          });
          return;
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
              shopState: null,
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
          const curRow =
            updatedRun.mapStateJson?.nodes.find(
              (n) => n.id === updatedRun.mapStateJson?.currentNodeId
            )?.row ?? Math.max(1, updatedRun.currentStage - 1);
          const rewardsForCombat: PendingCombatRewards =
            nextSync.pendingCombatRewards ?? {
              bonusGold: spec?.bonusGold,
              bonusXp: spec?.bonusXp,
              grantRandomEquipmentOnVictory:
                spec?.grantRandomEquipmentOnVictory,
            };
          const initialSpecialCombat = buildServerInitialCombatState({
            run: updatedRun,
            nodeType: spec?.difficulty === 'elite' ? 'elite' : 'combat',
            row: curRow,
            difficulty: spec?.difficulty ?? 'hard',
            specialCombat: spec,
            pendingCombatRewards: rewardsForCombat,
          });
          needsFullMapSync = true;
          nextSync = {
            ...nextSync,
            screenPhase: 'battle',
            combatState: initialSpecialCombat,
            activeEvent: null,
            activeEventState: null,
            pendingSpecialCombat: spec,
            pendingCombatRewards: rewardsForCombat,
            lastActionEvent: null,
            activeNodeType: spec?.difficulty === 'elite' ? 'elite' : 'combat',
            campfireUsedByPlayerIds: [],
          };
        } else {
          // shop, campfire, event_result, levelup -> complete node & advance to 'map' (or 'area_cleared'/'campaign_victory' after Boss levelup)
          const wasBossNode = nextSync.activeNodeType === 'boss';
          const completedMap = markMapNodeCompleted(updatedRun.mapStateJson);
          const clearedAutoLearnedParty =
            phase === 'levelup'
              ? (updatedRun.statsJson.party ?? []).map((h) => ({
                  ...h,
                  recentlyAutoLearnedSkillIds: [],
                }))
              : null;
          pendingRunUpdate = {
            mapStateJson: completedMap,
            ...(clearedAutoLearnedParty
              ? {
                  statsJson: {
                    ...updatedRun.statsJson,
                    party: clearedAutoLearnedParty,
                  },
                }
              : {}),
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
                ...(clearedAutoLearnedParty
                  ? {
                      statsJson: {
                        ...updatedRun.statsJson,
                        party: clearedAutoLearnedParty,
                      },
                    }
                  : {}),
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
              shopState: null,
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
