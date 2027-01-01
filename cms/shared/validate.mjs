/**
 * The gate every document passes through, twice: in the editor before a draft
 * is saved, and again in the publish step before anything is written to the
 * website. It is an allow-list. A document is accepted only if every field,
 * every piece of formatting and every link in it is one this file knows about;
 * anything else (raw HTML, scripts, unknown blocks, odd link types) is refused.
 *
 * validateDoc(kind, data) returns a list of problems in plain English, each in
 * a few words (cms/shared/why.mjs explains them). An empty list means the
 * document is safe to store and publish. problemsOf(kind, data) says the same
 * in parts, for whoever can be led to the place.
 */
import { EMAILS } from '../../lib/blocks.mjs';
import { BLOCKS, LEAF_BLOCKS, KINDS, LIMITS, SLUG, RESERVED_SLUGS, STORY_PREFIX, HEK_INLINE, HEK_KEY, HEK_BASE } from './schema.mjs';
import { emailProblem, urlProblem } from './urls.mjs';
import { BAD_LINE_CHARS as CONTROL_LINE, BAD_TEXT_CHARS as CONTROL_TEXT } from './chars.mjs';
import { isEmpty, isPlaceholder } from './ready.mjs';

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
const FOCUS = /^(\d{1,3}(\.\d{1,2})?%|left|right|top|bottom|center)( (\d{1,3}(\.\d{1,2})?%|left|right|top|bottom|center))?$/;
const PHONE = /^\+?[0-9][0-9 ().\-/]{3,40}$/;
// In page text, curly brackets mean "run this code" to the file format pages are
// stored in (MDX). A single one makes the whole page unreadable, so they are refused.
const BRACES = /[{}]/;
const NO_BRACES = 'cannot contain { or }';
// a paragraph beginning with these words (in small letters) is read as code by MDX
const CODE_START = /^[ \t]*(import|export)[ \t]/;

class Report {
  constructor() {
    this.errors = [];
    this.at = []; // the way down to what is being checked: names of fields and places in lists, down to one paragraph
    this.nodes = 0;
    this.chars = 0;
    // what the publish step is slow to read back (see LIMITS in schema.mjs)
    this.block = 0; // characters in the paragraph being checked
    this.brackets = 0; // "[", "]" and "<" characters
    this.lines = 0; // line breaks inside pieces of text
    this.words = ''; // how the paragraph being checked begins
  }
  add(where, what) {
    if (this.errors.length < 40) this.errors.push({ where, what, at: [...this.at] });
  }
  /** Checks something that is further down */
  into(steps, check) {
    const { length } = this.at;
    this.at.push(...steps);
    check();
    this.at.length = length;
  }
}

const LINE_FEED = String.fromCharCode(10);
const CARRIAGE_RETURN = String.fromCharCode(13);

/** How many times one character occurs in a piece of text. */
function count(text, ch) {
  let n = 0;
  for (let i = text.indexOf(ch); i !== -1; i = text.indexOf(ch, i + 1)) n += 1;
  return n;
}

/** Adds to a running total for the whole page, and reports once when it passes its limit. */
function tally(r, key, more, limit, path, message) {
  const before = r[key];
  r[key] += more;
  if (before <= limit && r[key] > limit) r.add(path, message);
}

/** Line breaks and brackets inside a piece of text, a picture description or a block setting. */
function tallySlow(v, path, r) {
  if (typeof v !== 'string') return;
  tally(r, 'lines', count(v, LINE_FEED) + count(v, CARRIAGE_RETURN), LIMITS.richLines, path, `the page has too many line breaks (the limit is ${LIMITS.richLines})`);
  tally(r, 'brackets', count(v, '[') + count(v, ']') + count(v, '<'), LIMITS.richBrackets, path, `the page has too many [ ] and < signs (the limit is ${LIMITS.richBrackets})`);
}

/** Runs the check of one paragraph's worth of text, then makes sure it was not too long, nor still to be written. */
function oneBlock(path, r, check) {
  r.block = 0;
  r.words = '';
  check();
  if (isPlaceholder(r.words)) r.add(path, `still says "${r.words.trim()}"`);
  if (r.block > LIMITS.richBlockChars) {
    r.add(path, `is too long for one paragraph (${r.block} characters, the limit is ${LIMITS.richBlockChars})`);
  }
}

