/**
 * The parts of the site. Each may lay its pages out in its own way:
 * components/areas/<area>.tsx says how a page's text is arranged and what stands
 * above and below it, styles/areas/<area>.css how it looks (.page--<area>).
 */
export type Area = 'programme' | 'qjsp' | 'together' | 'connect' | 'heritage' | 'story' | 'about';

/** Read from the page's label and title, which the site editor's preview has too */
export function areaOf(kind: 'page' | 'story', doc: { eyebrow?: string | null; title?: string | null }): Area {
  if (kind === 'story') return 'story';
  const [label, title] = [doc?.eyebrow || '', doc?.title || ''];
  if (/mazaar/i.test(label) || /syedna/i.test(title)) return 'heritage';
  if (/qjsp/i.test(label)) return 'qjsp';
  if (/taqreeb|interfaith|humrahe khair/i.test(`${label} ${title}`)) return 'together';
  if (/program/i.test(label) || /centre|wellness/i.test(title)) return 'programme';
  return /connect/i.test(label) ? 'connect' : 'about';
}
