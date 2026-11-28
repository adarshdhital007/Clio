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

/** One increment per distinct track that actually starts playing (fire-and-forget with retry). */
export function recordPlayCount(track: Track | null | undefined): void {
  if (!track?.videoId) return;
  // Stealth: skip API so nothing is written locally, uploaded, or revalidated.
  if (!usePortfolioSyncSettings.getState().enabled) return;
  if (track.videoId === previousLoggedId) return;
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