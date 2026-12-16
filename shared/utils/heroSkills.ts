import { getBaseClassByName } from '../data/classes.js';
import { findEvolutionById } from '../data/evolutions.js';
import type { SharedCombatSkill } from '../data/unlockableSkills.js';

/**
 * Returns the full 4-skill core kit for a hero's current base class or evolution.
 */
export function getFullCoreSkillKit(
  className: string,
  evolutionId?: string | null
): SharedCombatSkill[] {
  const evo = findEvolutionById(evolutionId);
  if (evo) {
    return evo.skills.map((s) => ({ ...s, isEvolutionSkill: true }));
  }
  return getBaseClassByName(className).skills.map((s) => ({ ...s }));
}

/**
 * Returns ONLY the first starter skill ID (0 Mana, CD 0) for a newly created Level 1 hero.
 */
export function getStarterClassSkillIds(className: string): string[] {
  const first = getBaseClassByName(className).skills[0];
  return first ? [first.id] : [];
}

/**
 * Resolves the active learned class/evolution skill IDs for a hero:
 * - If `rawLearnedIds` is `undefined` (legacy run saved in NeonDB before this update),
 *   falls back to all 4 skills in the current kit for full backward compatibility.
 * - Otherwise, returns only the valid learned skill IDs in the current kit (always guaranteeing kit[0]).
 */
export function resolveLearnedClassSkillIds(
  className: string,
  evolutionId: string | null | undefined,
  rawLearnedIds: string[] | undefined
): string[] {
  const kit = getFullCoreSkillKit(className, evolutionId);
  const kitIds = kit.map((s) => s.id);
  if (kitIds.length === 0) return [];

  if (rawLearnedIds === undefined) {
    return kitIds;
  }

  const kitSet = new Set(kitIds);
  const valid = Array.from(new Set(rawLearnedIds.filter((id) => kitSet.has(id))));
  if (valid.length === 0) {
    return [kitIds[0]];
  }
  if (!valid.includes(kitIds[0])) {
    valid.unshift(kitIds[0]);
  }
  return valid;
}

/**
 * Computes how many NEW `pendingClassSkillPicks` a hero earns when advancing from
 * `prevLevel` to `nextLevel` (grants +1 at levels 2, 3, and 4, capped by remaining unlearned kit skills).
 */
export function computeClassSkillPicksGain(
  prevLevel: number,
  nextLevel: number,
  learnedCount: number,
  currentPendingPicks: number,
  kitSize = 4
): number {
  let earned = 0;
  for (let lv = prevLevel + 1; lv <= nextLevel; lv++) {
    if (lv >= 2 && lv <= 4) {
      earned += 1;
    }
  }
  const remainingUnlearned = Math.max(
    0,
    kitSize - learnedCount - Math.max(0, currentPendingPicks)
  );
  return Math.min(earned, remainingUnlearned);
}

/**
 * Maps a hero's learned base skills to their equivalent evolution skills upon mid-run evolution:
 * - Legacy runs (`prevLearnedIds === undefined`) or Level 4+ heroes receive all 4 evolution skills.
 * - Heroes evolving before Level 4 receive `evolution.skills.slice(0, unlockedCount)`, and future
 *   `pendingClassSkillPicks` will offer the remaining unlearned skills from `evolution.skills`.
 */
export function mapLearnedSkillsOnEvolution(
  evolutionId: string,
  prevLearnedIds: string[] | undefined,
  heroLevel: number
): string[] {
  const evo = findEvolutionById(evolutionId);
  if (!evo) return prevLearnedIds ?? [];

  if (
    prevLearnedIds === undefined ||
    heroLevel >= 4 ||
    prevLearnedIds.length >= evo.skills.length
  ) {
    return evo.skills.map((s) => s.id);
  }

  const count = Math.max(1, Math.min(evo.skills.length, prevLearnedIds.length));
  return evo.skills.slice(0, count).map((s) => s.id);
}
