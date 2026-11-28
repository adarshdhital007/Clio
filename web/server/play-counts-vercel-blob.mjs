import { BlobNotFoundError, head, put } from '@vercel/blob';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { loadStore, getStorePaths, renderTextFile, sortStoreEntries } from './play-counts-store.mjs';

const PUBLIC_URL_FILENAME = 'vercel-blob-url.txt';

let syncInFlight = false;
let pendingSync = false;
let lastUploadedHash = '';
let currentSyncPromise = null;

function hashBody(body) {
  return crypto.createHash('sha256').update(body).digest('hex');
}

const LISTENING_HISTORY_BLOB = 'listening-history.json';

export function isVercelBlobEnabled() {
  return Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
}

/**
 * Pulls listening-history.json from Blob into [dataDir] before increment on
 * serverless (ephemeral disk). No-op when the token is missing or the blob does
 * not exist yet.
 *
 * @param {string} dataDir
 */
export async function hydrateStoreFromBlob(dataDir) {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) return { hydrated: false, reason: 'no_token' };

  const { jsonPath, txtPath, dir } = getStorePaths(dataDir);
  if (fs.existsSync(jsonPath)) return { hydrated: true, reason: 'local' };

  try {
    const meta = await head(LISTENING_HISTORY_BLOB, { token });
    const res = await fetch(meta.downloadUrl);
    if (!res.ok) throw new Error(`blob download ${res.status}`);
    const text = await res.text();
    fs.mkdirSync(dir, { recursive: true });
    try {
      const store = sortStoreEntries(JSON.parse(text));
      fs.writeFileSync(jsonPath, JSON.stringify(store, null, 2), 'utf8');
      fs.writeFileSync(txtPath, renderTextFile(store), 'utf8');
    } catch {
      fs.writeFileSync(jsonPath, text, 'utf8');
      /* txt is optional */
    }
    return { hydrated: true, reason: 'blob' };
  } catch (error) {
    if (error instanceof BlobNotFoundError) return { hydrated: false, reason: 'missing' };
    throw error;
  }
}

function writePublicUrl(dataDir, url) {
  const urlPath = path.join(path.resolve(dataDir), PUBLIC_URL_FILENAME);
  fs.writeFileSync(urlPath, `${url}\n`, 'utf8');
}

/**
 * @param {string} dataDir
 * @param {{ force?: boolean }} [options]
 */
export async function syncPlayCountsToVercelBlob(dataDir, { force = false } = {}) {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  if (!token) return;

  const { jsonPath } = getStorePaths(dataDir);
  const store = sortStoreEntries(loadStore(jsonPath));
  const entryCount = Object.keys(store.entries || {}).length;
  if (entryCount === 0) {
    console.warn('[Vercel Blob] Skip sync: listening-history has no entries (won’t overwrite remote with empty JSON)');
    return { skipped: true, reason: 'empty' };
  }

  const body = JSON.stringify(store);
  const bodyHash = hashBody(body);

  if (!force && bodyHash === lastUploadedHash) {
    return { skipped: true, reason: 'unchanged' };
  }

  const blob = await put(LISTENING_HISTORY_BLOB, body, {
    access: 'public',
    token,
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: 'application/json; charset=utf-8',
    cacheControlMaxAge: 60,
  });

  lastUploadedHash = bodyHash;
  writePublicUrl(dataDir, blob.url);

  // Notify portfolio site to revalidate the listening page
  void notifyPortfolioRevalidate();

  return { url: blob.url };
}

async function notifyPortfolioRevalidate() {
  const url = process.env.PORTFOLIO_REVALIDATE_URL?.trim();
  const secret = process.env.PORTFOLIO_REVALIDATE_SECRET?.trim();
  if (!url || !secret) return;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
    });
    if (!res.ok) {
      console.warn(`[Portfolio] Revalidate returned ${res.status}`);
    } else {
      console.log('[Portfolio] Revalidate triggered');
    }
  } catch (error) {
    console.warn('[Portfolio] Revalidate failed:', error.message || String(error));
  }
}

export function scheduleVercelBlobSync(dataDir) {
  if (!isVercelBlobEnabled()) return;
  pendingSync = true;
  void flushVercelBlobSync(dataDir);
}

/**
 * @param {string} dataDir
 * @param {{ force?: boolean }} [options]
 */
export async function flushVercelBlobSync(dataDir, { force = false } = {}) {
  // If sync in flight, wait for it to complete before proceeding
  if (syncInFlight && currentSyncPromise) {
    await currentSyncPromise;
    // After waiting, check if we still need to sync
    if (!force && !pendingSync) return;
  }
  
  if (!force && !pendingSync) return;

  pendingSync = false;
  syncInFlight = true;
  
  currentSyncPromise = (async () => {
    try {
      const result = await syncPlayCountsToVercelBlob(dataDir, { force });
      if (result?.skipped) {
        if (force && result.reason === 'unchanged') {
          console.log('[Vercel Blob] Skipped sync (file unchanged)');
        }
        return;
      }
      if (result?.url) {
        console.log(`[Vercel Blob] Synced listening-history.json → ${result.url}`);
      }
    } catch (error) {
      const message = error.message || String(error);
      console.warn('[Vercel Blob] Sync failed:', message);
      pendingSync = true;
    } finally {
      syncInFlight = false;
      currentSyncPromise = null;
      if (pendingSync) {
        void flushVercelBlobSync(dataDir);
      }
    }
  })();
  
  await currentSyncPromise;
}

/**
 * @param {string} [dataDir]
 */
export function getVercelBlobPublicUrl(dataDir = process.env.PLAY_COUNTS_DIR || '/data') {
  const fromEnv = process.env.VERCEL_BLOB_PUBLIC_URL?.trim();
  if (fromEnv) return fromEnv;

  const urlPath = path.join(path.resolve(dataDir), PUBLIC_URL_FILENAME);
  try {
    if (fs.existsSync(urlPath)) {
      return fs.readFileSync(urlPath, 'utf8').trim();
    }
  } catch {
    // ignore
  }
  return null;
}