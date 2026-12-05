#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getStorePaths, loadStore, renderTextFile, sortStoreEntries } from '../web/server/play-counts-store.mjs';

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
const { jsonPath, txtPath } = getStorePaths(path.join(root, 'data/play-counts'));

const before = loadStore(jsonPath);
const after = sortStoreEntries(before);
fs.writeFileSync(jsonPath, `${JSON.stringify(after, null, 2)}\n`, 'utf8');
fs.writeFileSync(txtPath, renderTextFile(after), 'utf8');

console.log(
  `listening-history v${after.version}: ${Object.keys(before.entries || {}).length} keys -> ${Object.keys(after.entries || {}).length} keys`,
);