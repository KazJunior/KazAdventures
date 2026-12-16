import * as THREE from 'three';
import type { MapNode, MapState } from '@shared/types';
import { getAreaConfig } from '@shared/data/areas';

export const PARCHMENT_WIDTH_M = 11.0;
export const PARCHMENT_LENGTH_M = 24.0;
export const PARCHMENT_SURFACE_Y = 0.055;

export const MAP_PLAY_MIN_X = -4.8;
export const MAP_PLAY_MAX_X = 4.8;
export const MAP_PLAY_START_Z = 10.5;
export const MAP_PLAY_BOSS_Z = -10.5;

const TEX_W = 1024;
const TEX_H = 2048;

export function getMapMaxRow(map: MapState): number {
  const highest = map.nodes.reduce((m, n) => Math.max(m, n.row), 0);
  return Math.max(1, (map.totalRows ?? highest + 1) - 1);
}

/**
 * Converts a MapNode's normalized (x in 10..90, row in 0..maxRow) into exact
 * Three.js world coordinates on top of ParchmentSurface (X: -4.8..+4.8, Z: +10.5..-10.5).
 */
export function mapNodeToWorld(
  node: Pick<MapNode, 'x' | 'row'>,
  maxRow: number
): [number, number, number] {
  const tX = Math.max(0, Math.min(1, (node.x - 10) / 80));
  const wx = MAP_PLAY_MIN_X + tX * (MAP_PLAY_MAX_X - MAP_PLAY_MIN_X);
  const tZ = Math.max(0, Math.min(1, node.row / Math.max(1, maxRow)));
  const wz = MAP_PLAY_START_Z + tZ * (MAP_PLAY_BOSS_Z - MAP_PLAY_START_Z);
  return [wx, PARCHMENT_SURFACE_Y, wz];
}

/**
 * Converts a MapDecoration's normalized (x in 0..100, y in 0..100) into exact
 * Three.js world coordinates on top of ParchmentSurface.
 */
export function mapDecorationToWorld(
  x: number,
  y: number
): [number, number, number] {
  const wx = -5.05 + (x / 100) * 10.1;
  const wz = 11.2 - (y / 100) * 22.4;
  return [wx, PARCHMENT_SURFACE_Y, wz];
}

/**
 * Maps a Three.js world coordinate on ParchmentSurface to exact 2D Canvas pixel
 * matching table_war_map.glb's 0..1 UVs with texture.flipY = false:
 * - X in [-5.5, +5.5] -> cx in [0, TEX_W]
 * - Z in [-12, +12]   -> cy in [0, TEX_H] (North/Boss at top, South/Start at bottom)
 */
function worldToCanvas(wx: number, wz: number): { cx: number; cy: number } {
  const u = (wx + PARCHMENT_WIDTH_M * 0.5) / PARCHMENT_WIDTH_M;
  const v = (wz + PARCHMENT_LENGTH_M * 0.5) / PARCHMENT_LENGTH_M;
  return {
    cx: u * TEX_W,
    cy: v * TEX_H,
  };
}

interface ParchmentTheme {
  baseTop: string;
  baseMid: string;
  baseBot: string;
  edgeBurn: string;
  stainColor: string;
  inkDark: string;
  inkMuted: string;
  inkFaint: string;
  traversedTrail: string;
  traversedGlow: string;
  availableTrail: string;
  availableGlow: string;
  waxRed: string;
  titleColor: string;
  accentTint: string;
}

