#!/usr/bin/env node
// Upload data/play-counts/listening-history.json to Cloudflare R2.
//   pnpm post-history

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dataDir = path.join(root, 'data/play-counts');
const jsonPath = path.join(dataDir, 'listening-history.json');

function loadEnv(file) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return;
  }
  for (const line of text.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = value;
  }
}

loadEnv(path.join(root, '.env'));

if (!process.env.R2_ACCESS_KEY_ID?.trim() || !process.env.R2_SECRET_ACCESS_KEY?.trim()) {
  console.error('Missing R2_ACCESS_KEY_ID or R2_SECRET_ACCESS_KEY in .env');
  process.exit(1);
}

let store;
try {
  store = JSON.parse(readFileSync(jsonPath, 'utf8'));
} catch (error) {
  console.error(`Invalid JSON in ${jsonPath}: ${error.message}`);
  process.exit(1);
}

const count =
  store?.entries && typeof store.entries === 'object' ? Object.keys(store.entries).length : 0;
if (count === 0) {
  console.error('listening-history.json has no entries. Refusing to overwrite the remote file.');
  process.exit(1);
}

const { syncPlayCountsToR2 } = await import('../web/server/play-counts-r2.mjs');

try {
  const result = await syncPlayCountsToR2(dataDir, { force: true });
  if (!result?.url) {
    console.error(result?.reason ? `Upload skipped: ${result.reason}` : 'Upload failed');
    process.exit(1);
  }
  console.log(`Posted ${count} entries.`);
  console.log(result.url);
} catch (error) {
  console.error(error.message || error);
  process.exit(1);
}
