import { playCountsHealthResponse } from '../../../server/play-counts-api.mjs';

export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).end();
    return;
  }

  const result = playCountsHealthResponse();
  res.status(result.status);
  for (const [key, value] of Object.entries(result.headers ?? {})) {
    res.setHeader(key, value);
  }
  res.end(result.body);
}