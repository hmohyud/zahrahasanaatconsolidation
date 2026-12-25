/** The gold motif behind the title of a page without a header photo. The drawings themselves are made
 *  by scripts/ornaments.mjs; how each one sits is under ORNAMENTS in styles/globals.css. */
export type Ornament = 'rosette' | 'keel' | 'roundel' | 'vine' | 'lattice';

/** Chosen by what the page is about, so pages that belong together share a motif: architecture for the
 *  mazaar and the Du'aat, illumination for learning, goldsmiths' work for the programmes, a vine for the
 *  stories. Read from the page's label and title, which the site editor's preview has too. */
export function ornamentFor(kind: 'page' | 'story', doc: { eyebrow?: string | null; title?: string | null }): Ornament {
  if (kind === 'story') return 'vine';
  const about = `${doc?.eyebrow || ''} ${doc?.title || ''}`;
  if (/mazaar|syedna|maulana|mausoleum|centre\b/i.test(about)) return 'keel';
  if (/qjsp|education|taqreeb|interfaith|scholar|appl(y|ication)/i.test(about)) return 'rosette';
  if (/program|wellness|financ|grant|food|nutrition|health|medical|livelihood/i.test(about)) return 'roundel';
  return 'lattice';
}