function onlyKeys(obj, allowed, path, r) {
  for (const k of Object.keys(obj)) {
    if (!allowed.includes(k)) r.add(path, `has something the site does not understand ("${k}")`);
  }
}

function checkLine(v, max, path, r, multiline = false) {
  if (typeof v !== 'string') return r.add(path, 'must be text');
  if (v.length > max) r.add(path, `is too long (${v.length} characters, the limit is ${max})`);
  if ((multiline ? CONTROL_TEXT : CONTROL_LINE).test(v)) r.add(path, 'contains invisible characters');
}

/* ------------------------------------------------------------------ fields */

/** Does an entry of a list say nothing yet, or lead nowhere although it is there to lead somewhere? */
function isUnfilled(fields, entry) {
  const has = ({ name }) => (Array.isArray(entry[name]) ? entry[name].length > 0 : typeof entry[name] === 'string' ? entry[name].trim() !== '' : isObj(entry[name]));
  const [words, links, lists] = [['string', 'text'], ['link'], ['list', 'richtext', 'object']].map((types) => fields.filter(({ type }) => types.includes(type)));
  if (lists.some(has) || (lists.length && !links.length)) return false; // it only holds others together
  return (words.length > 0 && !words.some(has)) || (links.length > 0 && !links.some(has));
}

function checkField(field, v, path, r, depth) {
  switch (field.type) {
    case 'string':
      checkLine(v, field.max || LIMITS.string, path, r);
      if (typeof v === 'string' && v !== '') {
        // (the page makes a link of it)
        if (field.pattern === 'email' && emailProblem(v)) r.add(path, emailProblem(v));
        if (field.pattern === 'phone' && !PHONE.test(v)) r.add(path, 'is not a valid phone number');
      }
      return;
    case 'text':
      checkLine(v, field.max || LIMITS.text, path, r, true);
      if (field.emails && typeof v === 'string' && v.length <= LIMITS.text) {
        for (const address of v.split(EMAILS).filter((_, i) => i % 2)) if (emailProblem(address)) r.add(path, `"${address.slice(0, 60)}" ${emailProblem(address)}`);
      }
      return;
    case 'link':
    case 'image':
    case 'video':
    case 'iframe': {
      if (typeof v !== 'string') return r.add(path, 'must be text');
      if (v === '') return;
      const problem = urlProblem(v, field.type);
      if (problem) r.add(path, problem);
      return;
    }
    case 'select':
      if (typeof v !== 'string') return r.add(path, 'must be one of the listed choices');
      if (v !== '' && !field.options.some((o) => o.value === v)) r.add(path, 'must be one of the listed choices');
      return;
    case 'boolean':
      if (typeof v !== 'boolean') r.add(path, 'must be on or off');
      return;
    case 'number':
      if (typeof v !== 'number' || !Number.isFinite(v)) return r.add(path, 'must be a number');
      if (field.min !== undefined && v < field.min) r.add(path, `must be at least ${field.min}`);
      if (field.max !== undefined && v > field.max) r.add(path, `must be at most ${field.max}`);
      return;
    case 'focus':
      if (typeof v !== 'string') return r.add(path, 'must be text');
      if (v !== '' && !FOCUS.test(v)) r.add(path, 'must look like "50% 30%"');
      return;
    case 'tags':
      if (!Array.isArray(v)) return r.add(path, 'must be a list');
      if (v.length > LIMITS.tags) r.add(path, 'has too many items');
      v.forEach((t, i) => r.into([i], () => checkLine(t, 80, `${path} › ${i + 1}`, r)));
      return;
    case 'slugs':
      if (!Array.isArray(v)) return r.add(path, 'must be a list');
      if (v.length > LIMITS.tags) r.add(path, 'has too many items');
      v.forEach((t, i) => {
        if (typeof t !== 'string' || !SLUG.test(t) || t.length > 120) r.into([i], () => r.add(`${path} › ${i + 1}`, 'is not a valid file name'));
      });
      return;
    case 'object':
      checkFields(field.fields, v, path, r, depth + 1);
      if (field.whole && isObj(v) && Object.values(v).some(Boolean) && isUnfilled(field.fields, v)) r.add(path, 'is not filled in yet');
      return;
    case 'list':
      if (!Array.isArray(v)) return r.add(path, 'must be a list');
      if (v.length > (field.max || LIMITS.listItems)) r.add(path, 'has too many items');
      each(v, r, (item, i) => {
        checkFields(field.fields, item, `${path} › ${i + 1}`, r, depth + 1);
        if (isObj(item) && isUnfilled(field.fields, item)) r.add(`${path} › ${i + 1}`, 'is not filled in yet');
      });
      return;
    case 'richtext':
      return checkRichRoot(v, field.blocks || 'none', path, r, depth + 1);
    default:
      r.add(path, 'is of a kind the site does not understand');
  }
}

