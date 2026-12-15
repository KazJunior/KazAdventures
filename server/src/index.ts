import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response, type NextFunction } from 'express';
import cors from 'cors';
import authRouter from './routes/auth.js';
import runsRouter from './routes/runs.js';
import leaderboardRouter from './routes/leaderboard.js';
import { getJwtSecret } from './utils/auth.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const app = express();
const PORT = Number(process.env.PORT ?? 3001);
const CLIENT_URL = process.env.CLIENT_URL ?? 'http://localhost:5173';

app.use(
  cors({
    origin: [CLIENT_URL, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
  })
);
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'kaz-adventures-api',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/auth', authRouter);
app.use('/api/runs', runsRouter);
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

app.listen(PORT, () => {
  console.log(`⚔️  KazAdventures API rodando em http://localhost:${PORT}`);
});
