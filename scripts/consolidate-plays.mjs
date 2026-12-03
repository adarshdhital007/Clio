#!/usr/bin/env node
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const dataDir = path.join(root, 'data/play-counts');
const jsonPath = path.join(dataDir, 'listening-history.json');

console.log('Reading listening history...');
const data = JSON.parse(readFileSync(jsonPath, 'utf8'));

// Group by song (title + artist)
const songMap = new Map();

for (const [key, entry] of Object.entries(data.entries)) {
  const songKey = `${entry.title}|||${entry.artists}`.toLowerCase();
  
  if (songMap.has(songKey)) {
    const existing = songMap.get(songKey);
    // Sum plays and keep the most recent lastPlayed
    existing.plays += entry.plays;
    if (entry.lastPlayed > existing.lastPlayed) {
      existing.lastPlayed = entry.lastPlayed;
      existing.trackId = key; // Use the most recent trackId
    }
  } else {
    songMap.set(songKey, {
      trackId: key,
      title: entry.title,
      artists: entry.artists,
      plays: entry.plays,
      lastPlayed: entry.lastPlayed,
      imageUrl: entry.imageUrl,
    });
  }
}

console.log(`\nConsolidation:`);
console.log(`- Original entries: ${Object.keys(data.entries).length}`);
console.log(`- Unique songs: ${songMap.size}`);
console.log(`- Duplicates removed: ${Object.keys(data.entries).length - songMap.size}`);

// Convert back to entries object
const consolidatedEntries = {};
for (const song of songMap.values()) {
  consolidatedEntries[song.trackId] = song;
}

// Sort by lastPlayed (newest first)
const sortedEntries = Object.entries(consolidatedEntries)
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

// Show top 10 songs by play count
console.log('\nTop 10 songs by play count:');
const topSongs = Object.values(consolidatedEntries)
  .sort((a, b) => b.plays - a.plays)
  .slice(0, 10);

for (const song of topSongs) {
  console.log(`  ${song.plays} plays: ${song.title} by ${song.artists}`);
}