function checkFields(fields, value, path, r, depth = 0) {
  if (!isObj(value)) return r.add(path, 'is missing or damaged');
  if (depth > LIMITS.richDepth) return r.add(path, 'is nested too deeply');
  onlyKeys(value, fields.map((f) => f.name), path, r);
  for (const field of fields) {
    const v = value[field.name];
    const here = path ? `${path} › ${field.label}` : field.label;
    r.into([field.name], () => {
      const isThere = v !== undefined && v !== null;
      if (field.required && (!isThere || v === '')) r.add(here, 'is required');
      if (isThere) checkField(field, v, here, r, depth);
    });
  }
}

/* ------------------------------------------------------------- rich text */

function isVoid(children) {
  return (
    Array.isArray(children) &&
    (children.length === 0 ||
      (children.length === 1 && isObj(children[0]) && children[0].type === 'text' && children[0].text === '' && Object.keys(children[0]).length === 2))
  );
}

function enter(node, path, r, depth) {
  if (!isObj(node) || typeof node.type !== 'string') {
    r.add(path, 'is damaged');
    return false;
  }
  r.nodes += 1;
  if (r.nodes === LIMITS.richNodes + 1) r.add(path, 'the document is too large');
  if (r.nodes > LIMITS.richNodes) return false;
  if (depth > LIMITS.richDepth) {
    r.add(path, 'is nested too deeply');
    return false;
  }
  return true;
}

function checkRichRoot(root, blocks, path, r, depth) {
  if (!isObj(root) || root.type !== 'root' || !Array.isArray(root.children)) return r.add(path, 'is missing or damaged');
  onlyKeys(root, ['type', 'children'], path, r);
  r.into(['children'], () => {
    if (blocks === 'images') checkImageList(root.children, path, r, depth);
    else if (blocks === 'buttons') checkButtonList(root.children, path, r, depth);
    else checkBlocks(root.children, blocks, path, r, depth);
  });
}

/** One after the other, each with its place in the list */
const each = (nodes, r, check) => nodes.forEach((node, i) => r.into([i], () => check(node, i)));

function checkBlocks(nodes, blocks, path, r, depth) {
  each(nodes, r, (node, i) => {
    const here = `${path} › part ${i + 1}`;
    if (!enter(node, here, r, depth)) return;
    const t = node.type;
    if (t === 'p' || HEADINGS.includes(t)) {
      onlyKeys(node, ['type', 'children'], here, r);
      const first = Array.isArray(node.children) ? node.children[0] : null;
      if (t === 'p' && isObj(first) && first.type === 'text' && typeof first.text === 'string' && CODE_START.test(first.text)) {
        r.add(here, 'cannot begin with a small "import" or "export"');
      }
      return oneBlock(here, r, () => checkInline(node.children, here, r, depth + 1, true));
    }
    if (t === 'blockquote') {
      onlyKeys(node, ['type', 'children'], here, r);
      return oneBlock(here, r, () => checkInline(node.children, here, r, depth + 1, true));
    }
    if (t === 'ul' || t === 'ol') {
      onlyKeys(node, ['type', 'children'], here, r);
      return checkList(node, here, r, depth + 1);
    }
    if (t === 'hr') {
      onlyKeys(node, ['type', 'children'], here, r);
      if (!isVoid(node.children)) r.add(here, 'a divider cannot contain anything');
      return;
    }
    if (t === 'table') return checkTable(node, here, r, depth + 1);
    if (t === 'mdxJsxFlowElement') return checkBlock(node, blocks, here, r, depth + 1);
    r.add(here, `this kind of content is not allowed ("${t}")`);
  });
}

