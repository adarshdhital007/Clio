import os from 'node:os';
import path from 'node:path';
import { incrementPlayCount } from './play-counts-store.mjs';
import {
  flushVercelBlobSync,
  hydrateStoreFromBlob,
  isVercelBlobEnabled,
} from './play-counts-vercel-blob.mjs';

export function playCountsDataDir() {
  return process.env.PLAY_COUNTS_DIR?.trim() || path.join(os.tmpdir(), 'clio-play-counts');
}

/** @returns {{ status: number, headers?: Record<string, string>, body: string }} */
export function playCountsHealthResponse() {
  if (process.env.VERCEL && !isVercelBlobEnabled()) {
    return {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      body: 'play counts storage not configured',
    };
  }
  return {
    status: 200,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    body: 'ok',
  };
}

/**
 * @param {unknown} body
 * @returns {Promise<{ status: number, headers?: Record<string, string>, body: string }}>}
 */
export async function playCountsIncrementResponse(body) {
  if (process.env.VERCEL && !isVercelBlobEnabled()) {
    return {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ ok: false, error: 'BLOB_READ_WRITE_TOKEN is not set' }),
    };
  }

  const payload = body && typeof body === 'object' ? body : {};
  const dataDir = playCountsDataDir();

  try {
    await hydrateStoreFromBlob(dataDir);
    const result = incrementPlayCount(dataDir, payload);
    if (isVercelBlobEnabled()) {
      await flushVercelBlobSync(dataDir, { force: true });
    }
    return {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ ok: true, ...result }),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ ok: false, error: message }),
    };
  }
}