import { BASE_CLASSES } from '../data/classes.js';
import {
  UNLOCKABLE_SKILLS_BY_CLASS,
  type SharedCombatSkill,
} from '../data/unlockableSkills.js';
import type { HeroClassName } from '../types/index.js';
import {
  getAutoLearnedKitSkillIdsForLevel,
  getKitSkillsForHero,
  resolveLearnedClassSkillIds,
} from './heroSkills.js';

export type SkillScalingStat = 'ATK' | 'MAG' | 'DEF' | 'Suporte';

export interface GlobalRandomSkillEntry extends SharedCombatSkill {
  originClassName: HeroClassName;
  originSource: 'mastery' | 'class_kit';
  scalingStat: SkillScalingStat;
}

export const MAX_MASTERY_SKILLS = 4;

/**
 * Infers the primary scaling stat of any skill for quick build synergy evaluation.
 */
export function inferSkillScalingStat(skill: SharedCombatSkill): SkillScalingStat {
  if (skill.damageType === 'physical') return 'ATK';
  if (skill.damageType === 'magic') return 'MAG';
  if (skill.shieldFromDefMult && skill.shieldFromDefMult > 0) return 'DEF';
  if (
    (skill.healMultiplier && skill.healMultiplier > 0) ||
    (skill.shieldFromMagMult && skill.shieldFromMagMult > 0)
  ) {
    return 'MAG';
  }
  return 'Suporte';
}

let cachedPool: GlobalRandomSkillEntry[] | null = null;
let cachedPoolById: Map<string, GlobalRandomSkillEntry> | null = null;

function ensureGlobalPoolCache(): {
  list: GlobalRandomSkillEntry[];
  byId: Map<string, GlobalRandomSkillEntry>;
} {
  if (cachedPool && cachedPoolById) {
    return { list: cachedPool, byId: cachedPoolById };
  }

  const list: GlobalRandomSkillEntry[] = [];
  const byId = new Map<string, GlobalRandomSkillEntry>();

  // 1. All Mastery skills (unlockableSkills) from all 10 classes
  for (const [className, skills] of Object.entries(UNLOCKABLE_SKILLS_BY_CLASS) as Array<
    [HeroClassName, typeof UNLOCKABLE_SKILLS_BY_CLASS[HeroClassName]]
  >) {
    for (const sk of skills) {
      if (byId.has(sk.id)) continue;
      const entry: GlobalRandomSkillEntry = {
        ...sk,
        isMilestone: true,
        originClassName: className,
        originSource: 'mastery',
        scalingStat: inferSkillScalingStat(sk),
      };
      list.push(entry);
      byId.set(entry.id, entry);
    }
  }

  // 2. All non-basic active skills (indices 1, 2, 3) from all 10 base classes
  for (const cls of BASE_CLASSES) {
    const nonBasic = cls.skills.slice(1, 4);
    for (const sk of nonBasic) {
      if (byId.has(sk.id)) continue;
      const entry: GlobalRandomSkillEntry = {
        ...sk,
        isMilestone: true,
        originClassName: cls.name,
        originSource: 'class_kit',
        scalingStat: inferSkillScalingStat(sk),
      };
      list.push(entry);
      byId.set(entry.id, entry);
    }
  }

  cachedPool = list;
  cachedPoolById = byId;
  return { list, byId };
}

/**
 * Returns the unified global random skill pool (60 unique skills across all 10 classes):
 * - All 30 Mastery skills (unlockableSkills)
 * - All 30 non-basic base class skills (indices 1, 2, 3)
 */
export function getGlobalRandomSkillPool(): GlobalRandomSkillEntry[] {
  return [...ensureGlobalPoolCache().list];
}

/**
 * O(1) lookup for any skill in the global random skill pool (with originClassName & scalingStat).
 */
export function findGlobalRandomSkillById(
  skillId: string
): GlobalRandomSkillEntry | undefined {
  return ensureGlobalPoolCache().byId.get(skillId);
}

export interface HeroSkillRollContext {
  className: string;
  evolutionId?: string | null;
  level?: number;
  skills?: Array<{ id: string }>;
  learnedClassSkillIds?: string[];
  masterySkillIds?: string[];
  unlockedSkillIds?: string[];
  pendingRandomSkillOffers?: string[][];
}

/**
 * Uniform Fisher-Yates shuffle (returns a new shuffled array).
 */
function fisherYatesShuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Rolls `count` (default 3) completely random skills from the global pool for a hero:
 * - Filters out any skill already present in `hero.skills`, `hero.learnedClassSkillIds`,
 *   `hero.masterySkillIds` / `hero.unlockedSkillIds`, and any skill already queued in
 *   `hero.pendingRandomSkillOffers`.
 * - Shuffles uniformly via Fisher-Yates across all 10 classes.
 */