function checkList(list, path, r, depth) {
  if (!Array.isArray(list.children)) return r.add(path, 'is damaged');
  const items = (check) => r.into(['children'], () => each(list.children, r, check));
  items((li, i) => {
    const here = `${path} › item ${i + 1}`;
    if (!enter(li, here, r, depth)) return;
    if (li.type !== 'li' || !Array.isArray(li.children)) return r.add(here, 'is damaged');
    onlyKeys(li, ['type', 'children'], here, r);
    const parts = (inside) => r.into(['children'], () => each(li.children, r, inside));
    parts((child, j) => {
      if (!enter(child, here, r, depth + 1)) return;
      if (j === 0 && child.type === 'lic') {
        onlyKeys(child, ['type', 'children'], here, r);
        return oneBlock(here, r, () => checkInline(child.children, here, r, depth + 2, true));
      }
      if (j > 0 && (child.type === 'ul' || child.type === 'ol')) {
        onlyKeys(child, ['type', 'children'], here, r);
        return checkList(child, here, r, depth + 2);
      }
      r.add(here, 'a list item can only hold text and a nested list');
    });
  });
}

function checkTable(table, path, r, depth) {
  onlyKeys(table, ['type', 'children', 'props'], path, r);
  if (table.props !== undefined && table.props !== null) {
    const p = table.props;
    if (!isObj(p)) r.add(path, 'has damaged table settings');
    else {
      onlyKeys(p, ['align'], path, r);
      if (p.align !== undefined && !(Array.isArray(p.align) && p.align.length <= 40 && p.align.every((a) => a === null || ['left', 'right', 'center'].includes(a)))) {
        r.add(path, 'has damaged table settings');
      }
    }
  }
  if (!Array.isArray(table.children)) return r.add(path, 'is damaged');
  table.children.forEach((tr, i) => {
    const row = `${path} › row ${i + 1}`;
    if (!enter(tr, row, r, depth)) return;
    if (tr.type !== 'tr' || !Array.isArray(tr.children)) return r.add(row, 'is damaged');
    onlyKeys(tr, ['type', 'children'], row, r);
    tr.children.forEach((td, j) => {
      const cell = `${row} › cell ${j + 1}`;
      if (!enter(td, cell, r, depth + 1)) return;
      if (td.type !== 'td' || !Array.isArray(td.children)) return r.add(cell, 'is damaged');
      onlyKeys(td, ['type', 'children'], cell, r);
      td.children.forEach((p, k) => {
        if (!enter(p, cell, r, depth + 2)) return;
        if (p.type !== 'p') return r.add(cell, 'a table cell can only hold text');
        onlyKeys(p, ['type', 'children'], cell, r);
        oneBlock(cell, r, () => checkInline(p.children, cell, r, depth + 3, true));
      });
    });
  });
}

function checkBlock(node, blocks, path, r, depth) {
  onlyKeys(node, ['type', 'name', 'children', 'props'], path, r);
  const def = typeof node.name === 'string' && Object.prototype.hasOwnProperty.call(BLOCKS, node.name) ? BLOCKS[node.name] : null;
  if (!def) return r.add(path, `this block is not allowed ("${String(node.name).slice(0, 40)}")`);
  const here = `${path} (${def.label})`;
  if (blocks === 'none') return r.add(here, 'blocks cannot be placed here');
  if (blocks === 'leaf' && !LEAF_BLOCKS.includes(node.name)) return r.add(here, 'this block cannot be placed inside another block');
  if (!isVoid(node.children)) r.add(here, 'is damaged');
  const props = node.props === undefined ? {} : node.props;
  if (!isObj(props)) return r.add(here, 'is damaged');
  onlyKeys(props, def.fields.map((f) => f.name), here, r);
  if (isEmpty(node.name, props)) r.add(here, 'is not filled in yet');
  for (const field of def.fields) {
    const v = props[field.name];
    if (v === undefined || v === null) continue;
    const where = `${here} › ${field.label}`;
    r.into(['props', field.name], () => {
      if (field.type === 'richtext') return checkRichRoot(v, def.nest ? 'leaf' : def.images ? 'images' : def.buttons ? 'buttons' : 'none', where, r, depth + 1);
      checkField(field, v, where, r, depth);
      if (typeof v === 'string' && BRACES.test(v)) r.add(where, NO_BRACES);
      tallySlow(v, where, r);
    });
  }
}

