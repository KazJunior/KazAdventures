import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverDir = path.resolve(__dirname, '..');
const rootDir = path.resolve(serverDir, '..');

const candidates = [
  path.resolve(serverDir, 'node_modules/drizzle-kit/bin.cjs'),
  path.resolve(rootDir, 'node_modules/drizzle-kit/bin.cjs'),
];
const drizzleBin = candidates.find((p) => fs.existsSync(p));

if (!drizzleBin) {
  console.error('drizzle-kit não encontrado. Execute npm install na raiz do projeto.');
  process.exit(1);
}

const loaderUrl = pathToFileURL(path.resolve(__dirname, 'drizzle-loader.mjs')).href;
const nodePaths = [
  path.resolve(serverDir, 'node_modules'),
  path.resolve(rootDir, 'node_modules'),
];

const args = process.argv.slice(2);
const result = spawnSync(
  process.execPath,
  ['--import', loaderUrl, drizzleBin, ...args],
  {
    cwd: serverDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_PATH: nodePaths.join(path.delimiter),
    },
  }
);

process.exit(result.status ?? 1);
