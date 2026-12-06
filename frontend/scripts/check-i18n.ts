import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const messagesDir = resolve(process.cwd(), 'messages');
const viDir = join(messagesDir, 'vi');
const enDir = join(messagesDir, 'en');

function collectKeys(obj: unknown, prefix = ''): string[] {
  if (typeof obj !== 'object' || obj === null || Array.isArray(obj)) {
    return [prefix];
  }
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    const nextPrefix = prefix ? `${prefix}.${k}` : k;
    keys.push(...collectKeys(v, nextPrefix));
  }
  return keys;
}

const viFiles = readdirSync(viDir)
  .filter((f) => f.endsWith('.json'))
  .sort();
const enFiles = readdirSync(enDir)
  .filter((f) => f.endsWith('.json'))
  .sort();

let hasError = false;

if (JSON.stringify(viFiles) !== JSON.stringify(enFiles)) {
  console.error('Mismatch in i18n namespace files between vi/ and en/:', {
    viFiles,
    enFiles,
  });
  hasError = true;
}

for (const file of viFiles) {
  const enFilePath = join(enDir, file);
  const viFilePath = join(viDir, file);
  const viJson = JSON.parse(readFileSync(viFilePath, 'utf8')) as unknown;
  const enJson = JSON.parse(readFileSync(enFilePath, 'utf8')) as unknown;

  const viKeys = new Set(collectKeys(viJson));
  const enKeys = new Set(collectKeys(enJson));

  for (const key of viKeys) {
    if (!enKeys.has(key)) {
      console.error(`[${file}] Missing key in en: ${key}`);
      hasError = true;
    }
  }
  for (const key of enKeys) {
    if (!viKeys.has(key)) {
      console.error(`[${file}] Missing key in vi: ${key}`);
      hasError = true;
    }
  }
}

if (hasError) {
  process.exit(1);
}

console.log(
  `i18n parity check passed across ${viFiles.length} namespaces: ${viFiles.join(', ')}`,
);
