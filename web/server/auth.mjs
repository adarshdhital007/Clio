import crypto from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_ENV_KEYS = [
  'AUTH_USERNAME',
  'AUTH_PASSWORD',
  'AUTH_SESSION_SECRET',
  'VITE_AUTH_USERNAME',
  'VITE_AUTH_PASSWORD',
];

function parseDotEnv(content) {
  const out = {};
  for (const line of content.split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

/** Root `.env` is loaded on each auth request so changes apply after restart without stale process.env. */
export function ensureAuthEnvLoaded() {
  if (process.env.VERCEL) return;
  const rootDir = fileURLToPath(new URL('../../', import.meta.url));
  for (const file of ['.env', '.env.local']) {
    const envPath = join(rootDir, file);
    if (!existsSync(envPath)) continue;
    const parsed = parseDotEnv(readFileSync(envPath, 'utf8'));
    for (const key of ROOT_ENV_KEYS) {
      const value = parsed[key]?.trim();
      if (value) process.env[key] = value;
    }
  }
}

export function authConfigured() {
  return Boolean(expectedUser() && expectedPassword());
}

const MAX_USERNAME = 128;
const MAX_PASSWORD = 256;
const MAX_BODY = 4096;
const SESSION_MS = 24 * 60 * 60 * 1000;
const COOKIE_NAME = 'clio_auth';

/** Printable ASCII only — blocks null bytes, HTML, and most injection payloads in credentials. */
const SAFE_CREDENTIAL = /^[\x21-\x7E]+$/;

export function normalizeCredential(value, maxLen) {
  if (typeof value !== 'string') return null;
  const normalized = value.normalize('NFKC');
  if (normalized.length === 0 || normalized.length > maxLen) return null;
  if (!SAFE_CREDENTIAL.test(normalized)) return null;
  return normalized;
}

function timingSafeEqualString(a, b) {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function expectedUser() {
  return process.env.AUTH_USERNAME?.trim() || process.env.VITE_AUTH_USERNAME?.trim() || '';
}

function expectedPassword() {
  return process.env.AUTH_PASSWORD?.trim() || process.env.VITE_AUTH_PASSWORD?.trim() || '';
}

function sessionSecret() {
  const secret = process.env.AUTH_SESSION_SECRET?.trim();
  if (secret && secret.length >= 32) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_SESSION_SECRET must be set (32+ chars) in production');
  }
  return 'clio-dev-session-secret-change-in-env';
}

export function verifyLogin(username, password) {
  const user = normalizeCredential(username, MAX_USERNAME);
  const pass = normalizeCredential(password, MAX_PASSWORD);
  if (!user || !pass) return false;

  const envUser = expectedUser();
  const envPass = expectedPassword();
  if (!envUser || !envPass) return false;

  return timingSafeEqualString(user, envUser) && timingSafeEqualString(pass, envPass);
}

export function createSessionCookie() {
  const exp = String(Date.now() + SESSION_MS);
  const sig = crypto.createHmac('sha256', sessionSecret()).update(exp).digest('base64url');
  const value = `${exp}.${sig}`;
  const maxAge = Math.floor(SESSION_MS / 1000);
  return {
    value,
    header: `${COOKIE_NAME}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}`,
  };
}

export function clearSessionCookie() {
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;
}

export function verifySessionCookie(cookieHeader) {
  if (!cookieHeader) return false;
  const match = cookieHeader.match(new RegExp(`(?:^|;\\s*)${COOKIE_NAME}=([^;]+)`));
  if (!match) return false;
  const token = match[1];
  const dot = token.lastIndexOf('.');
  if (dot <= 0) return false;
  const payload = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const exp = Number(payload);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const expected = crypto.createHmac('sha256', sessionSecret()).update(payload).digest('base64url');
  try {
    const a = Buffer.from(sig, 'utf8');
    const b = Buffer.from(expected, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > MAX_BODY) {
        req.destroy();
        reject(new Error('payload_too_large'));
      }
    });
    req.on('end', () => {
      try {
        if (!body.trim()) {
          resolve({});
          return;
        }
        const parsed = JSON.parse(body);
        if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
          reject(new Error('invalid_json'));
          return;
        }
        resolve(parsed);
      } catch (error) {
        reject(error);
      }
    });
    req.on('error', reject);
  });
}

export function loginHttpResponse(username, password) {
  ensureAuthEnvLoaded();
  if (!authConfigured()) {
    return {
      status: 503,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      body: JSON.stringify({
        ok: false,
        error: 'auth_not_configured',
        detail: 'Set AUTH_USERNAME and AUTH_PASSWORD in the host environment, then redeploy.',
      }),
    };
  }
  if (verifyLogin(username, password)) {
    const session = createSessionCookie();
    return {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'Set-Cookie': session.header,
      },
      body: JSON.stringify({ ok: true }),
    };
  }
  return {
    status: 401,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify({ ok: false, error: 'invalid_credentials' }),
  };
}

export function sessionHttpResponse(cookieHeader) {
  ensureAuthEnvLoaded();
  const ok = verifySessionCookie(cookieHeader);
  return {
    status: ok ? 200 : 401,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    body: JSON.stringify({ ok }),
  };
}

/** Node connect middleware (Vite dev / preview). */
export function createAuthMiddleware() {
  return async (req, res, next) => {
    ensureAuthEnvLoaded();

    const url = req.url?.split('?')[0] || '';

    if (url === '/api/auth/session' && req.method === 'GET') {
      const ok = verifySessionCookie(req.headers.cookie);
      res.statusCode = ok ? 200 : 401;
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify({ ok }));
      return;
    }

    if (url === '/api/auth/logout' && req.method === 'POST') {
      res.statusCode = 204;
      res.setHeader('Set-Cookie', clearSessionCookie());
      res.end();
      return;
    }

    if (url !== '/api/auth/login' || req.method !== 'POST') {
      next();
      return;
    }

    res.setHeader('Cache-Control', 'no-store');

    if (!authConfigured()) {
      res.statusCode = 503;
      res.setHeader('Content-Type', 'application/json');
      res.end(
        JSON.stringify({
          ok: false,
          error: 'auth_not_configured',
          detail: 'Set AUTH_USERNAME and AUTH_PASSWORD in the project .env, then restart the dev server.',
        }),
      );
      return;
    }

    try {
      const payload = await readJsonBody(req);
      const username = payload.username;
      const password = payload.password;

      if (verifyLogin(username, password)) {
        const session = createSessionCookie();
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Set-Cookie', session.header);
        res.end(JSON.stringify({ ok: true }));
      } else {
        res.statusCode = 401;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ ok: false, error: 'invalid_credentials' }));
      }
    } catch {
      res.statusCode = 400;
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: false, error: 'bad_request' }));
    }
  };
}