import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Settings › Save Listening Stats. When on (default), plays hit /api/play-counts
 * and sync to the portfolio blob + revalidate. Off = stealth: no local write,
 * no blob upload, no portfolio webhook.
 */
export const usePortfolioSyncSettings = create<{
  enabled: boolean;
  setEnabled: (on: boolean) => void;
}>()(
  persist(
    (set) => ({
      enabled: true,
      setEnabled: (enabled) => set({ enabled }),
    }),
    { name: 'clio:portfolio-sync', version: 1 },
  ),
);
