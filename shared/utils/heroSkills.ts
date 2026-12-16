import { getBaseClassByName } from '../data/classes.js';
import { findEvolutionById } from '../data/evolutions.js';
import type { SharedCombatSkill } from '../data/unlockableSkills.js';

export interface HeroKitReference {
  className: string;
  evolutionId?: string | null;
}

/**
 * Deterministic 4-skill core kit for a hero:
 * Returns `evolution.skills` if `hero.evolutionId` exists, otherwise `classDef.skills`.
 */
export function getKitSkillsForHero(hero: HeroKitReference): SharedCombatSkill[] {
  const evo = findEvolutionById(hero.evolutionId);
  if (evo) {
    return evo.skills.map((s) => ({ ...s, isEvolutionSkill: true }));
  }
  return getBaseClassByName(hero.className).skills.map((s) => ({ ...s }));
}

/**
 * Returns the full 4-skill core kit for a hero's current base class or evolution.
 */
export function getFullCoreSkillKit(
  className: string,
  evolutionId?: string | null
): SharedCombatSkill[] {
  return getKitSkillsForHero({ className, evolutionId });
}

/**
 * Returns ONLY the first starter skill ID (0 Mana, CD 0) for a newly created Level 1 hero.
 */
export function getStarterClassSkillIds(className: string): string[] {
  const first = getBaseClassByName(className).skills[0];
  return first ? [first.id] : [];
}

/**
 * Deterministic fixed skill IDs for a given level L:
 * - Level 1: [kit[0].id]
 * - Level 2: [kit[0].id, kit[1].id]
 * - Level 3: [kit[0].id, kit[1].id, kit[2].id]
 * - Level 4+: all 4 kit skill IDs
 */
export function getAutoLearnedKitSkillIdsForLevel(
  hero: HeroKitReference,
  level: number
): string[] {
  const kit = getKitSkillsForHero(hero);
  const count = Math.max(1, Math.min(kit.length, Math.floor(level || 1)));
  return kit.slice(0, count).map((s) => s.id);
}

/**
 * Resolves the active learned class/evolution skill IDs for a hero:
 * - When `heroLevel` is provided, guarantees deterministic fixed-order unlocking
 *   of `kit.slice(0, Math.min(heroLevel, 4))` (migrating any legacy saves cleanly).
 * - If `rawLearnedIds` is `undefined` and `heroLevel` is omitted, falls back to all 4 skills.
 */
export function resolveLearnedClassSkillIds(
  className: string,
  evolutionId: string | null | undefined,
  rawLearnedIds: string[] | undefined,
  heroLevel?: number
): string[] {
  const kit = getFullCoreSkillKit(className, evolutionId);
  const kitIds = kit.map((s) => s.id);
  if (kitIds.length === 0) return [];

  if (typeof heroLevel === 'number' && Number.isFinite(heroLevel)) {
    const expectedCount = Math.max(1, Math.min(kitIds.length, Math.floor(heroLevel)));
    return kitIds.slice(0, expectedCount);
  }

  if (rawLearnedIds === undefined) {
    return kitIds;
  }

  const kitSet = new Set(kitIds);
  const validSet = new Set(rawLearnedIds.filter((id) => kitSet.has(id)));
  validSet.add(kitIds[0]);
  // Preserve fixed kit order
  return kitIds.filter((id) => validSet.has(id));
}

/**
 * Maps a hero's learned kit skills upon mid-run evolution at level `L`:
 * Strictly returns `evolution.skills.slice(0, Math.min(L, 4))` so heroes evolving
 * before Level 4 automatically learn the remaining evolution skills at Levels 2..4.
 */
export function mapLearnedSkillsOnEvolution(
  evolutionId: string,
  _prevLearnedIds: string[] | undefined,
  heroLevel: number
): string[] {
  const evo = findEvolutionById(evolutionId);
  if (!evo) return _prevLearnedIds ?? [];

  const count = Math.max(1, Math.min(evo.skills.length, Math.floor(heroLevel || 1)));
  return evo.skills.slice(0, count).map((s) => s.id);
}
