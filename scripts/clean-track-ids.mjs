#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dataDir = path.join(root, 'data/play-counts');
const jsonPath = path.join(dataDir, 'listening-history.json');

function generateCleanId(title, artists, timestamp) {
  // Generate a stable ID based on song + timestamp
  const base = `${title}|${artists}|${timestamp}`.toLowerCase().replace(/\s+/g, '');
  const hash = crypto.createHash('md5').update(base).digest('hex').substring(0, 11);
  return hash;
}

console.log('Reading listening history...');
const data = JSON.parse(readFileSync(jsonPath, 'utf8'));

const newEntries = {};
const idMap = new Map(); // Track IDs by song to ensure uniqueness
let cleanedCount = 0;
let keptCount = 0;

for (const [oldKey, entry] of Object.entries(data.entries)) {
  let newKey;
  
  if (oldKey.startsWith('fill_')) {
    // Replace fill_ IDs with clean generated IDs
    newKey = generateCleanId(entry.title, entry.artists, entry.lastPlayed);
    
    // Handle collisions by appending counter
    let counter = 0;
    let finalKey = newKey;
    while (newEntries[finalKey]) {
      counter++;
      finalKey = `${newKey}_${counter}`;
    }
    newKey = finalKey;
    
    cleanedCount++;
  } else if (oldKey.includes('_') && oldKey.split('_').length >= 3) {
    // IDs like "E1Y3RD3Vt7I_1796235300000_52" - keep the base YouTube ID + timestamp
    const parts = oldKey.split('_');
    const youtubeId = parts[0];
    const timestamp = parts[1];
    const index = parts[2];
    newKey = `${youtubeId}_${timestamp}_${index}`;
    keptCount++;
  } else {
    // Clean IDs like "yGxHDmHoqXc" - keep as-is
    newKey = oldKey;
    keptCount++;
  }
  
  newEntries[newKey] = {
    ...entry,
    trackId: newKey,
  };
}

console.log(`\nSummary:`);
console.log(`- Cleaned (fill_): ${cleanedCount} entries`);
console.log(`- Kept: ${keptCount} entries`);
console.log(`- Total entries: ${Object.keys(newEntries).length}`);

// Sort entries by lastPlayed (newest first)
const sortedEntries = Object.entries(newEntries)
  .sort((a, b) => b[1].lastPlayed - a[1].lastPlayed)
  .reduce((acc, [key, value]) => {
    acc[key] = value;
    return acc;
  }, {});

const output = {
  version: 1,
  entries: sortedEntries,
};

writeFileSync(jsonPath, JSON.stringify(output, null, 2));
console.log(`\nWrote ${jsonPath}`);
