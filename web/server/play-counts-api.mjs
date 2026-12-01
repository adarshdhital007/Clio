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
 * Same request shape as increment, with no store write and no blob upload.
 * @param {unknown} body
 * @returns {{ status: number, headers: Record<string, string>, body: string }}
 */
export function playCountsDebugResponse(body) {
  const payload = body && typeof body === 'object' ? body : {};
  const headers = { 'Content-Type': 'application/json; charset=utf-8' };
  if (!String(payload.trackId || '').trim()) {
    return {
      status: 400,
      headers,
      body: JSON.stringify({ ok: false, debug: true, stored: false, error: 'trackId is required', payload }),
    };
  }
  return {
    status: 200,
    headers,
    body: JSON.stringify({ ok: true, debug: true, stored: false, payload }),
  };
}

/**
 * @param {unknown} body
 * @returns {Promise<{
 *   status: number,
 *   headers?: Record<string, string>,
 *   body: string,
 *   afterResponse?: Promise<void>,
 * }>}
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
  if (!String(payload.trackId || '').trim()) {
    return {
      status: 400,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ ok: false, error: 'trackId is required' }),
    };
  }

  const dataDir = playCountsDataDir();

  const afterResponse = (async () => {
    try {
      await hydrateStoreFromBlob(dataDir);
      incrementPlayCount(dataDir, payload);
      if (isVercelBlobEnabled()) {
        await flushVercelBlobSync(dataDir, { force: true });
      }
    } catch (error) {
      console.error('[play-counts] background increment failed:', error);
    }
  })();

  return {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ ok: true }),
    afterResponse,
  };
}