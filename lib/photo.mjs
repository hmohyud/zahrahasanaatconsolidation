/**
 * The photo that stands for a page elsewhere on the site, on a card or beside a
 * link: its header photo, or else the first photo in its text. Line drawings
 * do not count, nor do pictures of documents, which their descriptions name.
 *
 * @param {Record<string, any>} data the page's settings
 * @param {string} content its text
 * @returns {{ src: string; focus: string | null } | null}
 */
export function photoOf(data, content) {
  if (data.heroImage) return { src: data.heroImage, focus: data.heroFocus || null };
  for (const [tag, markdown] of content.matchAll(/<MediaText\b[^>]*>|!\[[^\]]*\]\(([^)\s]+)\)/g)) {
    if (/illustration=\{true\}/.test(tag)) continue;
    const description = (/ alt="([^"]*)"/.exec(tag) || /^!\[([^\]]*)\]/.exec(tag) || [])[1] || '';
    if (/\b(cutting|schedule|banner|quotation|slide|screenshot|calligraphy|(first|second) page)\b/i.test(description)) continue;
    const src = markdown || (/ image="([^"]+)"/.exec(tag) || [])[1];
    if (src) return { src, focus: null };
  }
  return null;
}

/**
 * Where the small copy of a photo is kept. scripts/small-photos.mjs makes the
 * copies before each build.
 *
 * @param {string} src
 */
export const smallCopy = (src) =>
  `/assets/small/${src.replace(/^\/assets\/(uploads\/)?/, '').replace(/\.[a-z]+$/i, '').replace(/[^A-Za-z0-9_-]+/g, '-')}.webp`;
