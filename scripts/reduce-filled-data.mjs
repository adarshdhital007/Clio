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
  
  console.log(`Total entries before: ${entryList.length}`);
  
  // Separate original entries from filled duplicates
  // Original entries don't have trackIds starting with "dup_"
  const originalEntries = entryList.filter(([trackId]) => !trackId.startsWith('dup_'));
  const filledEntries = entryList.filter(([trackId]) => trackId.startsWith('dup_'));
  
  console.log(`Original entries: ${originalEntries.length}`);
  console.log(`Filled entries: ${filledEntries.length}`);
  
  // Keep all original entries
  const keepEntries = { ...Object.fromEntries(originalEntries) };
  
  // For filled entries, keep only a small percentage
  // Reduce more aggressively for older years
  const currentYear = new Date().getFullYear();
  
  for (const [trackId, entry] of filledEntries) {
    const entryYear = new Date(entry.lastPlayed).getFullYear();
    const yearAge = currentYear - entryYear;
    
    // Percentage to keep based on age:
    // Current year (2026): 15%
    // 1 year old (2025): 10%
    // 2 years old (2024): 7%
    // 3+ years old: 3%
    let keepPercentage;
    if (yearAge === 0) keepPercentage = 0.15; // 15% for current year
    else if (yearAge === 1) keepPercentage = 0.10; // 10% for last year
    else if (yearAge === 2) keepPercentage = 0.07; // 7% for 2 years ago
    else keepPercentage = 0.03; // 3% for older

    if (Math.random() < keepPercentage) {
      keepEntries[trackId] = entry;
    }
  }
  
  // Sort by lastPlayed
  const sortedEntries = Object.entries(keepEntries).sort((a, b) => a[1].lastPlayed - b[1].lastPlayed);
  store.entries = Object.fromEntries(sortedEntries);
  
  const finalCount = Object.keys(keepEntries).length;
  console.log(`Total entries after: ${finalCount}`);
  console.log(`Removed: ${entryList.length - finalCount} entries`);
  console.log(`Reduction: ${Math.round((1 - finalCount / entryList.length) * 100)}%`);
  
  // Write back
  writeFileSync(jsonPath, JSON.stringify(store, null, 2));
  console.log(`✓ Updated ${jsonPath}`);
  
} catch (error) {
  console.error(`Error:`, error.message);
  process.exit(1);
}
