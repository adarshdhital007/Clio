#!/usr/bin/env node
// Test if Vercel Blob sync works with current environment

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
console.log('BLOB_READ_WRITE_TOKEN:', process.env.BLOB_READ_WRITE_TOKEN ? 'LOADED ✓' : 'MISSING ✗');
console.log('VERCEL_BLOB_PATHNAME:', process.env.VERCEL_BLOB_PATHNAME || 'listening-history.json (default)');
console.log('');

if (!process.env.BLOB_READ_WRITE_TOKEN) {
  console.error('✗ Token not loaded! Check .env file.');
  process.exit(1);
}

// Now test actual sync
console.log('=== Testing Sync ===');

const dataDir = resolve(__dirname, 'data/play-counts');

try {
  const { syncPlayCountsToVercelBlob } = await import('./web/server/play-counts-vercel-blob.mjs');
  
  console.log('Syncing to Vercel Blob...');
  const result = await syncPlayCountsToVercelBlob(dataDir, { force: true });
  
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
