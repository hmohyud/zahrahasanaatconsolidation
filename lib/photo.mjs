/** Drawings and pictures of documents and of writing (cuttings, posters, logos, calligraphy) are no photos. Their descriptions name them, a logo its file */
export const isDocument = (description, src) => /\b((illustration|drawing) of|cutting|print edition|schedule|banner (of|for)|quotation|slide|screenshot|calligraphy|(first|second) page)\b|^[^,]+ logo$/i.test(description || '') || /(^|[^a-z])logo([^a-z]|$)/i.test((src || '').split('/').pop());
/** What a screen showed has no paper that could blend into the page: it stands there like a photo */
export const isScreen = (description) => /\b(slide|screenshot)\b/i.test(description || '');

/**
 * Is a picture nothing but black lines on white, or on no ground at all? Such a drawing the site shows in its own gold.
 * `points`: its red, green, blue and alpha, one after the other, 300 points across or so.
 *
 * @param {ArrayLike<number>} points
 */
export function isInk(points) {
  let light = 0, dark = 0, coloured = 0;
  for (let i = 0; i < points.length; i += 4) {
    const onWhite = [0, 1, 2].map((c) => 255 - ((255 - points[i + c]) * points[i + 3]) / 255);
    const [least, most] = [Math.min(...onWhite), Math.max(...onWhite)];
    if (least > 235) light++;
    if (most < 128) dark++;
    if (most - least > 24) coloured++;
  }
  const all = points.length / 4;
  return light > 0.8 * all && dark > 0.002 * all && coloured < 0.005 * all;
}

/**
 * The photo that stands for a page elsewhere on the site, on a card or beside a
 * link, cropped as that page has it or says for there: its header photo, or else
 * the first photo in its text. Line drawings do not count, nor do pictures of documents.
 *
 * @param {Record<string, any>} data the page's settings
 * @param {string} content its text
 * @returns {{ src: string; focus: string | null; zoom: string | null } | null}
 */
export function photoOf(data, content) {
  if (data.heroImage) return { src: data.heroImage, focus: data.heroFocus || null, zoom: null };
  for (const [tag, markdown] of content.matchAll(/<MediaText\b[^>]*>|!\[[^\]]*\]\(([^)\s]+)\)/g)) {
    if (/illustration=\{true\}/.test(tag)) continue;
    const given = (name) => (new RegExp(` ${name}="([^"]+)"`).exec(tag) || [])[1] || null;
    const description = given('alt') || (/^!\[([^\]]*)\]/.exec(tag) || [])[1] || '';
    const src = markdown || given('image');
    if (src && !isDocument(description, src)) return { src, focus: given('cardFocus') || given('focus'), zoom: given('zoom') || (given('cardFocus') && '1.4') };
  }
  return null;
}
