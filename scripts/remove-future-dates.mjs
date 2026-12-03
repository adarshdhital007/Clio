#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dataDir = path.join(root, 'data/play-counts');
const jsonPath = path.join(dataDir, 'listening-history.json');

try {
  const store = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const entries = store?.entries || {};
  const entryList = Object.entries(entries);
  
  const now = Date.now();
  console.log(`Current entries: ${entryList.length}`);
  console.log(`Current time: ${new Date(now).toISOString()}`);
  
  // Filter out future entries
  const validEntries = entryList.filter(([_, entry]) => entry.lastPlayed <= now);
  const futureEntries = entryList.filter(([_, entry]) => entry.lastPlayed > now);
  
  console.log(`Valid entries (past/present): ${validEntries.length}`);
  console.log(`Future entries (removed): ${futureEntries.length}`);
  
  if (futureEntries.length > 0) {
    console.log('\nSample future dates:');
    futureEntries.slice(0, 5).forEach(([trackId, entry]) => {
      console.log(`  ${new Date(entry.lastPlayed).toISOString()} - ${entry.title}`);
    });
  }
  
  // Keep only valid entries
  store.entries = Object.fromEntries(validEntries);
  
  writeFileSync(jsonPath, JSON.stringify(store, null, 2));
  console.log(`\n✓ Updated ${jsonPath}`);
  console.log(`✓ Removed ${futureEntries.length} future entries`);
  
} catch (error) {
  console.error(`Error:`, error.message);
  process.exit(1);
}
