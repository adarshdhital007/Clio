import type { Track } from '@/data/music/types';
import { sizedArtwork } from '@/lib/artwork';
import { useDebugMode } from './debugMode';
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
/** A start whose queue row has no title yet. Filled in once the video metadata arrives. */
let pending: { videoId: string; replay: boolean } | null = null;

/**
 * One increment each time a track starts from the beginning. A second `play`
 * event from that same start is skipped, and so is a resume from the middle.
 * Starting the song over arms a new count via `armPlayCount`.
 */
export function armPlayCount(videoId: string): void {
  if (previousLoggedId === videoId) previousLoggedId = null;
}

export function recordPlayCount(track: Track | null | undefined, replay = false): void {
  if (!track?.videoId) return;
  if (!replay && track.videoId === previousLoggedId) return;
  // A bare video id (the debug page) plays before its title exists. Wait for it.
  if (!track.title.trim()) {
    pending = { videoId: track.videoId, replay };
    return;
  }
  if (pending && pending.videoId !== track.videoId) pending = null;
  commitPlayCount(track);
}

/** Send a count that was waiting on the loaded video's title and artist. */
export function flushPlayCount(track: Track | null | undefined): void {
  if (!track?.videoId || !pending || pending.videoId !== track.videoId) return;
  const replay = pending.replay;
  pending = null;
  if (!track.title.trim()) {
    if (!replay && track.videoId === previousLoggedId) return;
    commitPlayCount(track);
    return;
  }
  recordPlayCount(track, replay);
}

function commitPlayCount(track: Track): void {
  previousLoggedId = track.videoId;
  if (pending?.videoId === track.videoId) pending = null;

  const debug = useDebugMode.getState().enabled;
  // Stealth: skip the history write. Debug mode still posts, but not to /increment.
  if (!debug && !usePortfolioSyncSettings.getState().enabled) return;

  const imageUrl = track.thumbnail ? sizedArtwork(track.thumbnail, 320) : undefined;

  const payload = {
    trackId: track.videoId,
    title: track.title || 'Unknown Title',
    artists: artistLine(track),
    ...(imageUrl ? { imageUrl } : {}),
  };

  void client.increment(payload, debug);
}

/** Reset client state (useful for testing or reconnection). */
export function resetPlayCountsClient(): void {
  client.reset();
}