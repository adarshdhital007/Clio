import { create } from 'zustand';
import { usePlayer } from '@/state/player';

/** 0 = off, -1 = end of this track, otherwise minutes until pause. */
export type SleepTimerChoice = 0 | -1 | 5 | 10 | 15 | 30 | 45 | 60;

export const SLEEP_TIMER_OPTIONS: { value: SleepTimerChoice; label: string }[] = [
  { value: 0, label: 'Off' },
  { value: -1, label: 'End of track' },
  { value: 5, label: '5 minutes' },
  { value: 10, label: '10 minutes' },
  { value: 15, label: '15 minutes' },
  { value: 30, label: '30 minutes' },
  { value: 45, label: '45 minutes' },
  { value: 60, label: '1 hour' },
];

type SleepTimerState = {
  choice: SleepTimerChoice;
  /** Wall-clock deadline for timed mode; null when off or end-of-track. */
  endsAt: number | null;
  endOfTrack: boolean;
  setChoice: (choice: SleepTimerChoice) => void;
  clear: () => void;
};

let tickTimer: ReturnType<typeof setInterval> | null = null;

function pausePlayback() {
  const { status, togglePlay } = usePlayer.getState();
  if (status === 'playing' || status === 'buffering') togglePlay();
}

function stopTicking() {
  if (tickTimer !== null) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
}

function startTicking() {
  stopTicking();
  tickTimer = setInterval(() => {
    const { endsAt, clear } = useSleepTimer.getState();
    if (endsAt === null) {
      stopTicking();
      return;
    }
    if (Date.now() < endsAt) return;
    pausePlayback();
    clear();
  }, 1000);
}

export const useSleepTimer = create<SleepTimerState>((set) => ({
  choice: 0,
  endsAt: null,
  endOfTrack: false,

  setChoice(choice) {
    if (choice === 0) {
      stopTicking();
      set({ choice: 0, endsAt: null, endOfTrack: false });
      return;
    }
    if (choice === -1) {
      stopTicking();
      set({ choice: -1, endsAt: null, endOfTrack: true });
      return;
    }
    const endsAt = Date.now() + choice * 60_000;
    set({ choice, endsAt, endOfTrack: false });
    startTicking();
  },

  clear() {
    stopTicking();
    set({ choice: 0, endsAt: null, endOfTrack: false });
  },
}));

/** True once: end-of-track sleep is armed, then cleared. Player skips advance. */
export function consumeEndOfTrackSleepTimer(): boolean {
  const { endOfTrack, clear } = useSleepTimer.getState();
  if (!endOfTrack) return false;
  clear();
  return true;
}

export function formatSleepRemaining(endsAt: number, now = Date.now()): string {
  const ms = Math.max(0, endsAt - now);
  const totalSec = Math.ceil(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m <= 0) return `${s}s left`;
  return `${m}:${String(s).padStart(2, '0')} left`;
}
