import type { Track } from '@/data/music/types';
import { sizedArtwork } from '@/lib/artwork';
import { PlayCountsClient } from './playCountsClient';
import { usePortfolioSyncSettings } from './portfolioSyncSettings';

// Always use local Vite plugin API (no external Docker service)
const apiBase = '/api/play-counts';
const client = new PlayCountsClient(apiBase);
void client.probe();

function artistLine(track: Track): string {
  const names = track.artists.map((a) => a.name).filter(Boolean);
  return names.length ? names.join(', ') : 'Unknown Artist';
}

let previousLoggedId: string | null = null;

/**
 * One increment each time a track starts. The same id is skipped so pause/resume
 * and a second `play` event don't double count. `replay` is a restart of that
 * same id (repeat one), which is a new play.
 */
export function recordPlayCount(track: Track | null | undefined, replay = false): void {
  if (!track?.videoId) return;
  // Stealth: skip API so nothing is written locally, uploaded, or revalidated.
  if (!usePortfolioSyncSettings.getState().enabled) return;
  if (!replay && track.videoId === previousLoggedId) return;
  previousLoggedId = track.videoId;

  const imageUrl = track.thumbnail ? sizedArtwork(track.thumbnail, 320) : undefined;

  const payload = {
    trackId: track.videoId,
    title: track.title || 'Unknown Title',
    artists: artistLine(track),
    ...(imageUrl ? { imageUrl } : {}),
  };

  void client.increment(payload);
}

/** Reset client state (useful for testing or reconnection). */
export function resetPlayCountsClient(): void {
  client.reset();
}