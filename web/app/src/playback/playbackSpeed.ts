import { create } from 'zustand';

const STORAGE_KEY = 'clio:playback-speed';

export type PlaybackSpeed = 1 | 0.75 | 0.5;

export const PLAYBACK_SPEED_OPTIONS: { value: PlaybackSpeed; label: string }[] = [
  { value: 1, label: 'Normal' },
  { value: 0.75, label: '0.75×' },
  { value: 0.5, label: '0.5×' },
];

function loadSpeed(): PlaybackSpeed {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === '0.5') return 0.5;
    if (raw === '0.75') return 0.75;
  } catch {
    /* ignore */
  }
  return 1;
}

type PlaybackSpeedState = {
  speed: PlaybackSpeed;
  setSpeed: (speed: PlaybackSpeed) => void;
};

let onSpeedChange: ((speed: PlaybackSpeed) => void) | null = null;

/** Player registers this so speed changes reach the <audio> elements. */
export function registerPlaybackSpeedHandler(handler: (speed: PlaybackSpeed) => void) {
  onSpeedChange = handler;
}

export function userSpeedMultiplier(): number {
  return usePlaybackSpeed.getState().speed;
}

export const usePlaybackSpeed = create<PlaybackSpeedState>((set) => ({
  speed: loadSpeed(),
  setSpeed(speed) {
    try {
      localStorage.setItem(STORAGE_KEY, String(speed));
    } catch {
      /* ignore */
    }
    set({ speed });
    onSpeedChange?.(speed);
  },
}));

export function playbackSpeedLabel(speed: PlaybackSpeed): string {
  return PLAYBACK_SPEED_OPTIONS.find((o) => o.value === speed)?.label ?? 'Normal';
}
