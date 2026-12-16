import type {
  BiomeId,
  HeroClassId,
  PartyMemberState,
  StoryFlags,
  UnlockableClassId,
} from '../types/index.js';
import type { BranchingEvent } from '../types/events.js';
import { getClassIdFromName } from '../data/classes.js';
import {
  ALL_BIOME_AND_UNIVERSAL_EVENTS,
} from '../data/events/index.js';
import {
  CLASS_UNLOCK_EVENTS,
  type ClassUnlockEventDefinition,
} from '../data/classUnlockEvents.js';
import {
  EVOLUTION_EVENTS,
  type ClassEvolutionEventDefinition,
} from '../data/evolutionEvents.js';
import {
  EVENTS_CATALOG,
  selectNextEvent,
  type NarrativeEvent,
} from '../data/events.js';

export interface EventDirectorInput {
  act: number;
  row: number;
  currentBiome?: BiomeId;
  party: Array<
    Pick<PartyMemberState, 'className' | 'baseClassId' | 'evolutionId'>
  >;
  lockedClassesInRoom: UnlockableClassId[];
  visitedEventIds: string[];
  eventsSinceLastEvolution: number;
  storyFlags?: StoryFlags;
  rng?: () => number;
}

export type DirectedEventResult =
  | { kind: 'evolution'; event: ClassEvolutionEventDefinition }
  | { kind: 'unlock'; event: ClassUnlockEventDefinition }
  | { kind: 'branching'; event: BranchingEvent }
  | { kind: 'regular'; event: NarrativeEvent };

/**
 * Weighted Smart Event Director:
 * - Priority 1 (Evolution): if (act >= 2 || row >= 5) and >=1 hero in party has evolutionId == null
 *   with an unvisited evolution event -> 45% chance (or 100% if eventsSinceLastEvolution >= 2).
 * - Priority 2 (Class Unlock): if evolution wasn't picked and any of the 6 unlockable classes is still
 *   locked for at least one player in the room (and its unlock event hasn't appeared in this run) -> 35% chance.
 * - Priority 3 (Regular + Multi-Step Branching): 65% weight toward unvisited Branching Events
 *   so players frequently experience the 8 multi-step dialogue trees, with 100% legacy fallback.
 */
export function pickNextEvent(input: EventDirectorInput): DirectedEventResult {
  const {
    act,
    row,
    currentBiome,
    party,
    lockedClassesInRoom,
    visitedEventIds,
    eventsSinceLastEvolution,
    storyFlags = {},
    rng = Math.random,
  } = input;

  const visitedSet = new Set(visitedEventIds);

  // =========================================================================
  // PRIORITY 1: Mid-Run Class Evolution Event
  // =========================================================================
  if (act >= 2 || row >= 5) {
    const eligibleClassIds = new Set<HeroClassId>();
    for (const hero of party) {
      if (hero.evolutionId) continue;
      const baseId = hero.baseClassId ?? getClassIdFromName(hero.className);
      eligibleClassIds.add(baseId);
    }

    const eligibleEvoEvents = EVOLUTION_EVENTS.filter(
      (ev) => eligibleClassIds.has(ev.baseClassId) && !visitedSet.has(ev.id)
    );

    if (eligibleEvoEvents.length > 0) {
      const guaranteed = eventsSinceLastEvolution >= 2;
      if (guaranteed || rng() < 0.45) {
        const picked =
          eligibleEvoEvents[Math.floor(rng() * eligibleEvoEvents.length)];
        return { kind: 'evolution', event: picked };
      }
    }
  }

  // =========================================================================
  // PRIORITY 2: Permanent Class Unlock Special Event
  // =========================================================================
  if (lockedClassesInRoom.length > 0) {
    const lockedSet = new Set(lockedClassesInRoom);
    const eligibleUnlockEvents = CLASS_UNLOCK_EVENTS.filter(
      (ev) => lockedSet.has(ev.unlockClassId) && !visitedSet.has(ev.id)
    );

    if (eligibleUnlockEvents.length > 0 && rng() < 0.35) {
      const picked =
        eligibleUnlockEvents[Math.floor(rng() * eligibleUnlockEvents.length)];
      return { kind: 'unlock', event: picked };
    }
  }

  // =========================================================================
  // PRIORITY 3: Multi-Step Branching Events (Biome-Aware 65% biome / 35% universal)
  //             + Legacy Regular Events
  // =========================================================================
  const eligibleBranching = ALL_BIOME_AND_UNIVERSAL_EVENTS.filter((ev) => {
    if (visitedSet.has(ev.id)) return false;
    if (ev.minAct && act < ev.minAct) return false;
    if (!ev.biomes || ev.biomes.length === 0) return true; // Universal event
    if (!currentBiome) return true;
    return ev.biomes.includes(currentBiome);
  });

  const biomeSpecificBranching = currentBiome
    ? eligibleBranching.filter(
        (ev) => ev.biomes && ev.biomes.length > 0 && ev.biomes.includes(currentBiome)
      )
    : [];
  const universalBranching = eligibleBranching.filter(
    (ev) => !ev.biomes || ev.biomes.length === 0
  );

  const regularCandidate = selectNextEvent({
    currentStage: Math.max(1, row),
    storyFlagsJson: storyFlags,
    visitedEventsJson: visitedEventIds,
  });

  if (eligibleBranching.length > 0 && (rng() < 0.85 || !regularCandidate)) {
    let pool = eligibleBranching;
    if (biomeSpecificBranching.length > 0 && universalBranching.length > 0) {
      // 65% chance of biome-specific event, 35% chance of universal event
      pool = rng() < 0.65 ? biomeSpecificBranching : universalBranching;
    } else if (biomeSpecificBranching.length > 0) {
      pool = biomeSpecificBranching;
    } else if (universalBranching.length > 0) {
      pool = universalBranching;
    }
    const picked = pool[Math.floor(rng() * pool.length)];
    return { kind: 'branching', event: picked };
  }

  const regular =
    regularCandidate ??
    EVENTS_CATALOG[Math.floor(rng() * EVENTS_CATALOG.length)];

  return { kind: 'regular', event: regular };
}