function checkInline(nodes, path, r, depth, allowLinks) {
  if (!Array.isArray(nodes)) return r.add(path, 'is damaged');
  for (const node of nodes) {
    if (!enter(node, path, r, depth)) return;
    switch (node.type) {
      case 'text': {
        onlyKeys(node, ['type', 'text', 'bold', 'italic'], path, r);
        if (typeof node.text !== 'string') {
          r.add(path, 'is damaged');
          break;
        }
        if (CONTROL_TEXT.test(node.text)) r.add(path, 'contains invisible characters');
        if (BRACES.test(node.text)) r.add(path, `"${node.text.slice(0, 40)}" ${NO_BRACES}`);
        if ((node.bold !== undefined && node.bold !== true) || (node.italic !== undefined && node.italic !== true)) r.add(path, 'has damaged formatting');
        r.chars += node.text.length;
        if (r.chars > LIMITS.richChars && r.chars - node.text.length <= LIMITS.richChars) r.add(path, 'the document is too long');
        if (r.words.length < 100) r.words += node.text;
        r.block += node.text.length;
        tallySlow(node.text, path, r);
        break;
      }
      case 'break':
        onlyKeys(node, ['type', 'children'], path, r);
        if (!isVoid(node.children)) r.add(path, 'is damaged');
        break;
      case 'img': {
        onlyKeys(node, ['type', 'url', 'alt', 'caption', 'children'], path, r);
        const problem = urlProblem(node.url, 'image');
        if (problem) r.add(`${path} › image`, problem);
        if (node.alt !== undefined && node.alt !== null) checkLine(node.alt, LIMITS.text, `${path} › image description`, r, true);
        for (const v of [node.url, node.alt, node.caption]) if (typeof v === 'string' && BRACES.test(v)) r.add(`${path} › image`, NO_BRACES);
        if (node.caption !== undefined && node.caption !== null) checkLine(node.caption, LIMITS.text, `${path} › image caption`, r, true);
        tallySlow(node.alt, `${path} › image description`, r);
        tallySlow(node.caption, `${path} › image caption`, r);
        if (!isVoid(node.children)) r.add(path, 'is damaged');
        break;
      }
      case 'a': {
        if (!allowLinks) {
          r.add(path, 'a link cannot be placed inside another link');
          break;
        }
        onlyKeys(node, ['type', 'url', 'title', 'children'], path, r);
        const problem = urlProblem(goesTo(node), 'link');
        if (node.url === '') r.add(path, `"${wordsOf(node).slice(0, 60)}" has no link`);
        else if (problem) r.add(`${path} › link "${String(node.url).slice(0, 60)}"`, problem);
        if (node.title !== undefined && node.title !== null) checkLine(node.title, LIMITS.string, `${path} › link title`, r);
        for (const v of [node.url, node.title]) if (typeof v === 'string' && BRACES.test(v)) r.add(`${path} › link`, NO_BRACES);
        checkInline(node.children, path, r, depth + 1, false);
        break;
      }
      default:
        r.add(path, `this kind of content is not allowed ("${String(node.type).slice(0, 40)}")`);
    }
  }
}

/** Where a link leads. An address typed as words ("www.example.org") comes back from the page's file as a link over http, and the site makes https of it (lib/url.ts). */
const wordsOf = (node) => (Array.isArray(node.children) ? node.children.map((c) => (c && c.text) || '').join('') : '');
function goesTo(node) {
  const words = wordsOf(node);
  return /^www[.]/i.test(words) && node.url === `http://${words}` ? `https://${words}` : node.url;
}

