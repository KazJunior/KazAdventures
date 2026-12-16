import { Router } from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.js';
import { players } from '../db/schema.js';
import { requireAuth } from '../middleware/requireAuth.js';
import {
  compareSecret,
  generateRecoveryKey,
  getActiveRunSummaryForPlayer,
  getDiscoveredRecipesForPlayer,
  getUnlockedClassesForPlayer,
  hashSecret,
  normalizeRecoveryKey,
  normalizeSecurityAnswer,
  signAuthToken,
} from '../utils/auth.js';

const router = Router();

const MAX_RESET_ATTEMPTS = 5;
const RESET_LOCKOUT_MS = 15 * 60 * 1000; // 15 minutes

const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Nome de usuário deve ter entre 3 e 20 caracteres.')
  .max(20, 'Nome de usuário deve ter entre 3 e 20 caracteres.')
  .regex(
    /^[a-zA-Z0-9_]+$/,
    'Nome de usuário deve conter apenas letras, números e underscore (_).'
  );

const passwordSchema = z
  .string()
  .min(6, 'A senha deve ter no mínimo 6 caracteres.')
  .max(128, 'A senha excede o limite de caracteres.');

const registerSchema = z.object({
  username: usernameSchema,
  email: z
    .union([z.string().trim().email('E-mail inválido.'), z.literal('')])
    .optional(),
  password: passwordSchema,
  securityQuestion: z
    .string()
    .trim()
    .min(3, 'Informe uma pergunta de segurança válida.')
    .max(200, 'Pergunta de segurança muito longa.'),
  securityAnswer: z
    .string()
    .trim()
    .min(1, 'A resposta de segurança não pode ficar vazia.')
    .max(200, 'Resposta de segurança muito longa.'),
});

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Informe o nome de usuário.'),
  password: z.string().min(1, 'Informe a senha.'),
});

const recoveryLookupSchema = z.object({
  username: z.string().trim().min(1, 'Informe o nome de usuário.'),
});

const recoveryResetSchema = z.object({
  username: z.string().trim().min(1, 'Informe o nome de usuário.'),
  method: z.enum(['question', 'key']),
  proof: z.string().trim().min(1, 'Informe a resposta ou chave de recuperação.'),
  newPassword: passwordSchema,
});

