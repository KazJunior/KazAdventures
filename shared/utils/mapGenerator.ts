import type {
  BiomeId,
  MapDecoration,
  MapDecorationKind,
  MapNode,
  MapNodeDifficulty,
  MapNodeType,
  MapState,
} from '../types/index.js';
import { getAreaConfig } from '../data/areas.js';
import { BIOMES, resolveBiomeId } from '../data/biomes.js';
import { ENEMIES_CATALOG } from '../data/enemies.js';

export const MAP_TOTAL_ROWS = 13; // Rows 0..12
export const MAP_PRE_BOSS_ROW = 11;
export const MAP_BOSS_ROW = 12;

const NO_REPEAT_SPECIAL_TYPES = new Set<MapNodeType>([
  'elite',
  'shop',
  'campfire',
]);

// Deterministic seeded PRNG (Mulberry32)
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng: () => number, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Infers combat difficulty from node type & row for backward compatibility
 * with older NeonDB runs that were saved before `difficulty` existed.
 */
export function inferNodeDifficulty(
  node: Pick<MapNode, 'type' | 'row' | 'difficulty'>
): MapNodeDifficulty | undefined {
  if (node.difficulty) return node.difficulty;
  if (node.type === 'boss') return 'boss';
  if (node.type === 'elite') return 'elite';
  if (node.type === 'combat') {
    return node.row >= 5 ? 'hard' : 'easy';
  }
  return undefined;
}

/**
 * Generates organic X coordinates in [10, 90] for `count` nodes (3..5) in a row,
 * guaranteeing strict left-to-right ordering, no overlap, and natural jitter.
 */
function generateOrganicRowPositions(
  count: number,
  rng: () => number
): number[] {
  if (count === 1) return [50];

  const minX = count >= 5 ? 11 : 13;
  const maxX = count >= 5 ? 89 : 87;
  const span = maxX - minX;
  const step = span / (count - 1);
  const minGap = count >= 5 ? 13 : 14;
  const maxJitter = Math.min(5.5, step * 0.22);

  const xs: number[] = [];
  for (let i = 0; i < count; i++) {
    const base = minX + i * step;
    const jitter = (rng() * 2 - 1) * maxJitter;
    const clamped = Math.max(10, Math.min(90, Math.round(base + jitter)));
    xs.push(clamped);
  }

  // Forward pass: enforce minimum spacing
  for (let i = 1; i < xs.length; i++) {
    if (xs[i] - xs[i - 1] < minGap) {
      xs[i] = Math.min(90, xs[i - 1] + minGap);
    }
  }
  // Backward pass: pull left if the right edge pushed nodes together
  for (let i = xs.length - 2; i >= 0; i--) {
    if (xs[i + 1] - xs[i] < minGap) {
      xs[i] = Math.max(10, xs[i + 1] - minGap);
    }
  }
  return xs;
}

/**
 * Builds planar (ZERO-CROSSING) forward edges between row `r` (size n)
 * and row `r+1` (size m), guaranteeing:
 * - Every node in row `r` has 1 or 2 outgoing edges (except row 0 -> row 1)
 * - Every node in row `r+1` has >= 1 incoming edge
 * - No two edges ever cross (monotonic non-decreasing target indices!)
 */
function buildNonCrossingEdges(
  n: number,
  m: number,
  rng: () => number
): number[][] {
  if (n === 1) {
    return [Array.from({ length: m }, (_, j) => j)];
  }
  if (m === 1) {
    return Array.from({ length: n }, () => [0]);
  }

  // Proportional monotonic partition:
  // Since n, m are in [3..5], m <= 2*n always holds, so every source gets 1 or 2 targets,
  // every target in 0..m-1 is covered, and edges NEVER cross!
  const edges: Set<number>[] = Array.from({ length: n }, () => new Set<number>());

  for (let i = 0; i < n; i++) {
    const start = Math.floor((i * m) / n);
    const end = Math.max(start, Math.floor(((i + 1) * m) / n) - 1);
    for (let j = start; j <= end; j++) {
      edges[i].add(j);
    }
  }

  // Add strategic non-crossing cross-lane detours for nodes with 1 outgoing edge
  for (let i = 0; i < n; i++) {
    if (edges[i].size >= 2) continue;
    if (rng() > 0.52) continue;

    const currentTarget = Array.from(edges[i])[0];
    const prevMax = i > 0 ? Math.max(...Array.from(edges[i - 1])) : 0;
    const nextMin =
      i < n - 1 ? Math.min(...Array.from(edges[i + 1])) : m - 1;

    const candidates: number[] = [];
    if (currentTarget + 1 <= nextMin && currentTarget + 1 < m) {
      candidates.push(currentTarget + 1);
    }
    if (currentTarget - 1 >= prevMax && currentTarget - 1 >= 0) {
      candidates.push(currentTarget - 1);
    }
    if (candidates.length > 0) {
      const pick = candidates[Math.floor(rng() * candidates.length)];
      edges[i].add(pick);
    }
  }

  return edges.map((s) => Array.from(s).sort((a, b) => a - b));
}

