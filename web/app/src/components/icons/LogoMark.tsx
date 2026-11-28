import markSvg from '@/assets/logo-mark.svg?raw';

// Portfolio mark: a solid #00674F circle. Fill stays on the SVG so
// text-primary on the wordmark doesn't recolor it.
const markup = markSvg.replace(/width="[^"]+" height="[^"]+"/, 'width="100%" height="100%"');

export function LogoMark({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={className}
      style={{ display: 'inline-flex', width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}