function getThemeForAct(act: number): ParchmentTheme {
  if (act === 1) {
    // Floresta Sombria — warm aged ochre / moss campaign parchment
    return {
      baseTop: '#dfd0a8',
      baseMid: '#d3be8f',
      baseBot: '#c4aa76',
      edgeBurn: 'rgba(34, 21, 9, 0.72)',
      stainColor: 'rgba(84, 68, 32, 0.085)',
      inkDark: '#261a0e',
      inkMuted: 'rgba(42, 29, 16, 0.46)',
      inkFaint: 'rgba(42, 29, 16, 0.18)',
      traversedTrail: '#7c3a0d',
      traversedGlow: 'rgba(217, 119, 6, 0.42)',
      availableTrail: '#f59e0b',
      availableGlow: 'rgba(251, 191, 36, 0.78)',
      waxRed: '#8f1d1d',
      titleColor: '#23160a',
      accentTint: 'rgba(38, 72, 46, 0.14)',
    };
  }
  if (act === 2) {
    // Pântano das Cinzas — damp slate-blue vellum
    return {
      baseTop: '#c4d0da',
      baseMid: '#aebcc9',
      baseBot: '#94a4b4',
      edgeBurn: 'rgba(20, 26, 40, 0.76)',
      stainColor: 'rgba(54, 34, 78, 0.09)',
      inkDark: '#17202b',
      inkMuted: 'rgba(23, 32, 43, 0.45)',
      inkFaint: 'rgba(23, 32, 43, 0.18)',
      traversedTrail: '#5b21b6',
      traversedGlow: 'rgba(139, 92, 246, 0.45)',
      availableTrail: '#14b8a6',
      availableGlow: 'rgba(45, 212, 191, 0.8)',
      waxRed: '#7e1d44',
      titleColor: '#131b26',
      accentTint: 'rgba(19, 78, 74, 0.14)',
    };
  }
  if (act === 3) {
    // Cidadela Sombria — charred obsidian-crimson parchment
    return {
      baseTop: '#413235',
      baseMid: '#312327',
      baseBot: '#24181c',
      edgeBurn: 'rgba(10, 4, 6, 0.85)',
      stainColor: 'rgba(120, 20, 32, 0.11)',
      inkDark: '#f2dec5',
      inkMuted: 'rgba(242, 222, 197, 0.36)',
      inkFaint: 'rgba(242, 222, 197, 0.14)',
      traversedTrail: '#f59e0b',
      traversedGlow: 'rgba(245, 158, 11, 0.45)',
      availableTrail: '#fbbf24',
      availableGlow: 'rgba(251, 113, 133, 0.82)',
      waxRed: '#b91c1c',
      titleColor: '#fde6c4',
      accentTint: 'rgba(153, 27, 27, 0.18)',
    };
  }
  // Acts 4+ — Terras Profundas (astral dark parchment)
  return {
    baseTop: '#332948',
    baseMid: '#251d38',
    baseBot: '#1a132a',
    edgeBurn: 'rgba(8, 4, 18, 0.86)',
    stainColor: 'rgba(98, 42, 160, 0.12)',
    inkDark: '#f3e8ff',
    inkMuted: 'rgba(233, 213, 255, 0.38)',
    inkFaint: 'rgba(233, 213, 255, 0.14)',
    traversedTrail: '#fbbf24',
    traversedGlow: 'rgba(251, 191, 36, 0.48)',
    availableTrail: '#fde047',
    availableGlow: 'rgba(192, 132, 252, 0.85)',
    waxRed: '#9333ea',
    titleColor: '#fef08a',
    accentTint: 'rgba(88, 28, 135, 0.2)',
  };
}

function toRoman(num: number): string {
  const pairs: Array<[number, string]> = [
    [10, 'X'],
    [9, 'IX'],
    [5, 'V'],
    [4, 'IV'],
    [1, 'I'],
  ];
  let n = Math.max(1, num);
  let out = '';
  for (const [v, s] of pairs) {
    while (n >= v) {
      out += s;
      n -= v;
    }
  }
  return out;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function computeFutureReachable(map: MapState): Set<string> {
  const byId = new Map(map.nodes.map((n) => [n.id, n]));
  const out = new Set<string>();
  const q = [map.currentNodeId];
  while (q.length > 0) {
    const id = q.shift()!;
    const n = byId.get(id);
    if (!n) continue;
    for (const next of n.connections) {
      if (!out.has(next)) {
        out.add(next);
        q.push(next);
      }
    }
  }
  return out;
}

function drawCompassRose(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  ink: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.28;

  // Concentric rings
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.stroke();

  // 4 minor diagonal points
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66);
    ctx.stroke();
  }

  // 4 major cardinal star points
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.05);
    ctx.lineTo(r * 0.16, 0);
    ctx.lineTo(0, r * 0.12);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(0, -r * 1.05);
    ctx.lineTo(-r * 0.16, 0);
    ctx.lineTo(0, r * 0.12);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('N', 0, -r - 18);
  ctx.fillText('S', 0, r + 18);
  ctx.fillText('L', r + 18, 0);
  ctx.fillText('O', -r - 18, 0);
  ctx.restore();
}