export function rollRandomSkillOffer(
  hero: HeroSkillRollContext,
  count = 3,
  rng: () => number = Math.random
): string[] {
  const pool = ensureGlobalPoolCache().list;

  const ownedIds = new Set<string>();
  if (Array.isArray(hero.skills)) {
    for (const sk of hero.skills) ownedIds.add(sk.id);
  }
  const resolvedCore = resolveLearnedClassSkillIds(
    hero.className,
    hero.evolutionId,
    hero.learnedClassSkillIds,
    hero.level
  );
  for (const id of resolvedCore) ownedIds.add(id);
  for (const id of hero.masterySkillIds ?? []) ownedIds.add(id);
  for (const id of hero.unlockedSkillIds ?? []) ownedIds.add(id);

  const pendingIds = new Set<string>();
  for (const offer of hero.pendingRandomSkillOffers ?? []) {
    if (Array.isArray(offer)) {
      for (const id of offer) pendingIds.add(id);
    }
  }

  const primaryCandidates = pool.filter(
    (entry) => !ownedIds.has(entry.id) && !pendingIds.has(entry.id)
  );
  const shuffledPrimary = fisherYatesShuffle(primaryCandidates, rng);
  const picked = shuffledPrimary.slice(0, count).map((e) => e.id);

  if (picked.length < count) {
    const pickedSet = new Set(picked);
    const fallbackCandidates = pool.filter(
      (entry) => !ownedIds.has(entry.id) && !pickedSet.has(entry.id)
    );
    const shuffledFallback = fisherYatesShuffle(fallbackCandidates, rng);
    for (const entry of shuffledFallback) {
      if (picked.length >= count) break;
      picked.push(entry.id);
    }
  }

  return picked;
}

export interface LevelUpSkillProgressionResult {
  learnedClassSkillIds: string[];
  newlyAutoLearnedSkillIds: string[];
  recentlyAutoLearnedSkillIds: string[];
  pendingRandomSkillOffers: string[][];
  newOffersRolledCount: number;
}

/**
 * Unified level-up skill progression helper (used deterministically by both client & server):
 * - Levels 2, 3, 4: automatically learns `kit[level - 1]` in fixed order (even if multiple levels are gained at once)
 *   and records the newly learned IDs in `recentlyAutoLearnedSkillIds`.
 * - Levels 5, 6, 7, ...: rolls 1 random 3-skill offer from the global pool per level >= 5 reached
 *   and appends it to `pendingRandomSkillOffers`.
 */
export function applyLevelUpSkillProgression(
  hero: HeroSkillRollContext & { recentlyAutoLearnedSkillIds?: string[] },
  prevLevel: number,
  nextLevel: number,
  rng: () => number = Math.random
): LevelUpSkillProgressionResult {
  const kit = getKitSkillsForHero({
    className: hero.className,
    evolutionId: hero.evolutionId,
  });

  const prevLearned = resolveLearnedClassSkillIds(
    hero.className,
    hero.evolutionId,
    hero.learnedClassSkillIds,
    prevLevel
  );
  const prevLearnedSet = new Set(prevLearned);

  const nextLearned = getAutoLearnedKitSkillIdsForLevel(
    { className: hero.className, evolutionId: hero.evolutionId },
    nextLevel
  );

  const newlyAutoLearnedSkillIds: string[] = [];
  for (let lv = prevLevel + 1; lv <= nextLevel; lv++) {
    if (lv >= 2 && lv <= kit.length) {
      const sk = kit[lv - 1];
      if (sk && !prevLearnedSet.has(sk.id)) {
        newlyAutoLearnedSkillIds.push(sk.id);
        prevLearnedSet.add(sk.id);
      }
    }
  }

  const recentlyAutoLearnedSkillIds = Array.from(
    new Set([
      ...(hero.recentlyAutoLearnedSkillIds ?? []),
      ...newlyAutoLearnedSkillIds,
    ])
  );

  const nextOffers: string[][] = Array.isArray(hero.pendingRandomSkillOffers)
    ? hero.pendingRandomSkillOffers.map((o) => [...o])
    : [];

  let newOffersRolledCount = 0;
  for (let lv = prevLevel + 1; lv <= nextLevel; lv++) {
    if (lv >= 5) {
      const rolled = rollRandomSkillOffer(
        {
          ...hero,
          level: nextLevel,
          learnedClassSkillIds: nextLearned,
          pendingRandomSkillOffers: nextOffers,
        },
        3,
        rng
      );
      if (rolled.length > 0) {
        nextOffers.push(rolled);
        newOffersRolledCount += 1;
      }
    }
  }

  return {
    learnedClassSkillIds: nextLearned,
    newlyAutoLearnedSkillIds,
    recentlyAutoLearnedSkillIds,
    pendingRandomSkillOffers: nextOffers,
    newOffersRolledCount,
  };
}

