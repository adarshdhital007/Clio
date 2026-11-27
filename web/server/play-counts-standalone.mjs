import { createPlayCountsServer } from './play-counts-http.mjs';
import { getStorePaths, loadStore } from './play-counts-store.mjs';
import { flushVercelBlobSync, getVercelBlobPublicUrl } from './play-counts-vercel-blob.mjs';

const dataDir = process.env.PLAY_COUNTS_DIR || '/data';
const port = Number(process.env.PLAY_COUNTS_PORT || 3099);

const server = createPlayCountsServer(dataDir);
server.listen(port, '0.0.0.0', () => {
  console.log(`Play counts server listening on :${port}, data dir: ${dataDir}`);
  if (process.env.BLOB_READ_WRITE_TOKEN?.trim()) {
    const { jsonPath } = getStorePaths(dataDir);
    const hasEntries = Object.keys(loadStore(jsonPath).entries || {}).length > 0;
    if (!hasEntries) {
      console.log('[Vercel Blob] Skip startup sync until listening-history has entries');
      return;
    }
    void flushVercelBlobSync(dataDir, { force: true }).then(() => {
      const publicUrl = getVercelBlobPublicUrl(dataDir);
      if (publicUrl) {
        console.log(`[Vercel Blob] Public read URL: ${publicUrl}`);
      }
    });
  }
});