/** Gallery and carousel content: one picture per line, nothing else. */
function checkImageList(nodes, path, r, depth) {
  each(nodes, r, (p, i) => {
    const here = `${path} › image ${i + 1}`;
    if (!enter(p, here, r, depth)) return;
    if (p.type !== 'p' || !Array.isArray(p.children)) return r.add(here, 'a gallery can only hold images');
    onlyKeys(p, ['type', 'children'], here, r);
    for (const c of p.children) {
      if (isObj(c) && c.type === 'text' && typeof c.text === 'string' && c.text.trim() === '' && Object.keys(c).length === 2) {
        // blank text between pictures is allowed, but it still counts towards the page's limits
        tallySlow(c.text, here, r);
        if (c.text.length > LIMITS.richBlockChars) r.add(here, `holds too much blank space (the limit is ${LIMITS.richBlockChars} characters)`);
        continue;
      }
      if (!isObj(c) || c.type !== 'img') {
        r.add(here, 'a gallery can only hold images');
        continue;
      }
      checkInline([c], here, r, depth + 1, false);
    }
  });
}

/** Button row content: links with plain-text labels, nothing else. */
function checkButtonList(nodes, path, r, depth) {
  each(nodes, r, (p, i) => {
    const here = `${path} › line ${i + 1}`;
    if (!enter(p, here, r, depth)) return;
    if (p.type !== 'p' || !Array.isArray(p.children)) return r.add(here, 'a button row can only hold buttons');
    onlyKeys(p, ['type', 'children'], here, r);
    oneBlock(here, r, () => {
      for (const c of p.children) {
        if (isObj(c) && c.type === 'text' && typeof c.text === 'string' && c.text.trim() === '' && Object.keys(c).length === 2) {
          // blank text between buttons is allowed, but it still counts towards the page's limits
          tallySlow(c.text, here, r);
          if (c.text.length > LIMITS.richBlockChars) r.add(here, `holds too much blank space (the limit is ${LIMITS.richBlockChars} characters)`);
          continue;
        }
        if (!isObj(c) || c.type !== 'a') {
          r.add(here, 'a button row can only hold buttons');
          continue;
        }
        if (Array.isArray(c.children) && c.children.some((x) => !isObj(x) || x.type !== 'text')) r.add(here, 'a button label must be plain text');
        checkInline([c], here, r, depth + 1, true);
      }
    });
  });
}

/* --------------------------------------------------- Humrahe Khair pages */

function checkHekText(nodes, path, r, depth, inLink) {
  if (!Array.isArray(nodes)) return r.add(path, 'is damaged');
  if (depth > 6) return r.add(path, 'is nested too deeply');
  for (const n of nodes) {
    r.nodes += 1;
    if (r.nodes > LIMITS.richNodes) return r.add(path, 'the page has too many changes');
    if (!isObj(n) || typeof n.t !== 'string') {
      r.add(path, 'is damaged');
      continue;
    }
    if (n.t === 'text') {
      onlyKeys(n, ['t', 'v'], path, r);
      checkLine(n.v, LIMITS.text, path, r);
    } else if (n.t === 'br') {
      onlyKeys(n, ['t'], path, r);
    } else if (n.t === 'a') {
      onlyKeys(n, ['t', 'href', 'c'], path, r);
      if (inLink) r.add(path, 'a link cannot be placed inside another link');
      const problem = urlProblem(n.href, 'link');
      if (problem) r.add(`${path} › link "${String(n.href).slice(0, 60)}"`, problem);
      checkHekText(n.c, path, r, depth + 1, true);
    } else if (HEK_INLINE.includes(n.t)) {
      onlyKeys(n, ['t', 'c'], path, r);
      checkHekText(n.c, path, r, depth + 1, inLink);
    } else {
      r.add(path, `this kind of formatting is not allowed ("${n.t.slice(0, 20)}")`);
    }
  }
}

