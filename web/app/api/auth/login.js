import { loginHttpResponse } from '../../../server/auth.mjs';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).end();
    return;
  }

  let username;
  let password;
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    username = body?.username;
    password = body?.password;
  } catch {
    res.status(400).json({ ok: false, error: 'bad_request' });
    return;
  }

  const result = loginHttpResponse(username, password);
  res.status(result.status);
  for (const [key, value] of Object.entries(result.headers)) {
    res.setHeader(key, value);
  }
  res.end(result.body);
}