/**
 * Picks a weighted node type for exploration rows 2..10, subtly biasing one
 * side of the map toward perilous high-reward routes (hard combats & elites)
 * and the opposite side toward safer/utility routes (campfires, events, shops).
 */
function pickWeightedMiddleType(
  row: number,
  x: number,
  dangerOnRight: boolean,
  rng: () => number
): MapNodeType {
  // Normalized lane bias: -1 (safe flank) .. +1 (perilous flank)
  const rawSide = (x - 50) / 40;
  const riskBias = dangerOnRight ? rawSide : -rawSide;
  const roll = rng();

  // Rows 2..3: no elites yet (let the party warm up & build resources)
  if (row < 4) {
    const combatCutoff = 0.44 + riskBias * 0.1; // 34%..54%
    const eventCutoff = combatCutoff + 0.24 - riskBias * 0.04;
    const shopCutoff = eventCutoff + 0.16;
    if (roll < combatCutoff) return 'combat';
    if (roll < eventCutoff) return 'event';
    if (roll < shopCutoff) return 'shop';
    return 'campfire';
  }

  // Rows 4..10: elites enabled, risk/reward lanes shine!
  const combatCutoff = 0.42 + riskBias * 0.1; // 32%..52%
  const eliteCutoff = combatCutoff + Math.max(0.05, 0.1 + riskBias * 0.07); // 5%..17%
  const eventCutoff = eliteCutoff + Math.max(0.12, 0.2 - riskBias * 0.06);
  const shopCutoff = eventCutoff + 0.12;

  if (roll < combatCutoff) return 'combat';
  if (roll < eliteCutoff) return 'elite';
  if (roll < eventCutoff) return 'event';
  if (roll < shopCutoff) return 'shop';
  return 'campfire';
}

const NODE_LABELS: Record<MapNodeType, string> = {
  start: 'Acampamento Inicial',
  combat: 'Combate',
  elite: 'Inimigo Elite',
  event: 'Evento Misterioso',
  shop: 'Mercador',
  campfire: 'Fogueira',
  boss: 'Chefe da Área',
};

function labelForNode(
  node: Pick<MapNode, 'type' | 'difficulty'>,
  bossName: string
): string {
  if (node.type === 'boss') return bossName;
  if (node.type === 'combat' && node.difficulty === 'hard') {
    return 'Combate Árduo';
  }
  return NODE_LABELS[node.type];
}

function pointToSegmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projX = ax + t * dx;
  const projY = ay + t * dy;
  return Math.hypot(px - projX, py - projY);
}

/**
 * Generates deterministic free-space coordinates (0..100 x 0..100) for 3D mini
 * trees & mountains on the 11m x 24m tabletop parchment without overlapping any
 * node marker or trail segment (using true physical aspect-ratio clearances!).
 */
