import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import {
  playerDiscoveredRecipes,
  playerUnlockedClasses,
  runs,
} from '../db/schema.js';
import {
  STARTER_CLASS_IDS,
  type ActiveRunSummaryDTO,
  type HeroClassId,
} from '../../../shared/types/index.js';
import { STARTER_RECIPE_IDS } from '../../../shared/data/itemsAndCrafting.js';

const BCRYPT_SALT_ROUNDS = 10;
const DEV_FALLBACK_JWT_SECRET = 'kaz-adventures-dev-only-jwt-secret-change-me';
// 32 readable uppercase alphanumeric characters (excludes 0, O, 1, I)
const RECOVERY_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

let warnedMissingJwtSecret = false;

export interface AuthTokenPayload {
  id: string;
  username: string;
}

export function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error(
      'JWT_SECRET não definido ou muito curto em produção. Configure JWT_SECRET no ambiente.'
    );
  }

  if (!warnedMissingJwtSecret) {
    warnedMissingJwtSecret = true;
    console.warn(
      '⚠️  [Auth] JWT_SECRET não definido no .env — usando fallback inseguro APENAS para desenvolvimento.'
    );
  }
  return DEV_FALLBACK_JWT_SECRET;
}

export function signAuthToken(payload: AuthTokenPayload): string {
  return jwt.sign(
    { sub: payload.id, username: payload.username },
    getJwtSecret(),
    { expiresIn: '7d' }
  );
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, getJwtSecret());
  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    typeof decoded.sub !== 'string' ||
    typeof (decoded as { username?: unknown }).username !== 'string'
  ) {
    throw new Error('Token JWT com payload inválido');
  }
  return {
    id: decoded.sub,
    username: (decoded as { username: string }).username,
  };
}

/**
 * Generates a unique, human-readable recovery key in format KAZ-XXXX-XXXX
 * using cryptographically random bytes and an unambiguous 32-char alphabet (no 0/O/1/I).
 */
export function generateRecoveryKey(): string {
  const bytes = crypto.randomBytes(8);
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i++) {
    part1 += RECOVERY_ALPHABET[bytes[i] & 31];
  }
  for (let i = 4; i < 8; i++) {
    part2 += RECOVERY_ALPHABET[bytes[i] & 31];
  }
  return `KAZ-${part1}-${part2}`;
}

export async function hashSecret(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_SALT_ROUNDS);
}

export async function compareSecret(
  plain: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function normalizeSecurityAnswer(answer: string): string {
  return answer.trim().toLowerCase();
}

export function normalizeRecoveryKey(key: string): string {
  return key.trim().toUpperCase();
}

export async function getActiveRunSummaryForPlayer(
  playerId: string
): Promise<ActiveRunSummaryDTO | null> {
  const [activeRun] = await db
    .select()
    .from(runs)
    .where(and(eq(runs.playerId, playerId), eq(runs.status, 'active')))
    .orderBy(desc(runs.updatedAt))
    .limit(1);

  if (!activeRun) return null;

  return {
    id: activeRun.id,
    currentAct: activeRun.currentAct ?? 1,
    biome: activeRun.biome,
    currentStage: activeRun.currentStage,
    maxStages: activeRun.maxStages,
    className: activeRun.className,
    level: activeRun.level,
    gold: activeRun.gold,
    updatedAt: activeRun.updatedAt.toISOString(),
  };
}

/**
 * Returns the 4 starter classes (always unlocked for every account) merged with
 * any extra unlockable classes recorded in player_unlocked_classes.
 */
export async function getUnlockedClassesForPlayer(
  playerId: string
): Promise<HeroClassId[]> {
  const rows = await db
    .select({ classId: playerUnlockedClasses.classId })
    .from(playerUnlockedClasses)
    .where(eq(playerUnlockedClasses.playerId, playerId));

  const set = new Set<HeroClassId>(STARTER_CLASS_IDS);
  for (const row of rows) {
    if (row.classId) {
      set.add(row.classId);
    }
  }
  return Array.from(set);
}

export const getPlayerUnlockedClasses = getUnlockedClassesForPlayer;

/**
 * Returns the 3 starter crafting recipes (always known) merged with all
 * recipes discovered by the player in `player_discovered_recipes`.
 */
export async function getDiscoveredRecipesForPlayer(
  playerId: string
): Promise<string[]> {
  const rows = await db
    .select({ recipeId: playerDiscoveredRecipes.recipeId })
    .from(playerDiscoveredRecipes)
    .where(eq(playerDiscoveredRecipes.playerId, playerId));

  const set = new Set<string>(STARTER_RECIPE_IDS);
  for (const row of rows) {
    if (row.recipeId) {
      set.add(row.recipeId);
    }
  }
  return Array.from(set);
}
