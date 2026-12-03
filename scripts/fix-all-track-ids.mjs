#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dataDir = path.join(root, 'data/play-counts');
const jsonPath = path.join(dataDir, 'listening-history.json');

function generateCleanId(title, artists, timestamp) {
  // Generate a stable, clean ID based on song + timestamp
  const base = `${title}|${artists}|${timestamp}`.toLowerCase().replace(/[^a-z0-9]/g, '');
  const hash = crypto.createHash('sha256').update(base).digest('hex').substring(0, 11);
  return hash;
}

function isValidYoutubeId(id) {
  // YouTube IDs are 11 chars, alphanumeric + _ and -
  return /^[a-zA-Z0-9_-]{11}$/.test(id);
}

console.log('Reading listening history...');
const data = JSON.parse(readFileSync(jsonPath, 'utf8'));

const newEntries = {};
const stats = {
  validYouTube: 0,
  validWithSplit: 0,
  fixedDup: 0,
  fixedNegative: 0,
  fixedOther: 0,
};

for (const [oldKey, entry] of Object.entries(data.entries)) {
  let newKey;
  
  // Check if it's a problematic ID that needs fixing
  if (oldKey.startsWith('dup_') || oldKey.startsWith('-') || oldKey.startsWith('fill_')) {
    // Generate clean ID for problematic entries
    newKey = generateCleanId(entry.title, entry.artists, entry.lastPlayed);
    
    // Handle collisions
    let counter = 0;
    let finalKey = newKey;
    while (newEntries[finalKey]) {
      counter++;
      finalKey = `${newKey}_${counter}`;
    }
    newKey = finalKey;
    
    if (oldKey.startsWith('dup_')) stats.fixedDup++;
    else if (oldKey.startsWith('-')) stats.fixedNegative++;
    else stats.fixedOther++;
  } else if (oldKey.includes('_')) {
    // Split IDs like "E1Y3RD3Vt7I_1796235300000_52"
    const parts = oldKey.split('_');
    const baseId = parts[0];
    
    if (isValidYoutubeId(baseId)) {
      // Keep valid YouTube ID format
      newKey = oldKey;
      stats.validWithSplit++;
    } else {
      // Invalid base ID, regenerate
      newKey = generateCleanId(entry.title, entry.artists, entry.lastPlayed);
      let counter = 0;
      let finalKey = newKey;
      while (newEntries[finalKey]) {
        counter++;
        finalKey = `${newKey}_${counter}`;
      }
      newKey = finalKey;
      stats.fixedOther++;
    }
  } else {
    // Simple ID, check if it's valid YouTube ID
    if (isValidYoutubeId(oldKey)) {
      newKey = oldKey;
      stats.validYouTube++;
    } else {
      // Not a valid YouTube ID, regenerate
      newKey = generateCleanId(entry.title, entry.artists, entry.lastPlayed);
      let counter = 0;
      let finalKey = newKey;
      while (newEntries[finalKey]) {
        counter++;
        finalKey = `${newKey}_${counter}`;
      }
      newKey = finalKey;
      stats.fixedOther++;
    }
  }
  
  newEntries[newKey] = {
    ...entry,
    trackId: newKey,
  };
}

console.log(`\nStatistics:`);
console.log(`- Valid YouTube IDs: ${stats.validYouTube}`);
console.log(`- Valid split IDs: ${stats.validWithSplit}`);
console.log(`- Fixed dup_: ${stats.fixedDup}`);
console.log(`- Fixed negative (-): ${stats.fixedNegative}`);
console.log(`- Fixed other: ${stats.fixedOther}`);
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
