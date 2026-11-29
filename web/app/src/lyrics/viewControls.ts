import { useSyncExternalStore } from 'react';

export type LyricsDownloadFormat = 'auto' | 'lrc' | 'ttml' | 'plain';

export interface LyricsViewControls {
  romanization: boolean;
  translation: boolean;
  format: LyricsDownloadFormat;
  toggleRomanization: () => void;
  toggleTranslation: () => void;
  setFormat: (format: LyricsDownloadFormat) => void;
  download: () => void;
}

let snapshot: LyricsViewControls | null = null;
const listeners = new Set<() => void>();

function publish(next: LyricsViewControls | null) {
  snapshot = next;
  listeners.forEach((listener) => listener());
}

export function useLyricsViewControls(): LyricsViewControls | null {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => snapshot,
    () => null,
  );
}

function pressed(button: HTMLButtonElement): boolean {
  return button.getAttribute('aria-pressed') === 'true';
}

/**
 * The romanize, translate, format, and download controls live in am-lyrics'
 * header. The header is hidden; settings drives those same buttons.
 */
export function bindLyricsViewControls(root: ShadowRoot): () => void {
  let roman: HTMLButtonElement | null = null;
  let translation: HTMLButtonElement | null = null;
  let format: HTMLSelectElement | null = null;
  let download: HTMLButtonElement | null = null;
  let frame = 0;

  const read = (): LyricsViewControls | null => {
    if (!roman || !translation || !format || !download) return null;
    const currentFormat = format.value;
    const formatValue: LyricsDownloadFormat =
      currentFormat === 'lrc' || currentFormat === 'ttml' || currentFormat === 'plain' ? currentFormat : 'auto';
    return {
      romanization: pressed(roman),
      translation: pressed(translation),
      format: formatValue,
      toggleRomanization: () => {
        if (!roman) return;
        const before = pressed(roman);
        roman.click();
        const next = read();
        if (!next) return;
        const now = pressed(roman);
        publish({ ...next, romanization: now === before ? !before : now });
      },
      toggleTranslation: () => {
        if (!translation) return;
        const before = pressed(translation);
        translation.click();
        const next = read();
        if (!next) return;
        const now = pressed(translation);
        publish({ ...next, translation: now === before ? !before : now });
      },
      setFormat: (value) => {
        if (!format) return;
        format.value = value;
        format.dispatchEvent(new Event('change', { bubbles: true }));
        const next = read();
        if (next) publish({ ...next, format: value });
      },
      download: () => download?.click(),
    };
  };

  const refresh = () => {
    roman = root.querySelector('[aria-label="Toggle romanization"]');
    translation = root.querySelector('[aria-label="Toggle translation"]');
    format = root.querySelector('.format-select');
    download = root.querySelector('[aria-label="Download lyrics"]');
    const next = read();
    if (!next) {
      if (snapshot) publish(null);
      return;
    }
    if (
      snapshot &&
      snapshot.romanization === next.romanization &&
      snapshot.translation === next.translation &&
      snapshot.format === next.format
    ) {
      return;
    }
    publish(next);
  };

  const observer = new MutationObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(refresh);
  });
  observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed'] });
  refresh();

  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
    publish(null);
  };
}
