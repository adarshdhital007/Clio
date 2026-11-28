import { lazy, Suspense, useEffect } from 'react';
import { useUi } from '@/state/ui';
import { PanelResizeHandle } from './PanelResizeHandle';
import { UpNext } from './UpNext';

// am-lyrics is large; it loads the first time the panel opens (prompt §3).
const LyricsPanel = lazy(() => import('./LyricsPanel').then((m) => ({ default: m.LyricsPanel })));

/** Up Next / Lyrics glass panel (report §7). */
export function SidePanel() {
  const panel = useUi((s) => s.sidePanel);
  // Hidden under the full-screen player, which has its own lyrics: one am-lyrics at a time.
  const fullScreen = useUi((s) => s.fullScreen);
  const width = useUi((s) => s.sidePanelWidth);
  const setWidth = useUi((s) => s.setSidePanelWidth);

  useEffect(() => {
    document.documentElement.style.setProperty('--side-panel-width', `${width}px`);
  }, [width]);

  if (!panel || fullScreen) return null;

  return (
    <aside
      className="absolute inset-y-0 right-0 z-(--z-web-chrome) flex w-(--side-panel-width) animate-slide-in flex-col glass-material shadow-glass max-sm:w-full"
      aria-label={panel === 'up-next' ? 'Up Next' : 'Lyrics'}
    >
      <div className="max-sm:hidden">
        <PanelResizeHandle width={width} onWidth={setWidth} label="Resize side panel" />
      </div>
      {panel === 'up-next' ? (
        <UpNext />
      ) : (
        <Suspense fallback={null}>
          <LyricsPanel />
        </Suspense>
      )}
    </aside>
  );
}