export function generateMapDecorations(
  nodes: MapNode[],
  totalRows: number,
  seed: number
): MapDecoration[] {
  const rng = createRng((seed ^ 0x9e3779b9) >>> 0);
  const maxRow = Math.max(1, totalRows - 1);
  const byId = new Map(nodes.map((n) => [n.id, n]));

  // Physical parchment dimensions in meters (11m X by 24m Z)
  const WIDTH_M = 11.0;
  const LENGTH_M = 24.0;
  const toMetersX = (nx: number) => (nx / 100) * WIDTH_M;
  const toMetersY = (ny: number) => (ny / 100) * LENGTH_M;

  const nodePts = nodes.map((n) => ({
    id: n.id,
    mx: toMetersX(n.x),
    my: toMetersY(5 + (n.row / maxRow) * 90),
  }));
  const ptById = new Map(nodePts.map((p) => [p.id, p]));

  const segments: Array<{ ax: number; ay: number; bx: number; by: number }> = [];
  for (const n of nodes) {
    const a = ptById.get(n.id);
    if (!a) continue;
    for (const targetId of n.connections) {
      const b = ptById.get(targetId);
      if (!b || !byId.has(targetId)) continue;
      segments.push({ ax: a.mx, ay: a.my, bx: b.mx, by: b.my });
    }
  }

  const decorations: MapDecoration[] = [];
  const placedMeters: Array<{ mx: number; my: number }> = [];
  const targetCount = totalRows >= 11 ? 28 : 18;
  const minNodeDistM = 1.15;
  const minSegmentDistM = 0.72;
  const minPropDistM = 1.05;

  for (let attempt = 0; attempt < 360 && decorations.length < targetCount; attempt++) {
    const x = +(4 + rng() * 92).toFixed(2);
    const y = +(4 + rng() * 92).toFixed(2);
    const mx = toMetersX(x);
    const my = toMetersY(y);

    // Clear of every node marker
    let blocked = false;
    for (const p of nodePts) {
      if (Math.hypot(mx - p.mx, my - p.my) < minNodeDistM) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    // Clear of every trail segment
    for (const seg of segments) {
      if (
        pointToSegmentDistance(mx, my, seg.ax, seg.ay, seg.bx, seg.by) <
        minSegmentDistM
      ) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    // Clear of previously placed decorations
    for (const d of placedMeters) {
      if (Math.hypot(mx - d.mx, my - d.my) < minPropDistM) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    // Mountains appear more frequently along outer flanks & northern ridges
    const nearEdge = x < 22 || x > 78 || y > 68;
    const mountainChance = nearEdge ? 0.52 : 0.24;
    const kind: MapDecorationKind = rng() < mountainChance ? 'mountain' : 'tree';

    placedMeters.push({ mx, my });
    decorations.push({
      id: `deco-${decorations.length}`,
      kind,
      x,
      y,
      scale: +(0.78 + rng() * 0.44).toFixed(2),
      rotation: +(rng() * Math.PI * 2).toFixed(2),
    });
  }

  return decorations;
}

export const MAX_ARENA_ENEMIES = 5;

const HEAVY_ELITE_MINIBOSS_IDS = new Set([
  'colosso_obsidiana',
  'hidra_sombras',
  'wyvern_cinzas',
]);

const ROMAN_NUMERALS = ['I', 'II', 'III', 'IV', 'V'];

/**
 * Formats Roman numeral suffix for duplicated enemies in the same encounter
 * (e.g. `Lobo Musgoso I`, `Lobo Musgoso II`).
 */
export function formatDuplicateEnemySuffix(oneBasedIndex: number): string {
  const num = ROMAN_NUMERALS[oneBasedIndex - 1] ?? String(oneBasedIndex);
  return ` ${num}`;
}

/**
 * Returns 3D arena slot positions for 1..5 enemies in a clean 2-row staggered formation
 * (no mesh collisions or overlapping floating `<Html>` bars; index 0 is the spotlight Mini-Boss / Lead).
 */
export function getEnemySlotPositions(
  count: number
): Array<[number, number, number]> {
  if (count <= 1) {
    return [[4.2, 0, 0.0]];
  }
  if (count === 2) {
    return [
      [3.75, 0, -2.15],
      [4.55, 0, 2.15],
    ];
  }
  if (count === 3) {
    return [
      [3.05, 0, 0.0], // Mini-Boss / Lead spotlight in front-center
      [4.75, 0, -2.95], // Upper flank
      [4.9, 0, 2.95], // Lower flank
    ];
  }
  if (count === 4) {
    // 2 vanguard (Mini-Boss spotlight upper-front + lower-front) + 2 staggered rear
    return [
      [2.95, 0, -1.55], // Vanguard top (Mini-Boss spotlight)
      [2.85, 0, 1.85], // Vanguard bottom
      [5.55, 0, -3.05], // Rear top (staggered)
      [5.6, 0, 0.4], // Rear mid-lower (staggered)
    ];
  }
  // 5 enemies: 2 vanguard (Mini-Boss spotlight + front escort) + 3 rear staggered zig-zag
  return [
    [2.85, 0, -1.45], // Vanguard top (Mini-Boss spotlight)
    [2.85, 0, 1.65], // Vanguard bottom
    [5.6, 0, -3.25], // Rear top flank
    [5.8, 0, 0.05], // Rear center (staggered cleanly between vanguard Zs)
    [5.6, 0, 3.25], // Rear bottom flank
  ];
}

/**
 * Progressive Elite encounter size weights by Act (always 3..5 total enemies):
 * - Act 1 (floresta): 55% -> 3, 35% -> 4, 10% -> 5
 * - Act 2 (cavernas/deserto): 30% -> 3, 45% -> 4, 25% -> 5
 * - Act 3 (abismo/vulcao): 15% -> 3, 45% -> 4, 40% -> 5
 */
export function rollEliteEncounterSize(
  act: number,
  biomeId: BiomeId,
  rng: () => number = Math.random
): 3 | 4 | 5 {
  const effectiveAct = BIOMES[biomeId]?.act ?? Math.max(1, Math.min(3, Math.floor(act)));
  const r = rng();
  if (effectiveAct <= 1) {
    if (r < 0.55) return 3;
    if (r < 0.9) return 4;
    return 5;
  }
  if (effectiveAct === 2) {
    if (r < 0.3) return 3;
    if (r < 0.75) return 4;
    return 5;
  }
  if (r < 0.15) return 3;
  if (r < 0.6) return 4;
  return 5;
}

/**
 * Generates a thematic 3-to-5 enemy Elite encounter for `biomeId`:
 * - Index 0 is ALWAYS 1 Mini-Boss from `biomeId`
 * - Indices 1..N are 2 to 4 common escort monsters from `biomeId`'s `eliteEscortPool`
 * - Enforces max 2 copies of any common monster and avoids stacked tank escorts
 */
export function generateEliteEncounter(
  biomeId: BiomeId,
  act: number,
  rng: () => number = Math.random,
  preferredMiniBossId?: string
): { miniBossId: string; enemyIds: string[] } {
  const biome = BIOMES[biomeId];
  const miniBossId =
    preferredMiniBossId && biome.miniBossIds.includes(preferredMiniBossId)
      ? preferredMiniBossId
      : biome.miniBossIds[Math.floor(rng() * biome.miniBossIds.length)] ??
        biome.miniBossIds[0];

  const totalSize = rollEliteEncounterSize(act, biomeId, rng);
  const targetEscorts = totalSize - 1; // 2, 3, or 4

  const escortPool =
    biome.eliteEscortPool && biome.eliteEscortPool.length > 0
      ? biome.eliteEscortPool.filter((id) => Boolean(ENEMIES_CATALOG[id]))
      : Array.from(
          new Set(
            [
              ...biome.commonEncounterPools.easy.flat(),
              ...biome.commonEncounterPools.hard.flat(),
            ].filter((id) => Boolean(ENEMIES_CATALOG[id]))
          )
        );
  const tankSet = new Set(biome.tankEscortIds ?? []);
  const maxTanks = 1;

  const escorts: string[] = [];
  const counts = new Map<string, number>();
  let tankCount = 0;

  const tryAddEscort = (candidateId: string): boolean => {
    if (!ENEMIES_CATALOG[candidateId]) return false;
    if (!escortPool.includes(candidateId)) return false;
    const prevCount = counts.get(candidateId) ?? 0;
    if (prevCount >= 2) return false;
    const isTank = tankSet.has(candidateId);
    if (isTank && (tankCount >= maxTanks || prevCount >= 1)) return false;
    escorts.push(candidateId);
    counts.set(candidateId, prevCount + 1);
    if (isTank) tankCount += 1;
    return true;
  };

  // 1. Seed with a matching-size (or smaller) thematic escort variant for this Mini-Boss
  const miniDef = ENEMIES_CATALOG[miniBossId];
  const variants = miniDef?.escortVariants ?? [];
  const exactVariants = variants.filter((v) => v.length === targetEscorts);
  const seedVariant =
    exactVariants.length > 0
      ? exactVariants[Math.floor(rng() * exactVariants.length)]
      : variants.length > 0
      ? variants[Math.floor(rng() * variants.length)]
      : [];

  for (const id of seedVariant) {
    if (escorts.length >= targetEscorts) break;
    tryAddEscort(id);
  }

  // 2. Fill remaining escort slots from the biome's common pool (preferring non-tanks & variety)
  let guard = 0;
  while (escorts.length < targetEscorts && escortPool.length > 0 && guard < 40) {
    guard += 1;
    const available = escortPool.filter((id) => {
      const c = counts.get(id) ?? 0;
      if (c >= 2) return false;
      if (tankSet.has(id) && (tankCount >= maxTanks || c >= 1)) return false;
      return true;
    });
    if (available.length === 0) break;
    // Slightly prefer distinct monsters (count === 0) before duplicating
    const fresh = available.filter((id) => (counts.get(id) ?? 0) === 0);
    const pickPool = fresh.length > 0 && rng() < 0.72 ? fresh : available;
    const chosen = pickPool[Math.floor(rng() * pickPool.length)];
    tryAddEscort(chosen);
  }

  // Fallback safety if pool was unusually small
  while (escorts.length < targetEscorts && escortPool.length > 0) {
    const fallback = escortPool[escorts.length % escortPool.length];
    escorts.push(fallback);
  }

  return {
    miniBossId,
    enemyIds: [miniBossId, ...escorts].slice(0, MAX_ARENA_ENEMIES),
  };
}

/**
 * Action-economy balance multipliers for 3-to-5 enemy Elite fights:
 * - 3 enemies: Mini-Boss 1.00x HP / 1.00x DMG; Escort 0.90x HP / 0.90x DMG
 * - 4 enemies: Mini-Boss 0.95x HP / 1.00x DMG; Escort 0.80x HP / 0.85x DMG
 * - 5 enemies: Mini-Boss 0.90x HP / 1.00x DMG; Escort 0.75x HP / 0.80x DMG
 * - Heavy Mini-Bosses (`colosso_obsidiana`, `hidra_sombras`, `wyvern_cinzas`) receive
 *   an additional -10% base HP reduction when accompanied by Elite escorts.
 */
export function getEliteBalanceMultipliers(
  totalEnemies: number,
  enemyId: string,
  isMiniBoss: boolean
): { hpMult: number; dmgMult: number } {
  const clamped = Math.max(3, Math.min(5, Math.floor(totalEnemies)));
  let hpMult = 1.0;
  let dmgMult = 1.0;

  if (isMiniBoss) {
    hpMult = clamped === 3 ? 1.0 : clamped === 4 ? 0.95 : 0.9;
    dmgMult = 1.0;
    if (HEAVY_ELITE_MINIBOSS_IDS.has(enemyId)) {
      hpMult = +(hpMult * 0.9).toFixed(4);
    }
  } else {
    if (clamped === 3) {
      hpMult = 0.9;
      dmgMult = 0.9;
    } else if (clamped === 4) {
      hpMult = 0.8;
      dmgMult = 0.85;
    } else {
      hpMult = 0.75;
      dmgMult = 0.8;
    }
  }

  return { hpMult, dmgMult };
}

function assignBiomeNodeEncounters(
  nodes: MapNode[],
  biomeId: BiomeId,
  rng: () => number
): void {
  const biome = BIOMES[biomeId];
  const easyPool = biome.commonEncounterPools.easy;
  const hardPool = biome.commonEncounterPools.hard;
  const miniBossOrder = shuffle([...biome.miniBossIds], rng);
  let eliteCursor = 0;

  for (const node of nodes) {
    if (node.type === 'boss') {
      node.bossId = biome.bossId;
      node.encounterEnemyIds = [biome.bossId];
      continue;
    }

    if (node.type === 'elite') {
      const preferredMiniId = miniBossOrder[eliteCursor % miniBossOrder.length];
      eliteCursor += 1;
      const generated = generateEliteEncounter(
        biomeId,
        biome.act,
        rng,
        preferredMiniId
      );
      node.miniBossId = generated.miniBossId;
      node.encounterEnemyIds = generated.enemyIds;
      continue;
    }

    if (node.type === 'combat') {
      const diff = node.difficulty ?? inferNodeDifficulty(node) ?? 'easy';
      const pool = diff === 'hard' && hardPool.length > 0 ? hardPool : easyPool;
      const picked = pool[Math.floor(rng() * pool.length)] ?? pool[0] ?? [];
      node.encounterEnemyIds = [...picked].slice(0, 3);
    }
  }
}

/**
 * Normalizes any MapState (including legacy 8-row runs saved in NeonDB) so that
 * `totalRows`, `biomeId`, `difficulty`, per-node biome `encounterEnemyIds`,
 * and `decorations` are always present and consistent.
 */
export function normalizeMapState(map: MapState): MapState {
  const maxRow = map.nodes.reduce((m, n) => Math.max(m, n.row), 0);
  const totalRows = map.totalRows ?? maxRow + 1;
  const resolvedBiomeId = resolveBiomeId(
    map.biomeId ?? map.areaId ?? map.areaName,
    map.act ?? 1
  );
  const area = getAreaConfig(map.act ?? 1, resolvedBiomeId);

  let changed =
    map.totalRows === undefined ||
    !map.decorations ||
    map.biomeId !== resolvedBiomeId;

  const normalizedNodes: MapNode[] = map.nodes.map((node) => {
    const inferredDiff = inferNodeDifficulty(node);
    const nextLabel =
      node.label && node.label.length > 0
        ? node.label
        : labelForNode({ type: node.type, difficulty: inferredDiff }, area.boss.name);

    if (node.difficulty !== inferredDiff || node.label !== nextLabel) {
      changed = true;
    }

    return {
      ...node,
      difficulty: inferredDiff,
      label: nextLabel,
    };
  });

  const needsEncounterUpdate = normalizedNodes.some(
    (n) =>
      ((n.type === 'combat' || n.type === 'boss') &&
        (!Array.isArray(n.encounterEnemyIds) ||
          n.encounterEnemyIds.length === 0)) ||
      (n.type === 'elite' &&
        (!Array.isArray(n.encounterEnemyIds) ||
          n.encounterEnemyIds.length < 3 ||
          n.encounterEnemyIds.length > MAX_ARENA_ENEMIES))
  );
  if (needsEncounterUpdate) {
    const encRng = createRng(((map.seed ?? 1) ^ 0x4b1d5e) >>> 0);
    assignBiomeNodeEncounters(normalizedNodes, resolvedBiomeId, encRng);
    changed = true;
  }

  const decorations =
    map.decorations && map.decorations.length > 0
      ? map.decorations
      : generateMapDecorations(normalizedNodes, totalRows, map.seed ?? 1);

  if (!changed) return map;

  return {
    ...map,
    biomeId: resolvedBiomeId,
    totalRows,
    nodes: normalizedNodes,
    decorations,
  };
}

/**
 * Generates a complete, valid 13-row branching Area Map (rows 0..12) for `(actNumber, biomeId)`:
 * - Every common combat node rolls a 2-3 enemy composition from `biomeId`'s encounter pool
 * - Every Elite node rolls one of the 2 mini-bosses of `biomeId` (+ its escort)
 * - The final Boss node ALWAYS uses the fixed final boss of `biomeId`
 *
 * Accepts either `(actNumber, biomeId, seedInput?)` OR legacy `(act, seedInput?, biomeIdInput?)`.
 */
export function generateAreaMap(
  act: number,
  biomeOrSeed?: BiomeId | number,
  seedOrBiome?: number | BiomeId
): MapState {
  const safeAct = Math.max(1, Math.floor(act));
  let biomeIdInput: BiomeId | undefined;
  let seedInput: number | undefined;

  if (typeof biomeOrSeed === 'string') {
    biomeIdInput = biomeOrSeed;
    seedInput = typeof seedOrBiome === 'number' ? seedOrBiome : undefined;
  } else {
    seedInput = biomeOrSeed;
    biomeIdInput = typeof seedOrBiome === 'string' ? seedOrBiome : undefined;
  }

  const resolvedBiomeId = biomeIdInput ?? resolveBiomeId(undefined, safeAct);
  const area = getAreaConfig(safeAct, resolvedBiomeId);
  const seed =
    seedInput !== undefined
      ? seedInput >>> 0
      : ((Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0);
  const rng = createRng(seed);
  const dangerOnRight = rng() < 0.5;

  // 1. Decide node counts per row (13 layers: 0..12)
  const rowCounts: number[] = [
    1, // Row 0: start
    randInt(rng, 3, 4), // Row 1: 3-4 warmup easy combat nodes
    randInt(rng, 3, 5), // Row 2
    randInt(rng, 3, 5), // Row 3
    randInt(rng, 3, 5), // Row 4 (elites enabled from here)
    randInt(rng, 4, 5), // Row 5 (hard combat tier begins!)
    randInt(rng, 3, 5), // Row 6
    randInt(rng, 4, 5), // Row 7
    randInt(rng, 3, 5), // Row 8
    randInt(rng, 3, 5), // Row 9
    randInt(rng, 3, 4), // Row 10
    randInt(rng, 3, 4), // Row 11: Pre-Boss (Campfires & Shop)
    1, // Row 12: Single centered Boss
  ];

  // 2. Create node skeletons with organic X coordinates in [10, 90]
  const rows: MapNode[][] = rowCounts.map((count, rowIdx) => {
    const xs = generateOrganicRowPositions(count, rng);
    return xs.map((x, colIdx) => ({
      id: `a${safeAct}-r${rowIdx}-c${colIdx}`,
      row: rowIdx,
      col: colIdx,
      x: rowIdx === 0 || rowIdx === MAP_BOSS_ROW ? 50 : x,
      type: 'combat' as MapNodeType,
      connections: [],
      label: '',
    }));
  });

  // 3. Build clean planar (zero-crossing) edges between consecutive rows
  const incomingMap = new Map<string, MapNode[]>();
  const outgoingMap = new Map<string, MapNode[]>();
  for (const row of rows) {
    for (const node of row) {
      incomingMap.set(node.id, []);
      outgoingMap.set(node.id, []);
    }
  }

  for (let r = 0; r < MAP_BOSS_ROW; r++) {
    const fromRow = rows[r];
    const toRow = rows[r + 1];
    const edgeIndices = buildNonCrossingEdges(fromRow.length, toRow.length, rng);

    for (let i = 0; i < fromRow.length; i++) {
      const fromNode = fromRow[i];
      fromNode.connections = edgeIndices[i].map((targetCol) => {
        const toNode = toRow[targetCol];
        incomingMap.get(toNode.id)!.push(fromNode);
        outgoingMap.get(fromNode.id)!.push(toNode);
        return toNode.id;
      });
    }
  }

  // 4. Assign fixed rows: Row 0 = start, Row 1 = easy combat, Row 11 = Campfires & Shop, Row 12 = Boss
  rows[0][0].type = 'start';
  for (const n of rows[1]) n.type = 'combat';

  const preBossPool: MapNodeType[] =
    rows[MAP_PRE_BOSS_ROW].length === 4
      ? shuffle<MapNodeType>(['campfire', 'shop', 'campfire', 'campfire'], rng)
      : shuffle<MapNodeType>(['campfire', 'shop', 'campfire'], rng);
  rows[MAP_PRE_BOSS_ROW].forEach((n, idx) => {
    n.type = preBossPool[idx];
  });
  rows[MAP_BOSS_ROW][0].type = 'boss';

  // Helper checking adjacency rule: no two elite/shop/campfire connected directly
  const canAssignType = (node: MapNode, candidate: MapNodeType): boolean => {
    if (candidate === 'elite' && node.row < 4) return false;
    if (!NO_REPEAT_SPECIAL_TYPES.has(candidate)) return true;

    const parents = incomingMap.get(node.id) ?? [];
    if (parents.some((p) => p.type === candidate)) return false;

    const children = outgoingMap.get(node.id) ?? [];
    if (children.some((c) => c.type === candidate)) return false;

    return true;
  };

  // 5. Assign weighted exploration nodes for rows 2..10 respecting adjacency & lane bias
  for (let r = 2; r <= 10; r++) {
    for (const node of rows[r]) {
      let chosen = pickWeightedMiddleType(r, node.x, dangerOnRight, rng);
      let tries = 0;
      while (!canAssignType(node, chosen) && tries < 12) {
        chosen = pickWeightedMiddleType(r, node.x, dangerOnRight, rng);
        tries++;
      }
      if (!canAssignType(node, chosen)) {
        chosen = rng() < 0.68 ? 'combat' : 'event';
      }
      node.type = chosen;
    }
  }

  // 6. Enforce exact area minimums:
  //    >= 2 Shops, >= 3 Campfires, >= 3 Events, and 2..3 Elites!
  const allNodes = rows.flat();
  const countByType = (t: MapNodeType) =>
    allNodes.filter((n) => n.type === t).length;

  // First cap elites to at most 3 (converting extras to hard/normal combat)
  const existingElites = shuffle(
    allNodes.filter((n) => n.type === 'elite'),
    rng
  );
  while (existingElites.length > 3) {
    const excess = existingElites.pop()!;
    excess.type = 'combat';
  }

  const ensureMinimum = (
    targetType: MapNodeType,
    minCount: number,
    minRow: number,
    maxRow: number
  ) => {
    let guard = 0;
    while (countByType(targetType) < minCount && guard < 40) {
      guard++;
      const candidates = shuffle(
        allNodes.filter(
          (n) =>
            n.row >= minRow &&
            n.row <= maxRow &&
            (n.type === 'combat' ||
              (targetType !== 'event' &&
                n.type === 'event' &&
                countByType('event') > 3)) &&
            canAssignType(n, targetType)
        ),
        rng
      );
      if (candidates.length === 0) break;
      candidates[0].type = targetType;
    }
  };

  // Guarantee at least 1 mid-map shop (rows 3..9) + 1 pre-boss shop = >= 2 total
  ensureMinimum('shop', 2, 3, 9);
  // Guarantee at least 3 campfires total (pre-boss has 2-3; also encourage at least 1 mid-map in rows 4..8)
  const midCampfires = allNodes.filter(
    (n) => n.type === 'campfire' && n.row >= 3 && n.row <= 9
  ).length;
  if (midCampfires < 1) {
    const midCandidates = shuffle(
      allNodes.filter(
        (n) =>
          n.row >= 4 &&
          n.row <= 8 &&
          n.type === 'combat' &&
          canAssignType(n, 'campfire')
      ),
      rng
    );
    if (midCandidates.length > 0) {
      midCandidates[0].type = 'campfire';
    }
  }
  ensureMinimum('campfire', 3, 3, 11);
  ensureMinimum('event', 3, 2, 10);
  ensureMinimum('elite', 2, 4, 10);

  // 7. Assign explicit combat difficulty tier, biome encounters & human-readable labels
  for (const node of allNodes) {
    node.difficulty = inferNodeDifficulty({
      type: node.type,
      row: node.row,
    });
    node.label = labelForNode(node, area.boss.name);
  }
  assignBiomeNodeEncounters(allNodes, resolvedBiomeId, rng);

  // 8. Generate deterministic free-space 3D decorations (mini trees & mountains)
  const decorations = generateMapDecorations(allNodes, MAP_TOTAL_ROWS, seed);
  const startId = rows[0][0].id;

  return {
    act: safeAct,
    seed,
    areaId: area.id,
    areaName: area.name,
    biomeId: area.biomeId,
    totalRows: MAP_TOTAL_ROWS,
    nodes: allNodes,
    decorations,
    currentNodeId: startId,
    visitedNodeIds: [startId],
    completedNodeIds: [startId],
  };
}

export function generateBiomeMap(
  actNumber: 1 | 2 | 3,
  biomeId: BiomeId,
  seedInput?: number
): MapState {
  return generateAreaMap(actNumber, biomeId, seedInput);
}

export function getReachableNodeIds(map: MapState | null): string[] {
  if (!map) return [];
  const current = map.nodes.find((n) => n.id === map.currentNodeId);
  if (!current) return [];
  // Only allow advancing once current node is completed
  if (!map.completedNodeIds.includes(current.id)) return [];
  return [...current.connections];
}
