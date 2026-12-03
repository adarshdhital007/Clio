import { readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
// @ts-expect-error local ESM vite plugin (no types)
import playCountsPlugin from '../vite-plugin-play-counts.mjs';
// @ts-expect-error local ESM vite plugin (no types)
import authPlugin from '../vite-plugin-auth.mjs';

// The development extension's id, pinned by its manifest `key`
// (web/extension/dev-key/). Read at build time so the page can message it.
function devExtensionId(): string {
  try {
    return readFileSync(new URL('../extension/dev-key/extension-id.txt', import.meta.url), 'utf8').trim();
  } catch {
    return '';
  }
}

const PLAY_COUNTS_ENV_KEYS = [
  'R2_ENDPOINT',
  'R2_BUCKET',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'PLAY_COUNTS_DIR',
  'PLAY_COUNTS_URL',
] as const;

const AUTH_ENV_KEYS = [
  'AUTH_USERNAME',
  'AUTH_PASSWORD',
  'AUTH_SESSION_SECRET',
  'VITE_AUTH_USERNAME',
  'VITE_AUTH_PASSWORD',
] as const;

const ROOT_VITE_KEYS = ['VITE_SITE_ORIGIN'] as const;

/** Play counts + Blob + Auth + build-time Vite vars: reads from root .env */
function applyRootEnv(mode: string): void {
  const rootDir = fileURLToPath(new URL('../../', import.meta.url));
  const loaded = loadEnv(mode, rootDir, '');
  for (const key of PLAY_COUNTS_ENV_KEYS) {
    const value = loaded[key]?.trim();
    if (value) process.env[key] = value;
  }
  for (const key of AUTH_ENV_KEYS) {
    const value = loaded[key]?.trim();
    if (value) process.env[key] = value;
  }
  for (const key of ROOT_VITE_KEYS) {
    const value = loaded[key]?.trim();
    if (value) process.env[key] = value;
  }
}

export default defineConfig(({ mode }) => {
  const appDir = fileURLToPath(new URL('.', import.meta.url));
  applyRootEnv(mode);
  const env = loadEnv(mode, appDir, '');
  const playCountsUpstream = env.PLAY_COUNTS_URL?.trim() || process.env.PLAY_COUNTS_URL?.trim() || '';

  // if (command === 'build') requirePartyServer(mode);

  const playCountsPlugins = playCountsUpstream ? [] : [playCountsPlugin()];
  const playCountsProxy = playCountsUpstream
    ? {
        '/api/play-counts': {
          target: playCountsUpstream,
          changeOrigin: true,
          rewrite: (p: string) => p.replace(/^\/api\/play-counts/, ''),
        },
      }
    : undefined;

  return {
    plugins: [react(), tailwindcss(), authPlugin(), ...playCountsPlugins],
    define: {
      DEV_EXTENSION_ID: JSON.stringify(devExtensionId()),
    },
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    // AutoMix's analysis worker (playback/automix): essentia.js's 2021-era
    // Emscripten glue breaks under dep pre-bundling, and the worker is a module.
    optimizeDeps: { exclude: ['essentia.js'] },
    worker: { format: 'es' },
    server: {
      // The extension's externally_connectable and DNR rules name this origin
      // exactly, so the port must not drift to 5174 when 5173 is busy.
      port: 5173,
      strictPort: true,
      proxy: playCountsProxy,
    },
  };
});
