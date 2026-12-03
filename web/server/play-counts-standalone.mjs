import { createPlayCountsServer } from './play-counts-http.mjs';
import { getStorePaths, loadStore } from './play-counts-store.mjs';
import { flushR2Sync, isR2Enabled, objectUrl } from './play-counts-r2.mjs';

const dataDir = process.env.PLAY_COUNTS_DIR || '/data';
const port = Number(process.env.PLAY_COUNTS_PORT || 3099);

const server = createPlayCountsServer(dataDir);
server.listen(port, '0.0.0.0', () => {
  console.log(`Play counts server listening on :${port}, data dir: ${dataDir}`);
  if (isR2Enabled()) {
    const { jsonPath } = getStorePaths(dataDir);
    const hasEntries = Object.keys(loadStore(jsonPath).entries || {}).length > 0;
    if (!hasEntries) {
      console.log('[R2] Skip startup sync until listening-history has entries');
      return;
    }
    void flushR2Sync(dataDir, { force: true }).then(() => {
      console.log(`[R2] Object: ${objectUrl()}`);
    });
  }
});