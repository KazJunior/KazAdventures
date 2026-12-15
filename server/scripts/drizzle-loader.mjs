import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const serverPkgUrl = pathToFileURL(path.resolve(__dirname, '../package.json')).href;

const hooksCode = `
export async function resolve(specifier, context, nextResolve) {
  try {
    return await nextResolve(specifier, context);
  } catch (err) {
    if (!specifier.startsWith('.') && !specifier.startsWith('/') && !specifier.startsWith('file:') && !specifier.startsWith('node:')) {
      return await nextResolve(specifier, { ...context, parentURL: ${JSON.stringify(serverPkgUrl)} });
    }
    throw err;
  }
}
`;

register(`data:text/javascript;base64,${Buffer.from(hooksCode).toString('base64')}`);
