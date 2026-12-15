import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from './schema.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root .env (works whether executed from repo root or /server)
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error(
    'DATABASE_URL não definida. Copie .env.example para .env e informe a URL do NeonDB.'
  );
}

const sql = neon(databaseUrl);
export const db = drizzle(sql, { schema });
export { schema };
