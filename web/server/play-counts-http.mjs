import http from 'http';
import { playCountsDebugResponse } from './play-counts-api.mjs';
import { incrementPlayCount, readTextExport, readJsonExport } from './play-counts-store.mjs';
import {
  flushVercelBlobSync,
  getVercelBlobPublicUrl,
  scheduleVercelBlobSync,
} from './play-counts-vercel-blob.mjs';

/**
 * @param {string} dataDir
 */
export function createPlayCountsServer(dataDir) {
  return http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');

    if (req.method === 'GET' && url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('ok');
      return;
    }

    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/export')) {
      try {
        const text = readTextExport(dataDir);
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(text);
      } catch (error) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: error.message }));
      }
      return;
    }

    if (req.method === 'GET' && url.pathname === '/export.json') {
      try {
        const json = readJsonExport(dataDir);
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(json);
      } catch (error) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: error.message }));
      }
      return;
    }

    if (req.method === 'GET' && url.pathname === '/public-url') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ok: true,
          publicUrl: getVercelBlobPublicUrl(dataDir),
        }),
      );
      return;
    }

    if (req.method === 'POST' && url.pathname === '/blob/sync') {
      flushVercelBlobSync(dataDir, { force: true })
        .then(() => {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              ok: true,
              publicUrl: getVercelBlobPublicUrl(dataDir),
            }),
          );
        })
        .catch((error) => {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: error.message }));
        });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/debug') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 64_000) req.destroy();
      });
      req.on('end', () => {
        let payload = {};
        try {
          payload = body ? JSON.parse(body) : {};
        } catch (error) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, debug: true, stored: false, error: error.message }));
          return;
        }
        const result = playCountsDebugResponse(payload);
        res.writeHead(result.status, result.headers);
        res.end(result.body);
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/increment') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
        if (body.length > 64_000) {
          req.destroy();
        }
      });
      req.on('end', async () => {
        try {
          const payload = body ? JSON.parse(body) : {};
          const result = incrementPlayCount(dataDir, payload);
          await flushVercelBlobSync(dataDir, { force: true });
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, ...result }));
        } catch (error) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: error.message }));
        }
      });
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: false, error: 'Not found' }));
  });
}