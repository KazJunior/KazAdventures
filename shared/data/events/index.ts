import type { BranchingEvent } from '../../types/events.js';
import {
  BRANCHING_EVENTS_CATALOG,
  CORE_BRANCHING_EVENTS,
} from '../branchingEvents.js';
import { UNIVERSAL_EVENTS } from './universalEvents.js';
import { FOREST_EVENTS } from './forestEvents.js';
import { CAVE_EVENTS } from './caveEvents.js';
import { DESERT_EVENTS } from './desertEvents.js';
import { ABYSS_EVENTS } from './abyssEvents.js';
import { VOLCANO_EVENTS } from './volcanoEvents.js';

export {
  CORE_BRANCHING_EVENTS,
  UNIVERSAL_EVENTS,
  FOREST_EVENTS,
  CAVE_EVENTS,
  DESERT_EVENTS,
  ABYSS_EVENTS,
  VOLCANO_EVENTS,
};

/** Os 50 novos eventos ramificados (10 Universais + 8 por Bioma dos 5 Biomas) */
export const NEW_BIOME_AND_UNIVERSAL_EVENTS: BranchingEvent[] = [
  ...UNIVERSAL_EVENTS,
  ...FOREST_EVENTS,
  ...CAVE_EVENTS,
  ...DESERT_EVENTS,
  ...ABYSS_EVENTS,
  ...VOLCANO_EVENTS,
];

/** Catálogo unificado de todos os eventos ramificados (8 clássicos limpos + 50 novos = 58) */
export const ALL_BIOME_AND_UNIVERSAL_EVENTS: BranchingEvent[] =
  BRANCHING_EVENTS_CATALOG;

