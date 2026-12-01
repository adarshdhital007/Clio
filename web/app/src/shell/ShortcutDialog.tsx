import { X } from 'lucide-react';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { commandShortcut } from '@/lib/platform';
import { useShortcuts } from './shortcutOpen';

const ROWS: [string, string][] = [
  ['Space', 'Play or pause'],
  ['←  →', 'Seek 10 seconds'],
  ['Shift ←  →', 'Seek 30 seconds'],
  ['0-9', 'Jump to that tenth of the song'],
  [`${commandShortcut('←')}  ${commandShortcut('→')}`, 'Previous or next'],
  [`${commandShortcut('↑')}  ${commandShortcut('↓')}`, 'Volume'],
  ['M', 'Mute'],
  ['S', 'Shuffle'],
  ['R', 'Repeat'],
  ['A', 'AutoPlay'],
  ['H', 'Favorite'],
  ['L  or  ]', 'Lyrics'],
  ['Q', 'Up Next'],
  ['F', 'Full screen player'],
  [`[  or  ${commandShortcut('\\')}`, 'Collapse the sidebar'],
  [`/  or  ${commandShortcut('F')}`, 'Search'],
  ['Esc', 'Close the player, then the side panel'],
];

/** The shortcut list. Open with ? from anywhere that isn't a text field. */
export function ShortcutDialog() {
  const open = useShortcuts((s) => s.open);
  const setOpen = useShortcuts((s) => s.setOpen);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-(--z-modal) grid animate-fade place-items-center bg-scrim"
      onPointerDown={(e) => e.target === e.currentTarget && setOpen(false)}
    >
      <div
        className="w-[min(760px,calc(100vw-32px))] animate-zoom rounded-[14px] bg-page"
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
      >
        <header className="flex items-center justify-between px-5 pt-[18px] pb-2">
          <h2 className="type-title-2-emphasized">Keyboard shortcuts</h2>
          <button
            className="grid size-[30px] place-items-center rounded-full bg-[#333336] text-secondary"
            aria-label="Close"
            onClick={() => setOpen(false)}
          >
            <X size={16} />
          </button>
        </header>
        <ul className="grid grid-cols-2 gap-x-8 px-5 pb-5">
          {ROWS.map(([keys, action]) => (
            <li key={action} className="flex items-center justify-between gap-3 border-t-[0.5px] border-t-divider py-2">
              <span className="min-w-0 truncate type-body text-primary">{action}</span>
              <kbd className="shrink-0 type-callout text-secondary">{keys}</kbd>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}
