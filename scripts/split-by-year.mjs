#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dataDir = path.join(root, 'data/play-counts');
const jsonPath = path.join(dataDir, 'listening-history.json');
const yearsDir = path.join(dataDir, 'years');

const TZ = 'Asia/Kathmandu';

function kathmanduYear(ms) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
  }).format(ms);
}

try {
  const store = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const entries = store?.entries || {};
  const entryList = Object.entries(entries);
  
  if (entryList.length === 0) {
    console.error('No entries found');
    process.exit(1);
  }
  
  console.log(`Total entries: ${entryList.length}`);
  
  // Group by year
  const byYear = new Map();
  
  for (const [trackId, entry] of entryList) {
    const year = kathmanduYear(entry.lastPlayed);
    if (!byYear.has(year)) {
      byYear.set(year, {});
    }
    byYear.get(year)[trackId] = entry;
  }
  
  const years = Array.from(byYear.keys()).sort();
  console.log(`Years found: ${years.join(', ')}`);
  
  // Create years directory
  mkdirSync(yearsDir, { recursive: true });
  
  // Write each year file (sorted newest first within each year)
  for (const year of years) {
    const yearEntries = byYear.get(year);
    
    // Sort entries newest first
    const sortedYearEntries = Object.entries(yearEntries)
      .sort((a, b) => b[1].lastPlayed - a[1].lastPlayed);
    
    const yearData = {
      version: store.version || 1,
      year: parseInt(year),
      entries: Object.fromEntries(sortedYearEntries),
    };
    
    const yearPath = path.join(yearsDir, `${year}.json`);
    writeFileSync(yearPath, JSON.stringify(yearData, null, 2));
    
    const count = Object.keys(yearEntries).length;
    console.log(`✓ ${year}.json: ${count} entries`);
  }
  
  // Create index file
  const indexData = {
    version: store.version || 1,
    years: years.map(year => ({
      year: parseInt(year),
      count: Object.keys(byYear.get(year)).length,
      file: `${year}.json`,
    })),
    totalCount: entryList.length,
  };
  
  const indexPath = path.join(yearsDir, 'index.json');
  writeFileSync(indexPath, JSON.stringify(indexData, null, 2));
  console.log(`✓ index.json created`);
  
  console.log(`\n✓ Split into ${years.length} year files in ${yearsDir}`);
  
} catch (error) {
  console.error(`Error:`, error.message);
  process.exit(1);
}
