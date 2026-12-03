import os from 'node:os';
import path from 'node:path';
import { incrementPlayCount } from './play-counts-store.mjs';
import { flushR2Sync, hydrateStoreFromR2, isR2Enabled } from './play-counts-r2.mjs';

export function playCountsDataDir() {
  return process.env.PLAY_COUNTS_DIR?.trim() || path.join(os.tmpdir(), 'clio-play-counts');
}

/** @returns {{ status: number, headers?: Record<string, string>, body: string }} */
export function playCountsHealthResponse() {
  if (process.env.VERCEL && !isR2Enabled()) {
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
 * Same request shape as increment, with no store write and no R2 upload.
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
 * }>}
 */
export async function playCountsIncrementResponse(body) {
  if (process.env.VERCEL && !isR2Enabled()) {
    return {
      status: 503,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ ok: false, error: 'R2 credentials are not set' }),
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

  try {
    await hydrateStoreFromR2(dataDir);
    const result = incrementPlayCount(dataDir, payload);
    if (isR2Enabled()) await flushR2Sync(dataDir, { force: true });
    return {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ ok: true, ...result }),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('[play-counts] increment failed:', message);
    return {
      status: 500,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ ok: false, error: message }),
    };
  }
}