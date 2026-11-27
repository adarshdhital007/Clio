import { sessionHttpResponse } from '../../../server/auth.mjs';

export default function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).end();
    return;
  }

  const result = sessionHttpResponse(req.headers.cookie);
  res.status(result.status);
  for (const [key, value] of Object.entries(result.headers)) {
    res.setHeader(key, value);
  }
  res.end(result.body);
}