// POST /api/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error:
          parsed.error.issues[0]?.message ??
          'Dados inválidos para cadastro.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const { username, password, securityQuestion, securityAnswer } = parsed.data;
    const normalizedEmail =
      parsed.data.email && parsed.data.email.trim().length > 0
        ? parsed.data.email.trim().toLowerCase()
        : null;

    // Check existing player by username
    const [existingByUsername] = await db
      .select()
      .from(players)
      .where(eq(players.username, username))
      .limit(1);

    if (existingByUsername && existingByUsername.passwordHash) {
      res.status(409).json({
        code: 'USERNAME_TAKEN',
        error: 'Nome de usuário já está em uso.',
      });
      return;
    }

    // Check email uniqueness if provided
    if (normalizedEmail) {
      const [existingByEmail] = await db
        .select({ id: players.id })
        .from(players)
        .where(eq(players.email, normalizedEmail))
        .limit(1);

      if (
        existingByEmail &&
        (!existingByUsername || existingByEmail.id !== existingByUsername.id)
      ) {
        res.status(409).json({
          code: 'EMAIL_TAKEN',
          error: 'Este e-mail já está vinculado a outra conta.',
        });
        return;
      }
    }

    const recoveryKey = generateRecoveryKey();
    const [passwordHash, securityAnswerHash, recoveryKeyHash] =
      await Promise.all([
        hashSecret(password),
        hashSecret(normalizeSecurityAnswer(securityAnswer)),
        hashSecret(normalizeRecoveryKey(recoveryKey)),
      ]);

    const now = new Date();
    let playerRow;
    let legacyClaimed = false;

    if (existingByUsername && !existingByUsername.passwordHash) {
      // Claim/activate legacy account keeping all previous runs intact
      legacyClaimed = true;
      const [updated] = await db
        .update(players)
        .set({
          email: normalizedEmail ?? existingByUsername.email,
          passwordHash,
          securityQuestion,
          securityAnswerHash,
          recoveryKeyHash,
          failedResetAttempts: 0,
          resetLockedUntil: null,
          lastLoginAt: now,
        })
        .where(eq(players.id, existingByUsername.id))
        .returning();
      playerRow = updated;
    } else {
      const [created] = await db
        .insert(players)
        .values({
          username,
          email: normalizedEmail,
          passwordHash,
          securityQuestion,
          securityAnswerHash,
          recoveryKeyHash,
          failedResetAttempts: 0,
          resetLockedUntil: null,
          lastLoginAt: now,
        })
        .returning();
      playerRow = created;
    }

    const [unlockedClasses, discoveredRecipes] = await Promise.all([
      getUnlockedClassesForPlayer(playerRow.id),
      getDiscoveredRecipesForPlayer(playerRow.id),
    ]);
    const token = signAuthToken({
      id: playerRow.id,
      username: playerRow.username,
    });

    res.status(201).json({
      token,
      user: {
        id: playerRow.id,
        username: playerRow.username,
        email: playerRow.email ?? null,
      },
      recoveryKey,
      legacyClaimed,
      unlockedClasses,
      discoveredRecipes,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Dados inválidos para login.',
      });
      return;
    }

    const { username, password } = parsed.data;
    const [player] = await db
      .select()
      .from(players)
      .where(eq(players.username, username))
      .limit(1);

    if (!player) {
      res.status(401).json({
        code: 'INVALID_CREDENTIALS',
        error: 'Usuário ou senha inválidos.',
      });
      return;
    }

    // Legacy account without password_hash: guide frontend to claim/set password
    if (!player.passwordHash) {
      res.status(403).json({
        code: 'LEGACY_ACCOUNT_NEEDS_PASSWORD',
        error:
          'Esta conta antiga ainda não tem senha definida. Cadastre uma senha usando este mesmo nome de usuário para manter suas jornadas.',
      });
      return;
    }

    const passwordValid = await compareSecret(password, player.passwordHash);
    if (!passwordValid) {
      res.status(401).json({
        code: 'INVALID_CREDENTIALS',
        error: 'Usuário ou senha inválidos.',
      });
      return;
    }

    await db
      .update(players)
      .set({ lastLoginAt: new Date() })
      .where(eq(players.id, player.id));

    const [activeRunSummary, unlockedClasses, discoveredRecipes] =
      await Promise.all([
        getActiveRunSummaryForPlayer(player.id),
        getUnlockedClassesForPlayer(player.id),
        getDiscoveredRecipesForPlayer(player.id),
      ]);
    const token = signAuthToken({
      id: player.id,
      username: player.username,
    });

    res.json({
      token,
      user: {
        id: player.id,
        username: player.username,
        email: player.email ?? null,
      },
      activeRunSummary,
      unlockedClasses,
      discoveredRecipes,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const authUser = req.user!;
    const [player] = await db
      .select({
        id: players.id,
        username: players.username,
        email: players.email,
      })
      .from(players)
      .where(eq(players.id, authUser.id))
      .limit(1);

    if (!player) {
      res.status(401).json({ error: 'Conta não encontrada.' });
      return;
    }

    const [activeRunSummary, unlockedClasses, discoveredRecipes] =
      await Promise.all([
        getActiveRunSummaryForPlayer(player.id),
        getUnlockedClassesForPlayer(player.id),
        getDiscoveredRecipesForPlayer(player.id),
      ]);

    res.json({
      user: {
        id: player.id,
        username: player.username,
        email: player.email ?? null,
      },
      activeRunSummary,
      unlockedClasses,
      discoveredRecipes,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/recovery/lookup
router.post('/recovery/lookup', async (req, res, next) => {
  try {
    const parsed = recoveryLookupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Informe o nome de usuário.',
      });
      return;
    }

    const [player] = await db
      .select({
        passwordHash: players.passwordHash,
        securityQuestion: players.securityQuestion,
      })
      .from(players)
      .where(eq(players.username, parsed.data.username))
      .limit(1);

    if (!player || !player.passwordHash || !player.securityQuestion) {
      res.json({
        exists: false,
        securityQuestion: null,
      });
      return;
    }

    res.json({
      exists: true,
      securityQuestion: player.securityQuestion,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/recovery/reset
router.post('/recovery/reset', async (req, res, next) => {
  try {
    const parsed = recoveryResetSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error:
          parsed.error.issues[0]?.message ??
          'Dados inválidos para recuperação de senha.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const { username, method, proof, newPassword } = parsed.data;
    const [player] = await db
      .select()
      .from(players)
      .where(eq(players.username, username))
      .limit(1);

    if (!player || !player.passwordHash) {
      res.status(400).json({
        error: 'Não foi possível validar os dados de recuperação.',
      });
      return;
    }

    // Check brute-force lockout window (15 minutes after 5 failed attempts)
    const now = Date.now();
    if (player.resetLockedUntil && player.resetLockedUntil.getTime() > now) {
      const remainingMinutes = Math.max(
        1,
        Math.ceil((player.resetLockedUntil.getTime() - now) / 60000)
      );
      res.status(429).json({
        code: 'RESET_LOCKED',
        error: `Muitas tentativas inválidas. Recuperação bloqueada por mais ${remainingMinutes} minuto(s).`,
        lockedUntil: player.resetLockedUntil.toISOString(),
      });
      return;
    }

    // If a previous lockout expired, start fresh from 0
    const currentAttempts =
      player.resetLockedUntil && player.resetLockedUntil.getTime() <= now
        ? 0
        : player.failedResetAttempts ?? 0;

    let isProofValid = false;
    if (method === 'question' && player.securityAnswerHash) {
      isProofValid = await compareSecret(
        normalizeSecurityAnswer(proof),
        player.securityAnswerHash
      );
    } else if (method === 'key' && player.recoveryKeyHash) {
      isProofValid = await compareSecret(
        normalizeRecoveryKey(proof),
        player.recoveryKeyHash
      );
    }

    if (!isProofValid) {
      const nextAttempts = currentAttempts + 1;
      if (nextAttempts >= MAX_RESET_ATTEMPTS) {
        const lockUntil = new Date(now + RESET_LOCKOUT_MS);
        await db
          .update(players)
          .set({
            failedResetAttempts: nextAttempts,
            resetLockedUntil: lockUntil,
          })
          .where(eq(players.id, player.id));

        res.status(429).json({
          code: 'RESET_LOCKED',
          error:
            'Limite de 5 tentativas inválidas atingido. Recuperação bloqueada por 15 minutos.',
          lockedUntil: lockUntil.toISOString(),
        });
        return;
      }

      await db
        .update(players)
        .set({
          failedResetAttempts: nextAttempts,
          resetLockedUntil: null,
        })
        .where(eq(players.id, player.id));

      res.status(401).json({
        code: 'INVALID_RECOVERY_PROOF',
        error: 'Resposta ou chave de recuperação inválida.',
        remainingAttempts: MAX_RESET_ATTEMPTS - nextAttempts,
      });
      return;
    }

    // Valid proof: update password, reset attempts, and rotate recoveryKey!
    const newRecoveryKey = generateRecoveryKey();
    const [newPasswordHash, newRecoveryKeyHash] = await Promise.all([
      hashSecret(newPassword),
      hashSecret(normalizeRecoveryKey(newRecoveryKey)),
    ]);

    await db
      .update(players)
      .set({
        passwordHash: newPasswordHash,
        recoveryKeyHash: newRecoveryKeyHash,
        failedResetAttempts: 0,
        resetLockedUntil: null,
      })
      .where(eq(players.id, player.id));

    res.json({
      success: true,
      message:
        'Senha redefinida com sucesso! Guarde sua nova chave de recuperação em local seguro.',
      recoveryKey: newRecoveryKey,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
