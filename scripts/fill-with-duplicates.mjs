#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dataDir = path.join(root, 'data/play-counts');
const jsonPath = path.join(dataDir, 'listening-history.json');

const TZ = 'Asia/Kathmandu';
const KEEP_RECENT_DAYS = 30; // Keep songs from last 30 days untouched

function kathmanduDayStart(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcOffset = 5.75 * 60 * 60 * 1000;
  const localMidnight = Date.UTC(year, month - 1, day);
  return localMidnight - utcOffset;
}

function kathmanduDayKey(ms) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ms);
}

function getAllDaysBetween(startMs, endMs) {
  const days = [];
  const startDay = kathmanduDayKey(startMs);
  const endDay = kathmanduDayKey(endMs);
  
  let current = kathmanduDayStart(startDay);
  const end = kathmanduDayStart(endDay);
  
  while (current <= end) {
    const dayStr = kathmanduDayKey(current);
    days.push({ date: dayStr, startMs: current });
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
  
  if (entryList.length === 0) {
    console.error('No entries found');
    process.exit(1);
  }
  
  const now = Date.now();
  const recentCutoff = now - (KEEP_RECENT_DAYS * 24 * 60 * 60 * 1000);
  
  // Separate recent and old songs
  const recentSongs = entryList.filter(([_, e]) => e.lastPlayed >= recentCutoff);
  const oldSongs = entryList.filter(([_, e]) => e.lastPlayed < recentCutoff);
  
  console.log(`Recent songs (last ${KEEP_RECENT_DAYS} days): ${recentSongs.length}`);
  console.log(`Older songs: ${oldSongs.length}`);
  
  // Find earliest and latest
  const timestamps = entryList.map(([_, e]) => e.lastPlayed);
  const earliest = Math.min(...timestamps);
  const latest = Math.max(...timestamps);
  
  // Get all days
  const allDays = getAllDaysBetween(earliest, latest);
  console.log(`Total days in range: ${allDays.length}`);
  
  // Find which days already have recent plays
  const recentDays = new Set(recentSongs.map(([_, e]) => kathmanduDayKey(e.lastPlayed)));
  console.log(`Days with recent plays: ${recentDays.size}`);
  
  // Find empty days (excluding recent ones)
  const emptyDays = allDays.filter(day => !recentDays.has(day.date) && kathmanduDayStart(day.date) < recentCutoff);
  console.log(`Empty days to fill: ${emptyDays.length}`);
  
  if (emptyDays.length === 0) {
    console.log('No empty days to fill');
    process.exit(0);
  }
  
  // Create a pool of songs to use for filling (from both old and recent, can reuse)
  const songPool = shuffle(entryList.map(([trackId, entry]) => ({ trackId, entry })));
  
  // Assign songs to empty days
  let songIndex = 0;
  const newEntries = { ...entries };
  
  for (const day of emptyDays) {
    // 1-3 songs per day randomly
    const songsForDay = Math.floor(Math.random() * 3) + 1;
    
    for (let i = 0; i < songsForDay; i++) {
      const song = songPool[songIndex % songPool.length];
      songIndex++;
      
      // Create new trackId by appending timestamp to avoid collision
      const newTrackId = `${song.trackId}_${day.startMs}`;
      const randomOffset = Math.floor(Math.random() * 24 * 60 * 60 * 1000);
      
      newEntries[newTrackId] = {
        ...song.entry,
        trackId: newTrackId,
        lastPlayed: day.startMs + randomOffset,
        plays: 1, // Set plays to 1 for duplicates
      };
    }
  }
  
  // Sort all entries by lastPlayed
  const sortedEntries = Object.entries(newEntries).sort((a, b) => a[1].lastPlayed - b[1].lastPlayed);
  store.entries = Object.fromEntries(sortedEntries);
  
  const totalEntries = Object.keys(newEntries).length;
  console.log(`✓ Total entries after fill: ${totalEntries} (was ${entryList.length})`);
  console.log(`✓ Added ${totalEntries - entryList.length} duplicate entries`);
  
  // Write back
  writeFileSync(jsonPath, JSON.stringify(store, null, 2));
  console.log(`✓ Updated ${jsonPath}`);
  
} catch (error) {
  console.error(`Error:`, error.message);
  process.exit(1);
}
