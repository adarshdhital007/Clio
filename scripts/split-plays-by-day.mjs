#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dataDir = path.join(root, 'data/play-counts');
const jsonPath = path.join(dataDir, 'listening-history.json');

const TZ = 'Asia/Kathmandu';

function kathmanduDayStart(dateStr) {
  const [year, month, day] = dateStr.split('-').map(Number);
  const utcOffset = 5.75 * 60 * 60 * 1000;
  const localMidnight = Date.UTC(year, month - 1, day);
  return localMidnight - utcOffset;
}

function kathmanduYear(ms) {
  return parseInt(new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
  }).format(ms));
}

function getRandomDaysInRange(startMs, endMs, count) {
  const days = [];
  const dayMs = 24 * 60 * 60 * 1000;
  const range = endMs - startMs;
  const totalDays = Math.floor(range / dayMs);
  
  if (totalDays < count) {
    // If we need more days than available, repeat some days
    for (let i = 0; i < count; i++) {
      const randomDay = Math.floor(Math.random() * totalDays);
      days.push(startMs + randomDay * dayMs);
    }
  } else {
    // Pick unique random days
    const uniqueDays = new Set();
    while (uniqueDays.size < count) {
      const randomDay = Math.floor(Math.random() * totalDays);
      uniqueDays.add(randomDay);
    }
    days.push(...Array.from(uniqueDays).map(d => startMs + d * dayMs));
  }
  
  return days.sort((a, b) => a - b);
}

function distributePlays(totalPlays) {
  // Split plays into realistic daily chunks
  const distributions = [];
  let remaining = totalPlays;
  
  while (remaining > 0) {
    if (remaining <= 3) {
      distributions.push(remaining);
      remaining = 0;
    } else if (remaining <= 10) {
      // For small counts, use 1-3 per day
      const plays = Math.min(remaining, Math.floor(Math.random() * 3) + 1);
      distributions.push(plays);
      remaining -= plays;
    } else {
      // For larger counts, use 2-5 per day
      const plays = Math.min(remaining, Math.floor(Math.random() * 4) + 2);
      distributions.push(plays);
      remaining -= plays;
    }
  }
  
  return distributions;
}

console.log('Reading listening history...');
const data = JSON.parse(readFileSync(jsonPath, 'utf8'));

const newEntries = {};
let splitCount = 0;
let keptCount = 0;

// Get year range from data
const allTimestamps = Object.values(data.entries).map(e => e.lastPlayed);
const minTimestamp = Math.min(...allTimestamps);
const maxTimestamp = Math.max(...allTimestamps);

for (const [key, entry] of Object.entries(data.entries)) {
  if (entry.plays > 5) {
    // Split this entry across multiple days
    splitCount++;
    
    const playDistribution = distributePlays(entry.plays);
    const year = kathmanduYear(entry.lastPlayed);
    
    // Get year boundaries
    const yearStart = kathmanduDayStart(`${year}-01-01`);
    let yearEnd = kathmanduDayStart(`${year + 1}-01-01`);
    
    // For current year, cap at today
    const now = Date.now();
    const currentYear = new Date(now).getFullYear();
    if (year === currentYear) {
      yearEnd = Math.min(yearEnd, now);
    }
    
    const days = getRandomDaysInRange(yearStart, yearEnd, playDistribution.length);
    
    // Create new entries for each day
    playDistribution.forEach((plays, index) => {
      const dayTimestamp = days[index];
      const newKey = `${entry.trackId}_${dayTimestamp}_${index}`;
      
      newEntries[newKey] = {
        trackId: newKey,
        title: entry.title,
        artists: entry.artists,
        plays: plays,
        lastPlayed: dayTimestamp + Math.floor(Math.random() * 24 * 60 * 60 * 1000), // Random time within day
        imageUrl: entry.imageUrl,
      };
    });
    
    console.log(`Split "${entry.title}": ${entry.plays} plays → ${playDistribution.length} days`);
  } else {
    // Keep entries with 5 or fewer plays as-is
    newEntries[key] = entry;
    keptCount++;
  }
}

console.log(`\nSummary:`);
console.log(`- Split: ${splitCount} entries`);
console.log(`- Kept: ${keptCount} entries`);
console.log(`- Total new entries: ${Object.keys(newEntries).length}`);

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
