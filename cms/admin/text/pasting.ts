/**
 * What is pasted from a word processor or from another website, made ready before it is read as text: Word's lists
 * become lists, and what a page cannot have stays behind.
 */
import { urlProblem } from '../../shared/urls.mjs';

const styleOf = (el: Element) => el.getAttribute('style') || '';
const LEVEL = /mso-list:[^;]*\blevel(\d)/i;
const SIGN = /mso-list:\s*ignore/i;
const NUMBER = /^[(]?[\da-z]{1,5}[.)]/i;

/** Word writes a list as paragraphs, each with a typed sign before its words, and says in the style how deep it stands */
function makeLists(root: Element) {
  let open: Element[] = []; // the list of each level that the last entry stands in
  for (const line of Array.from(root.querySelectorAll('p')).filter((p) => LEVEL.test(styleOf(p)))) {
    if (line.previousElementSibling !== open[0]) open = [];
    const level = Math.min(Number(LEVEL.exec(styleOf(line))![1]), open.length + 1);
    const sign = Array.from(line.querySelectorAll('span')).find((span) => SIGN.test(styleOf(span)));
    const tag = NUMBER.test((sign?.textContent || '').trim()) ? 'ol' : 'ul';
    let list = open[level - 1];
    if (list?.tagName.toLowerCase() !== tag) {
      list = root.ownerDocument.createElement(tag);
      if (level > 1) open[level - 2].lastElementChild!.appendChild(list);
      else line.parentNode!.insertBefore(list, line);
    }
    open = [...open.slice(0, level - 1), list];
    sign?.parentNode!.removeChild(sign);
    const entry = list.appendChild(root.ownerDocument.createElement('li'));
    while (line.firstChild) entry.appendChild(line.firstChild);
    line.parentNode!.removeChild(line);
  }
}

/** `top`: the level of the headings that begin the page's sections. `isLess`: a picture stayed behind, since one that is kept on another
 *  website cannot be shown here */
export function readied(html: string, top = 2): { html: string; isLess: boolean } {
  if (/^(\s*<meta [^>]*>)*\s*<(t[dhrbf]|col|caption)/i.test(html)) return { html, isLess: false }; // pieces of a table, which would fall apart here
  const { body } = document.implementation.createHTMLDocument('');
  body.innerHTML = html;
  makeLists(body);
  const pictures = Array.from(body.querySelectorAll('img')).filter((img) => urlProblem(img.getAttribute('src') || '', 'image'));
  const empty = Array.from(body.querySelectorAll('p, h1, h2, h3, h4, h5, h6')).filter((line) => !line.textContent!.trim() && !line.querySelector('img'));
  for (const el of [...pictures, ...empty]) el.parentNode!.removeChild(el);
  // the title of a letter begins a section, and the headings under it stand below that (the title of a page is its own)
  const headings = body.querySelector('h1') ? Array.from(body.querySelectorAll('h1, h2, h3, h4, h5, h6')) : [];
  for (const old of headings) {
    const heading = body.ownerDocument.createElement(`h${Math.min(4, top - 1 + Number(old.tagName[1]))}`);
    while (old.firstChild) heading.appendChild(old.firstChild);
    old.parentNode!.replaceChild(heading, old);
  }
  // Google's documents come in one bold element that is not meant to be bold
  for (const el of Array.from(body.querySelectorAll('b[id^="docs-internal-guid"]'))) {
    while (el.firstChild) el.parentNode!.insertBefore(el.firstChild, el);
    el.parentNode!.removeChild(el);
  }
  return { html: body.innerHTML, isLess: pictures.length > 0 };
}
