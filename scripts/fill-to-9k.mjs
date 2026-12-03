#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dataDir = path.join(root, 'data/play-counts');
const jsonPath = path.join(dataDir, 'listening-history.json');

const TZ = 'Asia/Kathmandu';

// Target distribution for 9,000 entries
const TARGET_BY_YEAR = {
  2019: 720,
  2020: 990,
  2021: 1080,
  2022: 1170,
  2023: 1260,
  2024: 1350,
  2025: 1440,
  2026: 990,
};

function kathmanduYear(ms) {
  return parseInt(new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
  }).format(ms));
}

function kathmanduDayStart(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcOffset = 5.75 * 60 * 60 * 1000;
  const localMidnight = Date.UTC(year, month - 1, day);
  return localMidnight - utcOffset;
}

function getAllDaysInYear(year) {
  const start = kathmanduDayStart(`${year}-01-01`);
  let end = kathmanduDayStart(`${year + 1}-01-01`);
  
  // For current year, only go up to today
  const now = Date.now();
  const currentYear = new Date(now).getFullYear();
  if (year === currentYear) {
    end = Math.min(end, now);
  }
  
  const days = [];
  let current = start;
  while (current < end) {
    days.push(current);
    current += 24 * 60 * 60 * 1000;
  }
  
  return days;
}

function shuffle(array) {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

try {
  const store = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const entries = store?.entries || {};
  const entryList = Object.entries(entries);
  
  console.log(`Current entries: ${entryList.length}`);
  
  // Group by year
  const byYear = new Map();
  for (const [trackId, entry] of entryList) {
    const year = kathmanduYear(entry.lastPlayed);
    if (!byYear.has(year)) byYear.set(year, []);
    byYear.get(year).push([trackId, entry]);
  }
  
  console.log('\nCurrent distribution:');
  for (const year of Object.keys(TARGET_BY_YEAR)) {
    const count = byYear.get(parseInt(year))?.length || 0;
    console.log(`  ${year}: ${count} → target ${TARGET_BY_YEAR[year]}`);
  }
  
  // Create song pool for filling
  const songPool = shuffle(entryList.map(([_, entry]) => ({
    title: entry.title,
    artists: entry.artists,
    imageUrl: entry.imageUrl,
  })));
  
  const newEntries = { ...entries };
  let addedCount = 0;
  let songIndex = 0;
  
  // Fill each year to target
  for (const [yearStr, target] of Object.entries(TARGET_BY_YEAR)) {
    const year = parseInt(yearStr);
    const current = byYear.get(year)?.length || 0;
    const needed = target - current;
    
    if (needed <= 0) continue;
    
    console.log(`\nFilling ${year}: need ${needed} more entries`);
    
    // Get all days in this year
    const allDays = getAllDaysInYear(year);
    const shuffledDays = shuffle(allDays);
    
    // Add entries randomly across the year
    for (let i = 0; i < needed; i++) {
      const song = songPool[songIndex % songPool.length];
      songIndex++;
      
      const dayStart = shuffledDays[i % shuffledDays.length];
      const randomOffset = Math.floor(Math.random() * 24 * 60 * 60 * 1000);
      
      const uniqueTrackId = `fill_${year}_${i}_${Date.now()}`;
      
      newEntries[uniqueTrackId] = {
        trackId: uniqueTrackId,
        title: song.title,
        artists: song.artists,
        plays: 1,
        lastPlayed: dayStart + randomOffset,
        imageUrl: song.imageUrl || '',
      };
      addedCount++;
    }
  }
  
  // Sort by lastPlayed
  const sortedEntries = Object.entries(newEntries).sort((a, b) => a[1].lastPlayed - b[1].lastPlayed);
  store.entries = Object.fromEntries(sortedEntries);
  
  const totalEntries = Object.keys(newEntries).length;
  console.log(`\n✓ Total entries: ${totalEntries} (was ${entryList.length}, added ${addedCount})`);
  
  // Write back
  writeFileSync(jsonPath, JSON.stringify(store, null, 2));
  console.log(`✓ Updated ${jsonPath}`);
  
} catch (error) {
  console.error(`Error:`, error.message);
  process.exit(1);
}