function drawInkTrailBezier(
  ctx: CanvasRenderingContext2D,
  from: MapNode,
  to: MapNode,
  maxRow: number
) {
  const [fx, , fz] = mapNodeToWorld(from, maxRow);
  const [tx, , tz] = mapNodeToWorld(to, maxRow);
  const p0 = worldToCanvas(fx, fz);
  const p3 = worldToCanvas(tx, tz);

  const dy = p3.cy - p0.cy;
  const wobbleDir =
    (from.row * 31 + from.col * 17 + to.col * 13) % 2 === 0 ? 1 : -1;
  const bend = Math.min(44, Math.abs(p3.cx - p0.cx) * 0.16 + 18) * wobbleDir;

  const cx1 = p0.cx + bend;
  const cy1 = p0.cy + dy * 0.35;
  const cx2 = p3.cx - bend * 0.72;
  const cy2 = p0.cy + dy * 0.68;

  ctx.beginPath();
  ctx.moveTo(p0.cx, p0.cy);
  ctx.bezierCurveTo(cx1, cy1, cx2, cy2, p3.cx, p3.cy);
}

/**
 * Generates a crisp 1024x2048 CanvasTexture for ParchmentSurface inside
 * table_war_map.glb containing aged paper grain, burnt edges, compass rose,
 * calligraphic Area Title, ink Bézier trails, glowing available paths, and
 * completed wax "X" stamps.
 */
