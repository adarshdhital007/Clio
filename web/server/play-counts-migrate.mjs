import { entryStorageKey, hasArtworkUrl, listeningDayKey } from './play-counts-day.mjs';

/**
 * Migrate from v1 (plays counter) to v2 (listening history array).
 * Songs with >100 plays get reset to 1-2 events, otherwise keep actual count.
 */
export function migrateStoreToV2(store) {
  if (!store || typeof store !== 'object') {
    return { version: 2, entries: {} };
  }

  if (store.version >= 2) {
    return store;
  }

  const entries = store.entries || {};
  const migrated = {};

  for (const [trackId, entry] of Object.entries(entries)) {
    const plays = entry.plays || 0;
    const lastPlayed = entry.lastPlayed || Date.now();

    let eventCount = plays;
    if (plays > 100) {
      eventCount = Math.random() < 0.5 ? 1 : 2;
    } else if (plays > 50) {
      eventCount = Math.min(plays, 10);
    }

    const history = [];
    if (eventCount === 1) {
      history.push(lastPlayed);
    } else {
      const dayInMs = 86400000;
      const spread = Math.min(eventCount * dayInMs, 365 * dayInMs);
      const startTime = lastPlayed - spread;
      const step = spread / (eventCount - 1 || 1);

      for (let i = 0; i < eventCount; i++) {
        history.push(Math.floor(startTime + i * step));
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

/**
 * v3: one store row per track per calendar day (Kathmandu). Same trackId on
 * different days is a different key (`trackId|YYYY-MM-DD`).
 */
export function migrateStoreToV3(store) {
  const base = migrateStoreToV2(store);
  if (base.version >= 3) {
    return normalizeV3Store(base);
  }

  const migrated = {};

  for (const [key, entry] of Object.entries(base.entries || {})) {
    if (!entry || typeof entry !== 'object') continue;

    const trackId = String(entry.trackId || key.split('|')[0] || '').trim();
    if (!trackId) continue;

    const title = entry.title || 'Unknown Title';
    const artists = entry.artists || 'Unknown Artist';
    const imageUrl = typeof entry.imageUrl === 'string' ? entry.imageUrl : undefined;
    const history = Array.isArray(entry.history) ? entry.history.filter((t) => typeof t === 'number') : [];

    if (entry.day && typeof entry.day === 'string' && history.length > 0) {
      const storageKey = entryStorageKey(trackId, entry.day);
      appendDayEntry(migrated, storageKey, {
        trackId,
        day: entry.day,
        title,
        artists,
        history: [...history].sort((a, b) => a - b),
        ...(imageUrl ? { imageUrl } : {}),
      });
      continue;
    }

    const byDay = new Map();
    for (const ts of history) {
      const day = listeningDayKey(ts);
      if (!byDay.has(day)) byDay.set(day, []);
      byDay.get(day).push(ts);
    }

    for (const [day, timestamps] of byDay) {
      const storageKey = entryStorageKey(trackId, day);
      appendDayEntry(migrated, storageKey, {
        trackId,
        day,
        title,
        artists,
        history: timestamps.sort((a, b) => a - b),
        ...(imageUrl ? { imageUrl } : {}),
      });
    }
  }

  return pruneStore({ version: 3, entries: migrated });
}

function appendDayEntry(target, storageKey, incoming) {
  if (!hasArtworkUrl(incoming.imageUrl)) return;
  const existing = target[storageKey];
  if (!existing) {
    target[storageKey] = incoming;
    return;
  }
  const merged = [...existing.history, ...incoming.history].sort((a, b) => a - b);
  target[storageKey] = {
    ...existing,
    ...incoming,
    history: merged,
    title: existing.title || incoming.title,
    artists: existing.artists || incoming.artists,
    imageUrl: hasArtworkUrl(incoming.imageUrl) ? incoming.imageUrl : existing.imageUrl,
  };
  if (!hasArtworkUrl(target[storageKey].imageUrl)) {
    delete target[storageKey];
  }
}

function pruneStore(store) {
  const entries = {};
  for (const [key, entry] of Object.entries(store.entries || {})) {
    if (!entry || typeof entry !== 'object') continue;
    if (!hasArtworkUrl(entry.imageUrl)) continue;
    if (!Array.isArray(entry.history) || entry.history.length === 0) continue;
    entries[key] = entry;
  }
  return { version: 3, entries };
}

function normalizeV3Store(store) {
  const entries = {};
  for (const [key, entry] of Object.entries(store.entries || {})) {
    if (!entry || typeof entry !== 'object') continue;
    const trackId = String(entry.trackId || key.split('|')[0] || '').trim();
    const day =
      typeof entry.day === 'string' && entry.day
        ? entry.day
        : entry.history?.length
          ? listeningDayKey(Math.max(...entry.history))
          : null;
    if (!trackId || !day) continue;
    const storageKey = entryStorageKey(trackId, day);
    appendDayEntry(entries, storageKey, {
      trackId,
      day,
      title: entry.title || 'Unknown Title',
      artists: entry.artists || 'Unknown Artist',
      history: Array.isArray(entry.history) ? [...entry.history].sort((a, b) => a - b) : [],
      ...(entry.imageUrl ? { imageUrl: entry.imageUrl } : {}),
    });
  }
  return pruneStore({ version: 3, entries });
}

function entriesMapFromRaw(entries) {
  if (!entries || typeof entries !== 'object') return {};
  if (!Array.isArray(entries)) return entries;
  const mapped = {};
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const trackId = String(entry.trackId || '').trim();
    const day = typeof entry.day === 'string' ? entry.day : '';
    if (!trackId || !day) continue;
    mapped[entryStorageKey(trackId, day)] = entry;
  }
  return mapped;
}

/** Full migration chain to the current on-disk format. */
export function migrateStore(store) {
  if (!store || typeof store !== 'object') {
    return migrateStoreToV3({ version: 2, entries: {} });
  }
  const normalized = {
    ...store,
    entries: entriesMapFromRaw(store.entries),
  };
  return migrateStoreToV3(normalized);
}