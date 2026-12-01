import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Settings › Debug mode. Plays are posted, but not to the history increment. */
export const useDebugMode = create<{
  enabled: boolean;
  setEnabled: (on: boolean) => void;
}>()(
  persist(
    (set) => ({
      enabled: false,
      setEnabled: (enabled) => set({ enabled }),
    }),
    { name: 'clio:debug-mode', version: 1 },
  ),
);

export interface DebugEntry {
  id: number;
  at: number;
  url: string;
  payload: unknown;
  status: number | null;
  response: unknown;
}

let nextId = 1;

/** The last play-count calls made while debug mode was on. */
export const useDebugLog = create<{
  entries: DebugEntry[];
  push: (entry: Omit<DebugEntry, 'id' | 'at'>) => void;
  clear: () => void;
}>()((set) => ({
  entries: [],
  push: (entry) =>
    set((state) => ({
      entries: [{ id: nextId++, at: Date.now(), ...entry }, ...state.entries].slice(0, 40),
    })),
  clear: () => set({ entries: [] }),
}));
