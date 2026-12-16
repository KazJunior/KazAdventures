import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import authRouter from './routes/auth.js';
import playersRouter from './routes/players.js';
import runsRouter from './routes/runs.js';
import roomsRouter from './routes/rooms.js';
import inventoryRouter from './routes/inventory.js';
import forgeRouter from './routes/forge.js';
import leaderboardRouter from './routes/leaderboard.js';
import { getJwtSecret } from './utils/auth.js';
import { seedCraftingRecipes } from './db/seedCraftingRecipes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const app = express();
const PORT = Number(process.env.PORT ?? 3001);

const normalizeOrigin = (url: string) => url.trim().replace(/\/+$/, '');

const allowedOrigins = Array.from(
  new Set(
    [
      ...(process.env.CLIENT_URL ? process.env.CLIENT_URL.split(',') : []),
      'https://kaz-adventures-psi.vercel.app',
      'https://kaz-adventures-kazjuniors-projects.vercel.app',
      'http://localhost:5173',
      'http://127.0.0.1:5173',
    ]
      .map(normalizeOrigin)
      .filter(Boolean)
  )
);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser / same-origin proxy requests (no Origin header)
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = normalizeOrigin(origin);
      if (allowedOrigins.includes(normalized)) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
  })
);
app.use(express.json());

app.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'kaz-adventures-api',
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'kaz-adventures-api',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRouter);
app.use('/api/players', playersRouter);
app.use('/api/runs', runsRouter);
app.use('/api/rooms', roomsRouter);
app.use('/api/inventory', inventoryRouter);
app.use('/api/forge', forgeRouter);
app.use('/api/leaderboard', leaderboardRouter);

// Error handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[API Error]', err);
  const message =
    err instanceof Error ? err.message : 'Erro interno do servidor';
  res.status(500).json({ error: message });
});

// Validate JWT_SECRET configuration on startup (warns in dev if missing)
getJwtSecret();

// Idempotent seed of all 18 crafting recipes on startup / cold start
void seedCraftingRecipes();

if (process.env.VERCEL !== '1') {
  app.listen(PORT, () => {
    console.log(`⚔️  KazAdventures API rodando em http://localhost:${PORT}`);
  });
}

export default app;
