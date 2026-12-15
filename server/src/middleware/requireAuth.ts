import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.js';
import { players } from '../db/schema.js';
import { verifyAuthToken } from '../utils/auth.js';

export interface AuthenticatedUser {
  id: string;
  username: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function requireAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      code: 'AUTH_REQUIRED',
      error: 'Autenticação necessária. Envie o token Bearer.',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({
      code: 'AUTH_REQUIRED',
      error: 'Token de autenticação ausente.',
    });
    return;
  }

  try {
    const payload = verifyAuthToken(token);
    const [player] = await db
      .select({ id: players.id, username: players.username })
      .from(players)
      .where(eq(players.id, payload.id))
      .limit(1);

    if (!player) {
      res.status(401).json({
        code: 'INVALID_TOKEN',
        error: 'Conta associada ao token não encontrada.',
      });
      return;
    }

    req.user = {
      id: player.id,
      username: player.username,
    };
    next();
  } catch {
    res.status(401).json({
      code: 'INVALID_TOKEN',
      error: 'Sessão inválida ou expirada. Faça login novamente.',
    });
  }
}