function checkHek(data, r) {
  if (!isObj(data)) return r.add('The page', 'is damaged');
  onlyKeys(data, ['text', 'links', 'images', 'base'], 'The page', r);
  // `base` says which copy of the page the changes were made against (its fingerprint), so the
  // build can tell when the page has been edited by hand since. It may be left out, but not malformed.
  if (data.base !== undefined && !(typeof data.base === 'string' && HEK_BASE.test(data.base))) {
    r.add('The page', 'has a damaged record of which copy of the page it was made for');
  }
  let count = 0;
  for (const [group, letter] of [
    ['text', 't'],
    ['links', 'l'],
    ['images', 'i'],
  ]) {
    const entries = data[group];
    if (entries === undefined) continue;
    if (!isObj(entries)) {
      r.add('The page', 'is damaged');
      continue;
    }
    for (const [key, value] of Object.entries(entries)) {
      count += 1;
      if (count > 3000) return r.add('The page', 'has too many changes');
      if (!HEK_KEY.test(key) || key[0] !== letter) {
        r.add('The page', 'has a change that does not belong to any part of it');
        continue;
      }
      if (group === 'text') checkHekText(value, 'A piece of text', r, 0, false);
      else if (group === 'links') {
        const problem = urlProblem(value, 'link');
        if (problem) r.add(`Link "${String(value).slice(0, 60)}"`, problem);
      } else {
        if (!isObj(value)) {
          r.add('A picture', 'is damaged');
          continue;
        }
        onlyKeys(value, ['src', 'alt'], 'A picture', r);
        if (value.src !== undefined) {
          const problem = urlProblem(value.src, 'hekimage');
          if (problem) r.add('A picture', problem);
        }
        if (value.alt !== undefined) checkLine(value.alt, 1000, 'A picture description', r);
      }
    }
  }
}

/* ------------------------------------------------------------------ entry */

const UPLOAD = /(?:uploads|images)\/cms\/[a-f0-9]{40}[.](?:webp|jpg)/g;

/**
 * Problems with a document of the given kind; an empty list means it is safe.
 * `where` says in words where it is ('' for the whole of it) and `what` what is
 * wrong there; `at` is the way to it in the data, for the editor to go there.
 */
export function problemsOf(kind, data) {
  const whole = (what) => [{ where: '', what, at: [] }];
  const r = new Report();
  const def = Object.prototype.hasOwnProperty.call(KINDS, kind) ? KINDS[kind] : null;
  if (!def && kind !== 'hek') return whole(`Unknown kind of document ("${String(kind).slice(0, 40)}")`);
  let text = '';
  try {
    text = JSON.stringify(data) || '';
  } catch {
    return whole('The document is damaged');
  }
  if (text.length > LIMITS.docBytes) return whole('The document is too large');
  if (new Set(text.match(UPLOAD)).size > LIMITS.pictures) return whole(`The document shows more than ${LIMITS.pictures} uploaded pictures`);
  if (kind === 'hek') checkHek(data, r);
  else checkFields(def.fields, data, '', r);
  return r.errors;
}
/** The same, a line for each */
export const validateDoc = (kind, data) => problemsOf(kind, data).map(({ where, what }) => (where ? `${where}: ${what}` : what));

const PLACE = /^(?:part|item|row|cell|line|image)? ?\d+$/; // it says where something is, and not what
/** The same for somebody who is led to the place: without the way there, which is long */
export function shortly({ where, what }) {
  const name = where.split(' › ').pop().replace(/ [(].*$/, '');
  const says = /^(?:is|has|cannot|contains|must|holds|may|only|leads)\b/.test(what) ? `${!name || PLACE.test(name) ? 'this' : name} ${what}` : what;
  return says.slice(0, 1).toUpperCase() + says.slice(1);
}

/**
 * Problem with a page or story file name, or null when it is fine. `kind` is
 * 'page' or 'story'; when it is left out the name is checked as a page's.
 */
export function slugProblem(slug, kind = 'page') {
  if (typeof slug !== 'string' || slug === '') return 'Give the page a file name';
  if (slug.length > 160) return 'The file name is too long';
  if (!SLUG.test(slug)) return 'Use lower-case letters, numbers and hyphens only, e.g. "summer-camp-2027"';
  if (RESERVED_SLUGS.includes(slug)) return `"${slug}" is used by the site itself`;
  // Pages and stories share one set of web addresses, and stories are published as
  // story-<name>.html. A page named that way could take over a story's address.
  if (kind !== 'story' && slug.startsWith(STORY_PREFIX)) {
    return `A page's file name cannot start with "${STORY_PREFIX}"`;
  }
  // ...and every story is named that way, so a page and a story can never want the same address.
  if (kind === 'story' && (!slug.startsWith(STORY_PREFIX) || slug.length === STORY_PREFIX.length)) {
    return `A story's file name starts with "${STORY_PREFIX}", e.g. "${STORY_PREFIX}summer-camp-2027"`;
  }
  return null;
}
