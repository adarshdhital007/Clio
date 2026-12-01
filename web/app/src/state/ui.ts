import { create } from 'zustand';

export type SidePanel = 'up-next' | 'lyrics' | null;

const BANNER_KEY = 'clio:install-banner-dismissed';
const SIDE_WIDTH_KEY = 'clio:side-panel-width';
const FULL_LYRICS_WIDTH_KEY = 'clio:full-lyrics-width';
const SIDEBAR_COLLAPSED_KEY = 'clio:sidebar-collapsed';
const SIDE_PANEL_KEY = 'clio:side-panel';

const SIDE_WIDTH_MIN = 400;
const SIDE_WIDTH_MAX = 560;
const FULL_LYRICS_WIDTH_MIN = 600;
const FULL_LYRICS_WIDTH_MAX = 720;

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function loadWidth(key: string, fallback: number, min: number, max: number): number {
  const raw = Number(localStorage.getItem(key));
  return Number.isFinite(raw) ? clamp(raw, min, max) : fallback;
}

function applySidebarCollapsed(collapsed: boolean) {
  if (typeof document === 'undefined') return;
  document.documentElement.toggleAttribute('data-sidebar-collapsed', collapsed);
}

function rememberSidebar(collapsed: boolean) {
  localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0');
  applySidebarCollapsed(collapsed);
}

interface UiState {
  /** The right-hand glass panel (report §7); one of Up Next or Lyrics at a time. */
  sidePanel: SidePanel;
  toggleSidePanel: (panel: Exclude<SidePanel, null>) => void;
  closeSidePanel: () => void;
  /** Side panel width in px (lyrics / Up Next). */
  sidePanelWidth: number;
  setSidePanelWidth: (width: number) => void;
  /** Full-screen lyrics column width in px. */
  fullLyricsWidth: number;
  setFullLyricsWidth: (width: number) => void;
  /** The full-screen player: artwork, controls and lyrics over the artwork's mesh (report §7). */
  fullScreen: boolean;
  setFullScreen: (open: boolean) => void;
  /** The sidebar as a drawer, below 484px where it's otherwise hidden. */
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  /** Desktop icon-rail; remembered in localStorage. */
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  toggleSidebarCollapsed: () => void;
  /** The extension install banner, dismissed for this tab only. */
  installBannerDismissed: boolean;
  dismissInstallBanner: () => void;
}

function loadSidePanel(): SidePanel {
  const saved = localStorage.getItem(SIDE_PANEL_KEY);
  return saved === 'lyrics' || saved === 'up-next' ? saved : null;
}

function rememberSidePanel(panel: SidePanel) {
  if (panel) localStorage.setItem(SIDE_PANEL_KEY, panel);
  else localStorage.removeItem(SIDE_PANEL_KEY);
}

export const useUi = create<UiState>()((set) => ({
  sidePanel: loadSidePanel(),
  toggleSidePanel: (panel) =>
    set((s) => {
      const sidePanel = s.sidePanel === panel ? null : panel;
      rememberSidePanel(sidePanel);
      return { sidePanel };
    }),
  closeSidePanel: () => {
    rememberSidePanel(null);
    set({ sidePanel: null });
  },
  sidePanelWidth: loadWidth(SIDE_WIDTH_KEY, SIDE_WIDTH_MIN, SIDE_WIDTH_MIN, SIDE_WIDTH_MAX),
  setSidePanelWidth: (width) => {
    const sidePanelWidth = clamp(width, SIDE_WIDTH_MIN, SIDE_WIDTH_MAX);
    localStorage.setItem(SIDE_WIDTH_KEY, String(sidePanelWidth));
    set({ sidePanelWidth });
  },
  fullLyricsWidth: loadWidth(FULL_LYRICS_WIDTH_KEY, FULL_LYRICS_WIDTH_MIN, FULL_LYRICS_WIDTH_MIN, FULL_LYRICS_WIDTH_MAX),
  setFullLyricsWidth: (width) => {
    const fullLyricsWidth = clamp(width, FULL_LYRICS_WIDTH_MIN, FULL_LYRICS_WIDTH_MAX);
    localStorage.setItem(FULL_LYRICS_WIDTH_KEY, String(fullLyricsWidth));
    set({ fullLyricsWidth });
  },
  fullScreen: false,
  setFullScreen: (fullScreen) => set({ fullScreen }),
  drawerOpen: false,
  setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
  sidebarCollapsed: localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1',
  setSidebarCollapsed: (sidebarCollapsed) => {
    rememberSidebar(sidebarCollapsed);
    set({ sidebarCollapsed });
  },
  toggleSidebarCollapsed: () =>
    set((s) => {
      const sidebarCollapsed = !s.sidebarCollapsed;
      rememberSidebar(sidebarCollapsed);
      return { sidebarCollapsed };
    }),
  installBannerDismissed: sessionStorage.getItem(BANNER_KEY) === '1',
  dismissInstallBanner: () => {
    sessionStorage.setItem(BANNER_KEY, '1');
    set({ installBannerDismissed: true });
  },
}));

applySidebarCollapsed(useUi.getState().sidebarCollapsed);

// For browser-driven tests, next to __bcPlayer.
if (import.meta.env.DEV) Object.assign(window, { __bcUi: useUi });
