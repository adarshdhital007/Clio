#!/usr/bin/env node
// Upload listening-history.json to Cloudflare R2.

import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';
import { readFileSync } from 'fs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load .env from root manually
const envFile = resolve(__dirname, '.env');
const envContent = readFileSync(envFile, 'utf8');
envContent.split('\n').forEach(line => {
  const match = line.match(/^([^#][^=]+)=(.+)$/);
  if (match) {
    process.env[match[1].trim()] = match[2].trim();
  }
});

console.log('=== Environment Check ===');
console.log('R2_ACCESS_KEY_ID:', process.env.R2_ACCESS_KEY_ID ? 'LOADED' : 'MISSING');
console.log('R2 bucket: music-store / listening-history.json');
console.log('');

if (!process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) {
  console.error('R2 credentials not loaded. Check .env.');
  process.exit(1);
}

// Now test actual sync
console.log('=== Testing Sync ===');

const dataDir = resolve(__dirname, 'data/play-counts');

try {
  const { syncPlayCountsToR2 } = await import('./web/server/play-counts-r2.mjs');

  console.log('Syncing to R2...');
  const result = await syncPlayCountsToR2(dataDir, { force: true });
  
  if (result?.skipped) {
    console.log(`⚠ Skipped: ${result.reason}`);
  } else if (result?.url) {
    console.log(`✓ Success! Synced to: ${result.url}`);
  } else {
    console.log('✗ Sync returned no result');
  }
  
} catch (error) {
  console.error('✗ Sync failed:', error.message);
  console.error(error);
  process.exit(1);
}