export function buildParchmentCanvasTexture(
  map: MapState,
  reachableIds: Set<string>
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_W;
  canvas.height = TEX_H;
  const ctx = canvas.getContext('2d')!;

  const act = map.act ?? 1;
  const area = getAreaConfig(act, map.biomeId ?? map.areaId ?? map.areaName);
  const theme = getThemeForAct(act);
  const maxRow = getMapMaxRow(map);
  const rng = seededRand((map.seed ?? 1337) ^ 0x51f15e);

  // 1. Aged parchment base gradient
  const bgGrad = ctx.createLinearGradient(0, 0, TEX_W * 0.35, TEX_H);
  bgGrad.addColorStop(0, theme.baseTop);
  bgGrad.addColorStop(0.52, theme.baseMid);
  bgGrad.addColorStop(1, theme.baseBot);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, TEX_W, TEX_H);

  // 2. Organic blotches, tea-stains & subtle area biome wash
  for (let i = 0; i < 42; i++) {
    const bx = rng() * TEX_W;
    const by = rng() * TEX_H;
    const br = 70 + rng() * 210;
    const g = ctx.createRadialGradient(bx, by, br * 0.1, bx, by, br);
    g.addColorStop(0, i % 4 === 0 ? theme.accentTint : theme.stainColor);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Fine parchment fibers & subtle horizontal scroll-fold creases
  ctx.save();
  ctx.strokeStyle = theme.inkFaint;
  for (let i = 0; i < 160; i++) {
    ctx.globalAlpha = 0.08 + rng() * 0.14;
    ctx.lineWidth = 0.7 + rng() * 1.1;
    const x = rng() * TEX_W;
    const y = rng() * TEX_H;
    const len = 14 + rng() * 48;
    const ang = rng() * Math.PI;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  for (const foldY of [TEX_H * 0.28, TEX_H * 0.54, TEX_H * 0.78]) {
    ctx.globalAlpha = 0.12;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(24, foldY);
    ctx.lineTo(TEX_W - 24, foldY + (rng() - 0.5) * 10);
    ctx.stroke();
  }
  ctx.restore();

  // 4. Burned / darkened antique perimeter vignette
  const edgeSize = 95;
  const topBurn = ctx.createLinearGradient(0, 0, 0, edgeSize);
  topBurn.addColorStop(0, theme.edgeBurn);
  topBurn.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topBurn;
  ctx.fillRect(0, 0, TEX_W, edgeSize);

  const botBurn = ctx.createLinearGradient(0, TEX_H, 0, TEX_H - edgeSize);
  botBurn.addColorStop(0, theme.edgeBurn);
  botBurn.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = botBurn;
  ctx.fillRect(0, TEX_H - edgeSize, TEX_W, edgeSize);

  const leftBurn = ctx.createLinearGradient(0, 0, edgeSize * 0.85, 0);
  leftBurn.addColorStop(0, theme.edgeBurn);
  leftBurn.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = leftBurn;
  ctx.fillRect(0, 0, edgeSize * 0.85, TEX_H);

  const rightBurn = ctx.createLinearGradient(TEX_W, 0, TEX_W - edgeSize * 0.85, 0);
  rightBurn.addColorStop(0, theme.edgeBurn);
  rightBurn.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rightBurn;
  ctx.fillRect(TEX_W - edgeSize * 0.85, 0, edgeSize * 0.85, TEX_H);

  // 5. Ornamental cartographic double-ink frame
  ctx.save();
  ctx.strokeStyle = theme.inkMuted;
  ctx.lineWidth = 3;
  ctx.strokeRect(32, 34, TEX_W - 64, TEX_H - 68);
  ctx.lineWidth = 1.4;
  ctx.strokeRect(42, 44, TEX_W - 84, TEX_H - 88);
  ctx.restore();

  // 6. Top calligraphic Area Title & decorative cartographic rule
  ctx.save();
  ctx.fillStyle = theme.titleColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 22px Georgia, "Times New Roman", serif';
  ctx.globalAlpha = 0.72;
  ctx.fillText(`— ATO ${toRoman(act)} —`, TEX_W / 2, 66);

  ctx.globalAlpha = 0.9;
  ctx.font = 'bold 34px Georgia, "Times New Roman", serif';
  ctx.fillText(area.name.toUpperCase(), TEX_W / 2, 102);

  // Subtle decorative divider beneath title
  ctx.strokeStyle = theme.inkMuted;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(TEX_W / 2 - 190, 124);
  ctx.lineTo(TEX_W / 2 + 190, 124);
  ctx.stroke();
  ctx.restore();

  // 7. Hand-drawn Compass Rose in lower-right & subtle cartography contour rings
  drawCompassRose(ctx, TEX_W - 148, TEX_H - 156, 62, theme.inkDark);

  // Faint elevation contour rings beneath decorations
  if (map.decorations) {
    ctx.save();
    ctx.strokeStyle = theme.inkFaint;
    ctx.lineWidth = 1.2;
    for (const deco of map.decorations) {
      if (deco.kind !== 'mountain') continue;
      const [wx, , wz] = mapDecorationToWorld(deco.x, deco.y);
      const { cx, cy } = worldToCanvas(wx, wz);
      ctx.beginPath();
      ctx.ellipse(cx, cy, 44 * deco.scale, 32 * deco.scale, deco.rotation * 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 8. ALL Ink Bézier Trails between nodes
  const nodeById = new Map(map.nodes.map((n) => [n.id, n]));
  const visitedSet = new Set(map.visitedNodeIds);
  const completedSet = new Set(map.completedNodeIds);
  const futureSet = computeFutureReachable(map);

  // Pass A: Abandoned & Future planning ink trails
  for (const fromNode of map.nodes) {
    for (const targetId of fromNode.connections) {
      const toNode = nodeById.get(targetId);
      if (!toNode) continue;

      const isTraversed = visitedSet.has(fromNode.id) && visitedSet.has(toNode.id);
      const isAvailable =
        fromNode.id === map.currentNodeId && reachableIds.has(toNode.id);
      if (isTraversed || isAvailable) continue;

      const isFuture =
        (fromNode.id === map.currentNodeId || futureSet.has(fromNode.id)) &&
        futureSet.has(toNode.id);

      ctx.save();
      drawInkTrailBezier(ctx, fromNode, toNode, maxRow);
      ctx.lineCap = 'round';
      if (isFuture) {
        ctx.strokeStyle = theme.inkMuted;
        ctx.lineWidth = 4.2;
        ctx.setLineDash([12, 11]);
      } else {
        ctx.strokeStyle = theme.inkFaint;
        ctx.lineWidth = 2.8;
        ctx.setLineDash([8, 13]);
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  // Pass B: Traversed trails (bold solid dark/golden ink)
  for (const fromNode of map.nodes) {
    for (const targetId of fromNode.connections) {
      const toNode = nodeById.get(targetId);
      if (!toNode) continue;
      const isTraversed = visitedSet.has(fromNode.id) && visitedSet.has(toNode.id);
      if (!isTraversed) continue;

      ctx.save();
      drawInkTrailBezier(ctx, fromNode, toNode, maxRow);
      ctx.lineCap = 'round';
      ctx.strokeStyle = theme.traversedGlow;
      ctx.lineWidth = 11;
      ctx.stroke();

      ctx.strokeStyle = theme.traversedTrail;
      ctx.lineWidth = 5.2;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Pass C: Currently Available trails (glowing bright golden dashed ink!)
  for (const fromNode of map.nodes) {
    if (fromNode.id !== map.currentNodeId) continue;
    for (const targetId of fromNode.connections) {
      if (!reachableIds.has(targetId)) continue;
      const toNode = nodeById.get(targetId);
      if (!toNode) continue;

      ctx.save();
      drawInkTrailBezier(ctx, fromNode, toNode, maxRow);
      ctx.lineCap = 'round';
      ctx.shadowColor = theme.availableGlow;
      ctx.shadowBlur = 16;
      ctx.strokeStyle = theme.availableGlow;
      ctx.lineWidth = 11;
      ctx.setLineDash([16, 10]);
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.strokeStyle = theme.availableTrail;
      ctx.lineWidth = 5.5;
      ctx.setLineDash([16, 10]);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 9. Ink Base Rings & Completed Wax "X" Stamps under Nodes
  for (const node of map.nodes) {
    const [wx, , wz] = mapNodeToWorld(node, maxRow);
    const { cx, cy } = worldToCanvas(wx, wz);
    const isCompleted = completedSet.has(node.id);
    const isCurrent = node.id === map.currentNodeId;
    const isBoss = node.type === 'boss';

    ctx.save();
    // Subtle hand-drawn circular ink site ring
    ctx.strokeStyle = isCurrent
      ? theme.availableTrail
      : isCompleted
      ? theme.traversedTrail
      : theme.inkMuted;
    ctx.lineWidth = isBoss ? 4.5 : 2.6;
    ctx.beginPath();
    ctx.arc(cx, cy, isBoss ? 42 : 24, 0, Math.PI * 2);
    ctx.stroke();

    // Inner parchment clearing wash
    ctx.fillStyle = isCurrent
      ? 'rgba(245, 158, 11, 0.16)'
      : 'rgba(20, 12, 5, 0.08)';
    ctx.fill();

    // Stamp a crisp wax seal & bold "X" over completed nodes (except start)
    if (isCompleted && node.type !== 'start') {
      ctx.fillStyle = theme.waxRed;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 0.92;
      ctx.strokeStyle = '#f8ebd0';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy - 8);
      ctx.lineTo(cx + 8, cy + 8);
      ctx.moveTo(cx + 8, cy - 8);
      ctx.lineTo(cx - 8, cy + 8);
      ctx.stroke();
    }
    ctx.restore();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.flipY = false; // Exact match for Blender glTF UVs!
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}
