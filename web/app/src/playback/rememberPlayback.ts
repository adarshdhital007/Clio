import { useState } from 'react';
import type { QueueEntry } from '@/playback/queue/timeline';
import { getPlayhead, usePlayer } from '@/state/player';

const KEY = 'clio:resume';
const BEHIND = 8;
const AHEAD = 25;

export interface RememberedPlayback {
  queue: QueueEntry[];
  index: number;
  positionSec: number;
}

function isEntry(value: unknown): value is QueueEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as QueueEntry;
  return typeof entry.entryId === 'string' && typeof entry.track?.videoId === 'string' && typeof entry.track.title === 'string';
}

export function readRememberedPlayback(): RememberedPlayback | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as RememberedPlayback | null;
    if (!saved || !Array.isArray(saved.queue) || !saved.queue.every(isEntry)) return null;
    if (saved.index < 0 || saved.index >= saved.queue.length) return null;
    if (typeof saved.positionSec !== 'number' || !Number.isFinite(saved.positionSec)) return null;
    return saved;
  } catch {
    return null;
  }
}

function windowOf(queue: QueueEntry[], index: number): { queue: QueueEntry[]; index: number } {
  const start = Math.max(0, index - BEHIND);
  const end = Math.min(queue.length, index + 1 + AHEAD);
  return { queue: queue.slice(start, end), index: index - start };
}

function write() {
  const { queue, index, nowPlaying, status } = usePlayer.getState();
  const entry = queue[index];
  // Loading still has the previous element's clock. Wait until this song is actually in front.
  if (!entry || status === 'loading' || nowPlaying?.videoId !== entry.track.videoId) return;
  const head = getPlayhead();
  if (!head) return;
  const sliced = windowOf(queue, index);
  const saved: RememberedPlayback = { queue: sliced.queue, index: sliced.index, positionSec: head.sec };
  localStorage.setItem(KEY, JSON.stringify(saved));
}

/** Remembers the song, where it was, and the nearby queue. An empty player does not erase it. */
export function rememberPlayback(): () => void {
  let last = 0;
  const save = (force: boolean) => {
    const now = Date.now();
    if (!force && now - last < 5000) return;
    last = now;
    write();
  };
  const unsubscribe = usePlayer.subscribe((state, prev) => {
    if (state.queue !== prev.queue || state.index !== prev.index || state.status !== prev.status) save(true);
  });
  const timer = window.setInterval(() => save(false), 5000);
  const onHide = () => save(true);
  window.addEventListener('pagehide', onHide);
  return () => {
    unsubscribe();
    window.clearInterval(timer);
    window.removeEventListener('pagehide', onHide);
  };
}

export function continueRemembered(saved: RememberedPlayback = readRememberedPlayback()!): void {
  if (!saved) return;
  usePlayer.getState().resumeQueue(saved.queue, saved.index, saved.positionSec);
}

/** The saved session, until this visit has a song loaded. */
export function useRememberedPlayback(): RememberedPlayback | null {
  const loaded = usePlayer((s) => s.nowPlaying !== null);
  const [saved] = useState(readRememberedPlayback);
  if (loaded || !saved) return null;
  return saved;
}

export function formatResumeTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = total % 60;
  const padded = String(rest).padStart(2, '0');
  if (hours) return `${hours}:${String(minutes).padStart(2, '0')}:${padded}`;
  return `${minutes}:${padded}`;
}
