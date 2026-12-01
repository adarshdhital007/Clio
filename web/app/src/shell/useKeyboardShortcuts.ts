import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { toggleLiked } from '@/data/music/queries';
import { getPlayhead, usePlayer } from '@/state/player';
import { useUi, type SidePanel } from '@/state/ui';
import { useShortcuts } from './shortcutOpen';

/** Typing in a field shouldn't trigger the player. */
function typing(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null;
  if (!element) return false;
  return element.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(element.tagName);
}

function focusSearch(navigate: ReturnType<typeof useNavigate>) {
  const field = document.querySelector<HTMLInputElement>('input[type="search"]');
  if (field) return field.focus();
  navigate('/search');
  // The search page is lazy: focus its field once it has rendered (for up to 3 s).
  const started = performance.now();
  const attempt = () => {
    const field = document.querySelector<HTMLInputElement>('input[type="search"]');
    if (field) field.focus();
    else if (performance.now() - started < 3000) setTimeout(attempt, 50);
  };
  attempt();
}
/** Lyrics and Up Next. In the full-screen player that column is local state. */
function togglePanel(panel: Exclude<SidePanel, null>) {
  const ui = useUi.getState();
  if (ui.fullScreen) {
    window.dispatchEvent(new CustomEvent('clio:fullscreen-panel', { detail: panel === 'lyrics' ? 'lyrics' : 'queue' }));
    return;
  }
  ui.toggleSidePanel(panel);
}

function jumpFraction(digit: number) {
  const player = usePlayer.getState();
  const duration = player.nowPlaying?.durationSec ?? 0;
  if (duration <= 0) return;
  player.seek((digit / 10) * duration);
}

/**
 * Space play/pause; ← / → seek 10s, with Shift 30s; 0–9 jump through the song;
 * ⌘/Ctrl+→ / ← next/previous; ⌘/Ctrl+↑ / ↓ volume; M mute; S shuffle; R repeat;
 * A AutoPlay; H favorite; L or ] lyrics; Q Up Next; F full screen; [ or
 * ⌘/Ctrl+\ the sidebar; / or ⌘/Ctrl+F search; ? this list.
 * the sidebar; Esc closes the full-screen player, else the side panel.
 */
export function useKeyboardShortcuts() {
  const navigate = useNavigate();
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey) return;
      const player = usePlayer.getState();
      const command = event.metaKey || event.ctrlKey;
      if (useShortcuts.getState().open) {
        if (event.key === 'Escape') useShortcuts.getState().setOpen(false);
        return;
      }


      if (command && (event.key === 'f' || event.key === 'F')) {
        event.preventDefault();
        return focusSearch(navigate);
      }
      // ⌘B is Brave's reading list, and the browser handles it before the page.
      if (command && !event.shiftKey && event.key === '\\') {
        if ((event.target as HTMLElement | null)?.isContentEditable) return;
        event.preventDefault();
        return useUi.getState().toggleSidebarCollapsed();
      }
      if (typing(event.target)) return;

      if (event.key === ' ' && !command) {
        // A focused button already answers Space itself.
        if ((event.target as HTMLElement | null)?.closest('button, a, [role="slider"]')) return;
        event.preventDefault();
        return player.togglePlay();
      }
      if (event.key === '/' && !command) {
        event.preventDefault();
        return focusSearch(navigate);
      }
      if (event.key === '?' && !command) {
        event.preventDefault();
        return useShortcuts.getState().setOpen(true);
      }
      if ((event.key === 'm' || event.key === 'M') && !command && !event.shiftKey) {
        event.preventDefault();
        return player.toggleMute();
      }
      if (event.key === '[' && !command) {
        event.preventDefault();
        return useUi.getState().toggleSidebarCollapsed();
      }
      if ((event.key === 'l' || event.key === 'L' || event.key === ']') && !command) {
        event.preventDefault();
        return togglePanel('lyrics');
      }
      if ((event.key === 'q' || event.key === 'Q') && !command) {
        event.preventDefault();
        return togglePanel('up-next');
      }
      if ((event.key === 'f' || event.key === 'F') && !command) {
        event.preventDefault();
        const ui = useUi.getState();
        return ui.setFullScreen(!ui.fullScreen);
      }
      if ((event.key === 's' || event.key === 'S') && !command) {
        event.preventDefault();
        return player.toggleShuffle();
      }
      if ((event.key === 'r' || event.key === 'R') && !command) {
        event.preventDefault();
        return player.cycleRepeat();
      }
      if ((event.key === 'a' || event.key === 'A') && !command) {
        event.preventDefault();
        return player.setAutoplay(!player.autoplay);
      }
      if ((event.key === 'h' || event.key === 'H') && !command) {
        const videoId = player.nowPlaying?.videoId;
        if (!videoId) return;
        event.preventDefault();
        return toggleLiked(videoId);
      }
      if (!command && /^[0-9]$/.test(event.key) && !event.shiftKey) {
        event.preventDefault();
        return jumpFraction(Number(event.key));
      }
      if (!command && (event.key === 'ArrowRight' || event.key === 'ArrowLeft')) {
        const head = getPlayhead();
        if (!head) return;
        event.preventDefault();
        const step = event.shiftKey ? 30 : 10;
        player.seek(head.sec + (event.key === 'ArrowRight' ? step : -step));
        return;
      }
      if (event.key === 'Escape') {
        const ui = useUi.getState();
        // A menu or dialog over the player closes first, on its own.
        if ((event.target as HTMLElement | null)?.closest('[role="menu"], [role="dialog"]:not([data-full-screen])')) return;
        if (ui.fullScreen) ui.setFullScreen(false);
        else if (ui.sidePanel) ui.closeSidePanel();
        return;
      }
      if (!command) return;
      switch (event.key) {
        case 'ArrowRight':
          event.preventDefault();
          return player.next();
        case 'ArrowLeft':
          event.preventDefault();
          return player.previous();
        case 'ArrowUp':
          event.preventDefault();
          return player.setVolume(player.volume + 0.1);
        case 'ArrowDown':
          event.preventDefault();
          return player.setVolume(player.volume - 0.1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);
}
