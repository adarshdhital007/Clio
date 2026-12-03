#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { hydrateStoreFromR2, isR2Enabled } from '../web/server/play-counts-r2.mjs';
import { loadStore } from '../web/server/play-counts-store.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const envPath = path.join(rootDir, '.env');

if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, 'utf8');
  for (const line of envContent.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const [key, ...valueParts] = trimmed.split('=');
    if (key && valueParts.length) {
      process.env[key.trim()] = valueParts.join('=').trim();
    }
  }
}

async function pullListeningHistory() {
  if (!isR2Enabled()) {
    console.error('R2 credentials not set in .env');
    process.exit(1);
  }

  const dataDir = path.join(rootDir, 'data', 'play-counts');

  try {
    console.log('Fetching listening-history.json from R2...');
    await hydrateStoreFromR2(dataDir);
    
    const store = loadStore(path.join(dataDir, 'listening-history.json'));
    const entryCount = Object.keys(store.entries || {}).length;
    
    console.log(`✓ Pulled ${entryCount} entries`);
    console.log(`✓ Saved to ${dataDir}/listening-history.json`);
  } catch (error) {
    console.error('Failed to pull listening history:', error.message);
    process.exit(1);
  }
}

pullListeningHistory();
