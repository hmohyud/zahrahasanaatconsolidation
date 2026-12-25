/**
 * A sentence or two from a page, as plain text: what search engines and shared
 * links (WhatsApp, Facebook) show under its title.
 */
type Node = { type?: string; text?: string; children?: Node[]; props?: { children?: Node } };

const textOf = (n: Node): string => (typeof n.text === 'string' ? n.text : (n.children || []).map(textOf).join(''));

/** The page's paragraphs in order, also those inside a photo-and-text or a coloured panel */
function paragraphs(n: Node | undefined, out: string[]): string[] {
  if (!n) return out;
  if (n.type === 'p') {
    const text = textOf(n).replace(/\s+/g, ' ').trim();
    const arabic = (text.match(/[؀-ۿ]/g) || []).length;
    if (text.length >= 40 && arabic < text.length * 0.2) out.push(text);
    return out;
  }
  (n.children || []).forEach((c) => paragraphs(c, out));
  paragraphs(n.props?.children, out);
  return out;
}

/** The points of its lists, for a page without a paragraph */
function points(n: Node | undefined, out: string[]): string[] {
  if (!n) return out;
  if (n.type === 'li') {
    const text = (n.children || []).filter((c) => !/^[uo]l$/.test(c.type || '')).map(textOf).join(' ');
    out.push(text.replace(/\s+/g, ' ').trim().replace(/[.;,]$/, ''));
    return out; // what stands under a point is detail
  }
  (n.children || []).forEach((c) => points(c, out));
  points(n.props?.children, out);
  return out;
}

/** Cut at the end of a sentence if one ends late enough, otherwise after a whole word */
function shorten(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max + 1);
  const sentence = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  if (sentence >= max * 0.55) return cut.slice(0, sentence + 1);
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s,;:–—-]+$/, '')}…`;
}

export function summary(subtitle: string | null | undefined, body?: Node, max = 170): string {
  const own = (subtitle || '').replace(/\s+/g, ' ').trim();
  if (own.length >= 60) return shorten(own, max);
  const first = paragraphs(body, []);
  return shorten(first.join(' ') || own || points(body, []).filter(Boolean).join(' · '), max);
}
