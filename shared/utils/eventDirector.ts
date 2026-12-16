import type {
  HeroClassId,
  PartyMemberState,
  StoryFlags,
  UnlockableClassId,
} from '../types/index.js';
import { getClassIdFromName } from '../data/classes.js';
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
  | { kind: 'regular'; event: NarrativeEvent };

/**
 * Weighted Smart Event Director:
 * - Priority 1 (Evolution): if (act >= 2 || row >= 5) and >=1 hero in party has evolutionId == null
 *   with an unvisited evolution event -> 45% chance (or 100% if eventsSinceLastEvolution >= 2).
 * - Priority 2 (Class Unlock): if evolution wasn't picked and any of the 6 unlockable classes is still
 *   locked for at least one player in the room (and its unlock event hasn't appeared in this run) -> 35% chance.
 * - Priority 3 (Regular): falls back to standard narrative events (unvisited, respecting story flags).
 */
export function pickNextEvent(input: EventDirectorInput): DirectedEventResult {
  const {
    act,
    row,
    party,
    lockedClassesInRoom,
    visitedEventIds,
    eventsSinceLastEvolution,
    storyFlags = {},
    rng = Math.random,
  } = input;

  const visitedSet = new Set(visitedEventIds ?? []);

  // =========================================================================
  // PRIORITY 1: Mid-Run Class Evolution Event
  // =========================================================================
  if (act >= 2 || row >= 5) {
    const eligibleClassIds = Array.from(
      new Set<HeroClassId>(
        party
          .filter((h) => !h.evolutionId)
          .map((h) => h.baseClassId ?? getClassIdFromName(h.className))
      )
    );

    const eligibleEvoEvents = EVOLUTION_EVENTS.filter(
      (ev) =>
        eligibleClassIds.includes(ev.baseClassId) && !visitedSet.has(ev.id)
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
  // PRIORITY 3: Regular Random Narrative Events
  // =========================================================================
  const regular =
    selectNextEvent({
      currentStage: Math.max(1, row),
      storyFlagsJson: storyFlags,
      visitedEventsJson: visitedEventIds,
    }) ?? EVENTS_CATALOG[Math.floor(rng() * EVENTS_CATALOG.length)];

  return { kind: 'regular', event: regular };
}
