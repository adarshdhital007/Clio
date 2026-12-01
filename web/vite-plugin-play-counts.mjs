import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { playCountsDebugResponse } from './server/play-counts-api.mjs';
import { incrementPlayCount, readTextExport, readJsonExport } from './server/play-counts-store.mjs';
import { scheduleVercelBlobSync } from './server/play-counts-vercel-blob.mjs';

const webRoot = path.dirname(fileURLToPath(import.meta.url));

function readJsonBody(req, done) {
  let body = '';
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 64_000) req.destroy();
  });
  req.on('end', () => {
    try {
      done(null, body ? JSON.parse(body) : {});
    } catch (error) {
      done(error instanceof Error ? error : new Error('Invalid JSON body'));
    }
  });
}

export default function playCountsPlugin() {
  const dataDir =
    process.env.PLAY_COUNTS_DIR?.trim() || path.resolve(webRoot, '../data/play-counts');
  
  // Debug: check if token is loaded
  const hasToken = Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
  console.log('[play-counts] Plugin initialized');
  console.log('[play-counts] Data dir:', dataDir);
  console.log('[play-counts] Vercel Blob token:', hasToken ? 'LOADED ✓' : 'MISSING ✗');

  const handler = async (req, res, next) => {
    const url = req.url?.split('?')[0] || '';

    if (url === '/api/play-counts/health' && req.method === 'GET') {
      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/plain');
      res.end('ok');
      return;
    }

    if (url === '/api/play-counts/export.json' && req.method === 'GET') {
      try {
        const json = readJsonExport(dataDir);
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.statusCode = 200;
        res.end(json);
      } catch (error) {
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: error.message }));
      }
      return;
    }

    if (url === '/api/play-counts/export' && req.method === 'GET') {
      try {
        const text = readTextExport(dataDir);
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.statusCode = 200;
        res.end(text);
      } catch (error) {
        res.statusCode = 500;
        res.end(JSON.stringify({ ok: false, error: error.message }));
      }
      return;
    }

    if (url === '/api/play-counts/debug' && req.method === 'POST') {
      readJsonBody(req, (error, payload) => {
        if (error) {
          res.statusCode = 400;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, debug: true, stored: false, error: error.message }));
          return;
        }
        const result = playCountsDebugResponse(payload);
        res.statusCode = result.status;
        for (const [key, value] of Object.entries(result.headers ?? {})) res.setHeader(key, value);
        res.end(result.body);
      });
      return;
    }

    if (url !== '/api/play-counts/increment' || req.method !== 'POST') {
      next();
      return;
    }

    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 64_000) {
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        const payload = body ? JSON.parse(body) : {};
        const result = incrementPlayCount(dataDir, payload);
        scheduleVercelBlobSync(dataDir);
        res.setHeader('Content-Type', 'application/json');
        res.statusCode = 200;
        res.end(JSON.stringify({ ok: true, ...result }));
      } catch (error) {
        res.statusCode = 400;
        res.end(JSON.stringify({ ok: false, error: error.message }));
      }
    });
  };

  return {
    name: 'play-counts-plugin',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}