import { useCallback, useRef } from 'react';

/**
 * Drag the left edge of a right-hand panel to change its width.
 * Positive pointer movement shrinks the panel (edge moves right).
 */
export function PanelResizeHandle({
  width,
  onWidth,
  label = 'Resize panel',
  enabled = true,
}: {
  width: number;
  onWidth: (width: number) => void;
  label?: string;
  /** Off hides the handle. The width still applies. */
  enabled?: boolean;
}) {
  const start = useRef<{ x: number; width: number } | null>(null);

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      event.preventDefault();
      const target = event.currentTarget;
      target.setPointerCapture(event.pointerId);
      start.current = { x: event.clientX, width };
    },
    [width],
  );

  const onPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!start.current) return;
      onWidth(start.current.width - (event.clientX - start.current.x));
    },
    [onWidth],
  );

  const endDrag = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!start.current) return;
    start.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  if (!enabled) return null;

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={Math.round(width)}
      tabIndex={0}
      className="absolute inset-y-0 left-0 z-2 w-1.5 -translate-x-1/2 cursor-ew-resize touch-none outline-none before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2 before:bg-vibrant-divider before:opacity-0 before:transition-opacity hover:before:opacity-100 focus-visible:before:opacity-100 active:before:opacity-100"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={(event) => {
        if (event.key === 'ArrowLeft') onWidth(width + 16);
        else if (event.key === 'ArrowRight') onWidth(width - 16);
      }}
    />
  );
}
