/**
 * An agent's chat reply (ProgressEvent.replies) as blocks the chat draws itself: short
 * Markdown with bold topic lines, `- ` bullets (two spaces per level) and `[n]` fact references.
 * Drawn with Angular templates, not innerHTML, so a reference can be a real source button.
 */

export type Inline = { text: string; bold?: boolean } | { ref: number };
export interface ListItem {
  parts: Inline[];
  children: ListItem[];
}
export type Block =
  | { kind: 'p'; parts: Inline[] }
  | { kind: 'h'; parts: Inline[] }
  | { kind: 'ul'; items: ListItem[] };

const BULLET = /^(\s*)(?:[-*•]|\d+[.)])\s+(.*)$/;
const HEADING = /^(?:#{1,4}\s+(.+)|\*\*([^*]+)\*\*:?)$/;

/** Internal ids the agents use (F3, D7, P126...), alone or listed in brackets. */
export function scrubIds(text: string): string {
  return text
    .replace(/\s*\((?:\s*[A-Z]{1,3}\d{1,4}\s*,?)+\)/g, '')
    .replace(/\b[A-Z]{1,2}\d{1,4}\b/g, '')
    .replace(/\(\s*\)/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .trim();
}

/** **bold** and [n] references inside one line. */
export function inline(text: string): Inline[] {
  const parts: Inline[] = [];
  for (const piece of text.split(/(\*\*[^*]+\*\*|\[\d+\])/)) {
    if (!piece) continue;
    const ref = /^\[(\d+)\]$/.exec(piece);
    if (ref) parts.push({ ref: Number(ref[1]) });
    else if (piece.startsWith('**') && piece.endsWith('**') && piece.length > 4)
      parts.push({ text: piece.slice(2, -2), bold: true });
    else parts.push({ text: piece });
  }
  return parts;
}

export function parseReply(markdown: string): Block[] {
  const blocks: Block[] = [];
  let list: ListItem[] | null = null;
  let para: string[] = [];
  const flushPara = () => {
    if (para.length) blocks.push({ kind: 'p', parts: inline(para.join(' ')) });
    para = [];
  };
  for (const raw of markdown.split('\n')) {
    const line = raw.replace(/\s+$/, '');
    if (!line.trim()) {
      flushPara();
      list = null;
      continue;
    }
    const bullet = BULLET.exec(line);
    if (bullet) {
      flushPara();
      const item: ListItem = { parts: inline(bullet[2]), children: [] };
      if (!list) {
        list = [];
        blocks.push({ kind: 'ul', items: list });
      }
      const nested = bullet[1].length >= 2 && list.length > 0;
      (nested ? list[list.length - 1].children : list).push(item);
      continue;
    }
    const heading = HEADING.exec(line.trim());
    if (heading) {
      flushPara();
      list = null;
      blocks.push({ kind: 'h', parts: inline(heading[1] ?? heading[2]) });
      continue;
    }
    list = null;
    para.push(line.trim());
  }
  flushPara();
  return blocks;
}
