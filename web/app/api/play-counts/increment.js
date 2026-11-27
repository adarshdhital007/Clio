import { waitUntil } from '@vercel/functions';
import { playCountsIncrementResponse } from '../../../server/play-counts-api.mjs';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).end();
    return;
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = body ? JSON.parse(body) : {};
    } catch {
      res.status(400).json({ ok: false, error: 'Invalid JSON body' });
      return;
    }
  }

  const result = await playCountsIncrementResponse(body ?? {});
  if (result.afterResponse) {
    waitUntil(result.afterResponse);
  }
  res.status(result.status);
  for (const [key, value] of Object.entries(result.headers ?? {})) {
    res.setHeader(key, value);
  }
  res.end(result.body);
}