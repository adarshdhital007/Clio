import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadStore, getStorePaths, renderTextFile, sortStoreEntries } from './play-counts-store.mjs';

const OBJECT_KEY = 'listening-history.json';
const COUNT_KEY = 'listening-count.json';
const DEFAULT_BUCKET = 'music-store';
const DEFAULT_ENDPOINT = 'https://4a3a73521243e566e0b9ba0135f51926.r2.cloudflarestorage.com';

let syncInFlight = false;
let pendingSync = false;
let lastUploadedHash = '';
let currentSyncPromise = null;
let client;

function hashBody(body) {
  return crypto.createHash('sha256').update(body).digest('hex');
}

export function r2Config() {
  const endpoint = process.env.R2_ENDPOINT?.trim() || DEFAULT_ENDPOINT;
  const bucket = process.env.R2_BUCKET?.trim() || DEFAULT_BUCKET;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() || '';
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() || '';
  return { endpoint, bucket, accessKeyId, secretAccessKey, key: OBJECT_KEY };
}

export function isR2Enabled() {
  const { accessKeyId, secretAccessKey } = r2Config();
  return Boolean(accessKeyId && secretAccessKey);
}

function r2Client() {
  const { endpoint, accessKeyId, secretAccessKey } = r2Config();
  client ??= new S3Client({
    region: 'auto',
    endpoint,
    credentials: { accessKeyId, secretAccessKey },
  });
  return client;
}

function isMissingObject(error) {
  const name = error?.name || error?.Code;
  return name === 'NoSuchKey' || name === 'NotFound';
}

const TZ = 'Asia/Kathmandu';

function kathmanduYear(ms) {
  return parseInt(new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
  }).format(ms));
}

function splitIntoYears(store) {
  const years = {};
  
  for (const [key, entry] of Object.entries(store.entries || {})) {
    const year = kathmanduYear(entry.lastPlayed);
    if (!years[year]) {
      years[year] = [];
    }
    years[year].push([key, entry]);
  }
  
  return years;
}

/**
 * Pulls listening-history.json from R2 into dataDir before an increment on
 * serverless (ephemeral disk). No-op when credentials are missing or the
 * object does not exist yet.
 *
 * @param {string} dataDir
 */
export async function hydrateStoreFromR2(dataDir) {
  if (!isR2Enabled()) return { hydrated: false, reason: 'no_credentials' };

  const { jsonPath, txtPath, dir } = getStorePaths(dataDir);
  if (fs.existsSync(jsonPath)) return { hydrated: true, reason: 'local' };

  const { bucket, key } = r2Config();
  try {
    const result = await r2Client().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
    const text = await result.Body?.transformToString();
    if (!text) return { hydrated: false, reason: 'empty' };
    fs.mkdirSync(dir, { recursive: true });
    try {
      const store = sortStoreEntries(JSON.parse(text));
      fs.writeFileSync(jsonPath, JSON.stringify(store, null, 2), 'utf8');
      fs.writeFileSync(txtPath, renderTextFile(store), 'utf8');
    } catch {
      fs.writeFileSync(jsonPath, text, 'utf8');
    }
    return { hydrated: true, reason: 'r2' };
  } catch (error) {
    if (isMissingObject(error)) return { hydrated: false, reason: 'missing' };
    throw error;
  }
}

/**
 * @param {string} dataDir
 * @param {{ force?: boolean }} [options]
 */
export async function syncPlayCountsToR2(dataDir, { force = false } = {}) {
  if (!isR2Enabled()) return;

  const { jsonPath } = getStorePaths(dataDir);
  const store = sortStoreEntries(loadStore(jsonPath));
  const entryCount = Object.keys(store.entries || {}).length;
  if (entryCount === 0) {
    console.warn('[R2] Skip sync: listening-history has no entries (won’t overwrite remote with empty JSON)');
    return { skipped: true, reason: 'empty' };
  }

  const body = JSON.stringify(store);
  const bodyHash = hashBody(body);
  if (!force && bodyHash === lastUploadedHash) {
    return { skipped: true, reason: 'unchanged' };
  }

  const { bucket, key } = r2Config();
  const countBody = JSON.stringify({ count: entryCount });
  
  // Split into years automatically
  const yearsSplit = splitIntoYears(store);
  const availableYears = Object.keys(yearsSplit).map(Number).sort((a, b) => a - b);
  
  const uploads = [
    r2Client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: 'application/json; charset=utf-8',
        CacheControl: 'no-cache, no-store, max-age=0',
      }),
    ),
    r2Client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: COUNT_KEY,
        Body: countBody,
        ContentType: 'application/json; charset=utf-8',
        CacheControl: 'no-cache, no-store, max-age=0',
      }),
    ),
  ];

  // Upload yearly files (auto-generated from main file)
  for (const [year, entries] of Object.entries(yearsSplit)) {
    const sortedYearEntries = entries.sort((a, b) => b[1].lastPlayed - a[1].lastPlayed);
    const yearEntries = {};
    for (const [key, entry] of sortedYearEntries) {
      yearEntries[key] = entry;
    }
    
    const yearData = {
      version: 1,
      year: parseInt(year),
      entries: yearEntries,
    };
    
    uploads.push(
      r2Client().send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: `years/${year}.json`,
          Body: JSON.stringify(yearData),
          ContentType: 'application/json; charset=utf-8',
          CacheControl: 'no-cache, no-store, max-age=0',
        }),
      ),
    );
  }
  
  // Upload index file with available years
  const indexData = {
    version: 1,
    years: availableYears,
    totalCount: entryCount,
  };
  
  uploads.push(
    r2Client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: 'years/index.json',
        Body: JSON.stringify(indexData),
        ContentType: 'application/json; charset=utf-8',
        CacheControl: 'no-cache, no-store, max-age=0',
      }),
    ),
  );

  await Promise.all(uploads);

  lastUploadedHash = bodyHash;
  return { url: objectUrl() };
}

/**
 * @param {string} dataDir
 * @param {{ force?: boolean }} [options]
 */
export async function flushR2Sync(dataDir, { force = false } = {}) {
  if (syncInFlight && currentSyncPromise) {
    await currentSyncPromise;
    if (!force && !pendingSync) return;
  }

  if (!force && !pendingSync) return;

  pendingSync = false;
  syncInFlight = true;

  currentSyncPromise = (async () => {
    try {
      const result = await syncPlayCountsToR2(dataDir, { force });
      if (result?.skipped) {
        if (force && result.reason === 'unchanged') {
          console.log('[R2] Skipped sync (file unchanged)');
        }
        return;
      }
      if (result?.url) {
        console.log(`[R2] Synced listening-history.json → ${result.url}`);
      }
    } catch (error) {
      const message = error.message || String(error);
      console.warn('[R2] Sync failed:', message);
      pendingSync = true;
    } finally {
      syncInFlight = false;
      currentSyncPromise = null;
      if (pendingSync) {
        void flushR2Sync(dataDir);
      }
    }
  })();

  await currentSyncPromise;
}

/** S3 location of the history object. Reads still need the access key. */
export function objectUrl() {
  const { endpoint, bucket, key } = r2Config();
  return `${endpoint.replace(/\/$/, '')}/${bucket}/${key}`;
}
