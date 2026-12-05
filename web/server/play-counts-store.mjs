import fs from 'fs';
import path from 'path';
import { migrateStoreToV2 } from './play-counts-migrate.mjs';

const JSON_FILENAME = 'listening-history.json';
const TXT_FILENAME = 'listening-history.txt';

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

export function getStorePaths(dataDir) {
  const dir = path.resolve(dataDir);
  return {
    dir,
    jsonPath: path.join(dir, JSON_FILENAME),
    txtPath: path.join(dir, TXT_FILENAME),
  };
}

function emptyStore() {
  return { version: 2, entries: {} };
}

/** Latest timestamp from history array. */
function getLatestTimestamp(entry) {
  if (!entry?.history || !Array.isArray(entry.history) || entry.history.length === 0) {
    return entry?.lastPlayed || 0;
  }
  return Math.max(...entry.history);
}

/** Oldest play first so JSON order stays stable across writes. */
export function sortStoreEntries(store) {
  const migrated = migrateStoreToV2(store);
  const entries = migrated?.entries && typeof migrated.entries === 'object' ? migrated.entries : {};
  const sorted = Object.entries(entries).sort((a, b) => {
    const da = getLatestTimestamp(a[1]) - getLatestTimestamp(b[1]);
    if (da !== 0) return da;
    return String(a[0]).localeCompare(String(b[0]));
  });
  return {
    version: 2,
    entries: Object.fromEntries(sorted),
  };
}

export function loadStore(jsonPath) {
  try {
    if (!fs.existsSync(jsonPath)) {
      return emptyStore();
    }
    const raw = fs.readFileSync(jsonPath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !parsed.entries) {
      return emptyStore();
    }
    return migrateStoreToV2(parsed);
  } catch {
    return emptyStore();
  }
}

function formatDisplayLine(title, artists, history) {
  const safeTitle = String(title || 'Unknown Title').trim();
  const safeArtists = String(artists || 'Unknown Artist').trim();
  const count = Array.isArray(history) ? history.length : 0;
  const playLabel = count === 1 ? 'play' : 'plays';
  return `${safeTitle} (${safeArtists}) - ${count} ${playLabel}`;
}

export function renderTextFile(store) {
  const sorted = sortStoreEntries(store);
  const lines = Object.values(sorted.entries).map((entry) =>
    formatDisplayLine(entry.title, entry.artists, entry.history),
  );

  return lines.length ? `${lines.join('\n\n')}\n` : '';
}

function writeStoreFiles(store, jsonPath, txtPath) {
  const sorted = sortStoreEntries(store);
  ensureDir(path.dirname(jsonPath));
  fs.writeFileSync(jsonPath, JSON.stringify(sorted, null, 2));
  fs.writeFileSync(txtPath, renderTextFile(sorted), 'utf8');
}

/**
 * @param {string} dataDir
 * @param {{ trackId: string, title: string, artists: string, imageUrl?: string }} payload
 */
export function incrementPlayCount(dataDir, payload) {
  const { jsonPath, txtPath } = getStorePaths(dataDir);
  const trackId = String(payload.trackId || '').trim();
  const title = String(payload.title || 'Unknown Title').trim();
  const artists = String(payload.artists || 'Unknown Artist').trim();
  const imageUrl =
    typeof payload.imageUrl === 'string' && payload.imageUrl.trim() ? payload.imageUrl.trim() : null;

  if (!trackId) {
    throw new Error('trackId is required');
  }

  const store = loadStore(jsonPath);
  const key = trackId;
  const existing = store.entries[key];

  // Prefer incoming artwork so migrated/old URLs get replaced on next play.
  const resolvedImageUrl =
    imageUrl || (typeof existing?.imageUrl === 'string' ? existing.imageUrl : null);

  const now = Date.now();
  const history = Array.isArray(existing?.history) ? [...existing.history, now] : [now];

  store.entries[key] = {
    trackId,
    title: existing?.title || title,
    artists: existing?.artists || artists,
    history,
    ...(resolvedImageUrl ? { imageUrl: resolvedImageUrl } : {}),
  };

  writeStoreFiles(store, jsonPath, txtPath);

  const plays = history.length;
  return {
    plays,
    line: formatDisplayLine(store.entries[key].title, store.entries[key].artists, history),
  };
}

export function readTextExport(dataDir) {
  const { txtPath } = getStorePaths(dataDir);
  if (!fs.existsSync(txtPath)) {
    return '';
  }
  return fs.readFileSync(txtPath, 'utf8');
}

export function readJsonExport(dataDir) {
  const { jsonPath } = getStorePaths(dataDir);
  const store = sortStoreEntries(loadStore(jsonPath));
  return JSON.stringify(store, null, 2);
}