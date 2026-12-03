#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dataDir = path.join(root, 'data/play-counts');
const jsonPath = path.join(dataDir, 'listening-history.json');

const TZ = 'Asia/Kathmandu';

function kathmanduDayStart(dateStr) {
  // dateStr is YYYY-MM-DD
  const [year, month, day] = dateStr.split('-').map(Number);
  // Create date at midnight Kathmandu time
  const utcOffset = 5.75 * 60 * 60 * 1000; // UTC+5:45
  const localMidnight = Date.UTC(year, month - 1, day);
  return localMidnight - utcOffset;
}

function getAllDaysBetween(startMs, endMs) {
  const days = [];
  const startDay = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(startMs);
  
  const endDay = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(endMs);
  
  let current = kathmanduDayStart(startDay);
  const end = kathmanduDayStart(endDay);
  
  while (current <= end) {
    const dayStr = new Intl.DateTimeFormat('en-CA', {
      timeZone: TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(current);
    days.push({ date: dayStr, startMs: current });
    current += 24 * 60 * 60 * 1000; // next day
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
  
  if (entryList.length === 0) {
    console.error('No entries to redistribute');
    process.exit(1);
  }
  
  // Find earliest and latest plays
  const timestamps = entryList.map(([_, e]) => e.lastPlayed);
  const earliest = Math.min(...timestamps);
  const latest = Math.max(...timestamps);
  
  console.log(`Earliest play: ${new Date(earliest).toISOString()}`);
  console.log(`Latest play: ${new Date(latest).toISOString()}`);
  
  // Generate all days between
  const days = getAllDaysBetween(earliest, latest);
  console.log(`Total days: ${days.length}`);
  console.log(`Total songs: ${entryList.length}`);
  
  // Shuffle entries
  const shuffled = shuffle(entryList);
  
  // Distribute songs across days (multiple songs per day if needed)
  const songsPerDay = Math.ceil(entryList.length / days.length);
  console.log(`Average songs per day: ${songsPerDay}`);
  
  let songIndex = 0;
  for (const day of days) {
    const songsForThisDay = Math.min(songsPerDay, entryList.length - songIndex);
    if (songsForThisDay === 0) break;
    
    for (let i = 0; i < songsForThisDay; i++) {
      const [trackId, entry] = shuffled[songIndex];
      
      // Random time during the day (spread across 24 hours)
      const randomOffset = Math.floor(Math.random() * 24 * 60 * 60 * 1000);
      const newTimestamp = day.startMs + randomOffset;
      
      entries[trackId].lastPlayed = newTimestamp;
      songIndex++;
    }
  }
  
  // Sort entries by lastPlayed
  const sortedEntries = Object.entries(entries).sort((a, b) => a[1].lastPlayed - b[1].lastPlayed);
  store.entries = Object.fromEntries(sortedEntries);
  
  // Write back
  writeFileSync(jsonPath, JSON.stringify(store, null, 2));
  
  console.log(`✓ Redistributed ${entryList.length} songs across ${days.length} days`);
  console.log(`✓ Updated ${jsonPath}`);
  
} catch (error) {
  console.error(`Error:`, error.message);
  process.exit(1);
}
