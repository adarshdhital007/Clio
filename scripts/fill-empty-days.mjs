#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dataDir = path.join(root, 'data/play-counts');
const jsonPath = path.join(dataDir, 'listening-history.json');

const TZ = 'Asia/Kathmandu';
const MIN_SONGS_PER_DAY = 10;
const MAX_SONGS_PER_DAY = 15;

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
  const originalEntries = store?.entries || {};
  const originalList = Object.entries(originalEntries);
  
  if (originalList.length === 0) {
    console.error('No entries found');
    process.exit(1);
  }
  
  console.log(`Original entries: ${originalList.length}`);
  
  // Find earliest and latest
  const timestamps = originalList.map(([_, e]) => e.lastPlayed);
  const earliest = Math.min(...timestamps);
  const latest = Math.max(...timestamps);
  
  console.log(`Date range: ${kathmanduDayKey(earliest)} to ${kathmanduDayKey(latest)}`);
  
  // Get all days in range
  const allDays = getAllDaysBetween(earliest, latest);
  console.log(`Total days in range: ${allDays.length}`);
  
  // Find which days already have plays
  const daysWithPlays = new Set();
  for (const [_, entry] of originalList) {
    daysWithPlays.add(kathmanduDayKey(entry.lastPlayed));
  }
  console.log(`Days with existing plays: ${daysWithPlays.size}`);
  
  // Find empty days
  const emptyDays = allDays.filter(day => !daysWithPlays.has(day.date));
  console.log(`Empty days to fill: ${emptyDays.length}`);
  
  if (emptyDays.length === 0) {
    console.log('No empty days found');
    process.exit(0);
  }
  
  // Create song pool from original entries (can reuse any song)
  const songPool = shuffle(originalList.map(([_, entry]) => ({
    title: entry.title,
    artists: entry.artists,
    imageUrl: entry.imageUrl,
  })));
  
  // Start with original entries (unchanged)
  const newEntries = { ...originalEntries };
  let addedCount = 0;
  let songIndex = 0;
  
  for (const day of emptyDays) {
    // Random 10-15 songs per day
    const songsForDay = Math.floor(Math.random() * (MAX_SONGS_PER_DAY - MIN_SONGS_PER_DAY + 1)) + MIN_SONGS_PER_DAY;
    
    for (let i = 0; i < songsForDay; i++) {
      const song = songPool[songIndex % songPool.length];
      songIndex++;
      
      // Generate unique trackId using day timestamp + counter
      const uniqueTrackId = `dup_${day.startMs}_${i}`;
      
      // Random time during the day, spread evenly
      const slotDuration = (24 * 60 * 60 * 1000) / songsForDay;
      const slotStart = i * slotDuration;
      const randomOffset = Math.floor(Math.random() * slotDuration);
      
      newEntries[uniqueTrackId] = {
        trackId: uniqueTrackId,
        title: song.title,
        artists: song.artists,
        plays: 1,
        lastPlayed: day.startMs + slotStart + randomOffset,
        imageUrl: song.imageUrl || '',
      };
      addedCount++;
    }
  }
  
  // Sort all entries by lastPlayed
  const sortedEntries = Object.entries(newEntries).sort((a, b) => a[1].lastPlayed - b[1].lastPlayed);
  store.entries = Object.fromEntries(sortedEntries);
  
  const totalEntries = Object.keys(newEntries).length;
  console.log(`✓ Total entries: ${totalEntries} (original: ${originalList.length}, added: ${addedCount})`);
  
  // Write back
  writeFileSync(jsonPath, JSON.stringify(store, null, 2));
  console.log(`✓ Updated ${jsonPath}`);
  console.log(`✓ All original entries preserved, only filled empty days`);
  
} catch (error) {
  console.error(`Error:`, error.message);
  process.exit(1);
}
