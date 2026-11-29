import type { Helpers, Log, Misc, Parser } from 'youtubei.js/web';

type Youtubei = {
  Helpers: typeof Helpers;
  Misc: typeof Misc;
  Parser: typeof Parser;
  Log: typeof Log;
};

let installed = false;

/**
 * youtubei.js 18.1.0 has no class for LiveBadge or MusicIconBadge, so every
 * browse warns and invents one. Two other fields arrive as a different node
 * than the library asks for: an icon badge in a thumbnail slot, and a message
 * where a tab expected a shelf. It already drops both. This only stops the
 * warning. Anything else still logs, in one line.
 */
export function installParserNodes(youtubei: Youtubei): void {
  if (installed) return;
  installed = true;

  const { YTNode } = youtubei.Helpers;
  const { Text } = youtubei.Misc;

  class LiveBadge extends YTNode {
    static override type = 'LiveBadge';

    label: InstanceType<typeof Text> | null;
    watch_page_visibility: string;

    constructor(data: { label?: Record<string, unknown>; watchPageVisibility?: string }) {
      super();
      this.label = data.label ? new Text(data.label) : null;
      this.watch_page_visibility = data.watchPageVisibility ?? '';
    }
  }

  class MusicIconBadge extends YTNode {
    static override type = 'MusicIconBadge';

    icon_type: string;
    background_color: number;

    constructor(data: { icon?: { iconType?: string }; backgroundColor?: number }) {
      super();
      this.icon_type = data.icon?.iconType ?? '';
      this.background_color = data.backgroundColor ?? 0;
    }
  }

  youtubei.Parser.addRuntimeParser('LiveBadge', LiveBadge);
  youtubei.Parser.addRuntimeParser('MusicIconBadge', MusicIconBadge);
  youtubei.Parser.setParserErrorHandler((error) => {
    if (error.error_type === 'typecheck' && knownMismatch(error.classname, error.expected)) return;
    youtubei.Log.warn('Parser', describeParserError(error));
  });
}

function knownMismatch(classname: string, expected: string | string[]): boolean {
  const list = Array.isArray(expected) ? expected : [expected];
  if (classname === 'MusicIconBadge' && list.includes('MusicThumbnail')) return true;
  return classname === 'Message' && list.includes('SectionList');
}

function describeParserError(error: Parser.ParserError): string {
  if (error.error_type === 'class_not_found') return `${error.classname} not found`;
  if (error.error_type === 'typecheck') {
    const expected = Array.isArray(error.expected) ? error.expected.join(' | ') : error.expected;
    return `got ${error.classname} expected ${expected}`;
  }
  return `${error.classname} ${error.error_type}`;
}
