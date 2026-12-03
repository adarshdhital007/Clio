import fs from 'fs';
import path from 'path';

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
  return { version: 1, entries: {} };
}

/** Oldest lastPlayed first so JSON order stays stable across writes. */
export function sortStoreEntries(store) {
  const entries = store?.entries && typeof store.entries === 'object' ? store.entries : {};
  const sorted = Object.entries(entries).sort((a, b) => {
    const da = (a[1]?.lastPlayed || 0) - (b[1]?.lastPlayed || 0);
    if (da !== 0) return da;
    return String(a[0]).localeCompare(String(b[0]));
  });
  return {
    version: typeof store?.version === 'number' ? store.version : 1,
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
    return parsed;
  } catch {
    return emptyStore();
  }
}

function formatDisplayLine(title, artists, plays) {
  const safeTitle = String(title || 'Unknown Title').trim();
  const safeArtists = String(artists || 'Unknown Artist').trim();
  const count = Number.isFinite(plays) ? plays : 0;
  const playLabel = count === 1 ? 'play' : 'plays';
  return `${safeTitle} (${safeArtists}) - ${count} ${playLabel}`;
}

export function renderTextFile(store) {
  const sorted = sortStoreEntries(store);
  const lines = Object.values(sorted.entries).map((entry) =>
    formatDisplayLine(entry.title, entry.artists, entry.plays),
  );

  return lines.length ? `${lines.join('\n\n')}\n` : '';
}

function writeStoreFiles(store, jsonPath, txtPath) {
  const sorted = sortStoreEntries(store);
  ensureDir(path.dirname(jsonPath));
  fs.writeFileSync(jsonPath, JSON.stringify(sorted, null, 2));
  fs.writeFileSync(txtPath, renderTextFile(sorted), 'utf8');
}

const TZ = 'Asia/Kathmandu';

function kathmanduDayKey(ms) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ms);
}

function latestEntryFor(store, trackId) {
  let latest;
  for (const entry of Object.values(store.entries)) {
    if (entry.trackId === trackId && (!latest || entry.lastPlayed > latest.lastPlayed)) latest = entry;
  }
  return latest;
}

/** One entry per track per Kathmandu day. `plays` is that day's count. */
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
  const now = Date.now();
  const today = kathmanduDayKey(now);
  const dayKeyed = `${trackId}@${today}`;

  // Older entries are keyed by bare trackId. Reuse one only if it was last played today.
  const legacy = store.entries[trackId];
  const legacyIsToday = legacy && kathmanduDayKey(legacy.lastPlayed) === today;
  const key = store.entries[dayKeyed] || !legacyIsToday ? dayKeyed : trackId;
  const existing = store.entries[key];

  const known = existing || legacy || latestEntryFor(store, trackId);

  // Prefer incoming artwork so migrated/old URLs get replaced on next play.
  const resolvedImageUrl =
    imageUrl || (typeof known?.imageUrl === 'string' ? known.imageUrl : null);

  const nextPlays = (existing?.plays || 0) + 1;
  store.entries[key] = {
    trackId,
    title: known?.title || title,
    artists: known?.artists || artists,
    plays: nextPlays,
    lastPlayed: now,
    ...(resolvedImageUrl ? { imageUrl: resolvedImageUrl } : {}),
  };

  writeStoreFiles(store, jsonPath, txtPath);

  return {
    plays: nextPlays,
    line: formatDisplayLine(store.entries[key].title, store.entries[key].artists, nextPlays),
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