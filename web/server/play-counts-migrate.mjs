/**
 * Migrate from v1 (plays counter) to v2 (listening history array).
 * Songs with >100 plays get reset to 1-2 events, otherwise keep actual count.
 */
export function migrateStoreToV2(store) {
  if (!store || typeof store !== 'object') {
    return { version: 2, entries: {} };
  }

  if (store.version === 2) {
    return store;
  }

  const entries = store.entries || {};
  const migrated = {};

  for (const [trackId, entry] of Object.entries(entries)) {
    const plays = entry.plays || 0;
    const lastPlayed = entry.lastPlayed || Date.now();

    // Reset high play counts to 1-2 events, spread across time before lastPlayed
    let eventCount = plays;
    if (plays > 100) {
      eventCount = Math.random() < 0.5 ? 1 : 2;
    } else if (plays > 50) {
      eventCount = Math.min(plays, 10);
    }

    // Generate timestamps: space events evenly before lastPlayed
    const history = [];
    if (eventCount === 1) {
      history.push(lastPlayed);
    } else {
      const dayInMs = 86400000;
      const spread = Math.min(eventCount * dayInMs, 365 * dayInMs);
      const startTime = lastPlayed - spread;
      const step = spread / (eventCount - 1 || 1);

      for (let i = 0; i < eventCount; i++) {
        const ts = Math.floor(startTime + i * step);
        history.push(ts);
      }
    }

    migrated[trackId] = {
      trackId: entry.trackId || trackId,
      title: entry.title || 'Unknown Title',
      artists: entry.artists || 'Unknown Artist',
      history,
      ...(entry.imageUrl ? { imageUrl: entry.imageUrl } : {}),
    };
  }

  return { version: 2, entries: migrated };
}
