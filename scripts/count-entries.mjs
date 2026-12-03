#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dataDir = path.join(root, 'data/play-counts');
const jsonPath = path.join(dataDir, 'listening-history.json');

try {
  const store = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const entries = store?.entries || {};
  const count = Object.keys(entries).length;
  
  console.log(`Total entries: ${count}`);
  
  // Also show total plays
  const totalPlays = Object.values(entries).reduce((sum, entry) => sum + (entry.plays || 0), 0);
  console.log(`Total plays: ${totalPlays}`);
  
} catch (error) {
  console.error(`Error reading ${jsonPath}:`, error.message);
  process.exit(1);
}
