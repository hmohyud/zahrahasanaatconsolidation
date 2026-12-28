/**
 * Proves the page people edit (cms/admin/text): that it is the page visitors see, and that nothing of the
 * text is lost or changed on the way in and out.
 *   1. every page and story comes out of the editor's own document as it went in, letter for letter;
 *   2. every one of them is drawn in the editor inside the same elements as on the site, and so is what people
 *      may write next;
 *   3. every look can be set and cleared again, and sections can be moved, copied, added and taken out
 *      with their looks: the file says just that, and is the same as before when it is undone by hand;
 *   4. what is offered ready-made cannot be published before its words are written, and can be after; a new
 *      page can be as it is, with its photos;
 *   5. every choice has a picture of its own;
 *   6. what is offered first for a place suits its words, and the words make room for a single piece;
 *   7. from its way through the file, everything in a page is found in the text;
 *   8. what is pasted from a stranger's page is seen, all of it.
 * Run: npx tsx cms/tests/page.test.ts
 */
import fs from 'fs';
import { createRequire } from 'module';
import path from 'path';
import { getSchema } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import { EditorState, NodeSelection, TextSelection } from '@tiptap/pm/state';
import * as pmView from '@tiptap/pm/view';
import * as tmdx from '@tinacms/mdx';
import matter from 'gray-matter';
import React from 'react';
import { BLOCKS, bodyField, zoom } from '../../lib/blocks.mjs';
import { ART, DRAWINGS, ENDINGS, HEADERS, HOME_FIGURES, HOME_PLATES, RELATED, SITE_LOOKS, STORY_LISTS, TEXTS, WORDS_BESIDE } from '../../lib/looks.mjs';
import { KINDS } from '../shared/schema.mjs';
import { isPlaceholder, READY } from '../shared/ready.mjs';
import { applyChange, changeProblem } from '../shared/tagging.mjs';
import { validateDoc } from '../shared/validate.mjs';

// the site's page code is written for Next, which supplies React to it; here it has to be put in reach by hand
(globalThis as any).React = React;

const LF = String.fromCharCode(10);
let failures = 0;
const fail = (what: string) => {
  failures++;
  if (failures <= 25) console.log('  FAIL', what);
};
const canon = (v: any) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

async function main() {
  const { arrange, flatten, fromFile, settle, toFile } = await import('../admin/text/arrange');
  const { drawArticle } = await import('../admin/text/drawing');
  const { extensions } = await import('../admin/text/nodes');
  const sections = await import('../admin/text/sections');
  const blocks = await import('../admin/text/blocks');
  const pictures = await import('../admin/text/pictures');
  const { together } = await import('../../lib/words');
  const { found, suited, unfit } = await import('../admin/text/suits');
  const { telling } = await import('../admin/text/alike');
  const { blank } = await import('../admin/NewDoc');
  const { PageEditing, withLine } = await import('../admin/text/editing');
  const { placeIn } = await import('../admin/text/ways');
  const { hasRoomForDrawing } = await import('../../components/RichBody');
  const schema = getSchema(extensions as any);
  const parse = (mdx: string): any => (tmdx as any).parseMDX(mdx, bodyField, (u: string) => u);
  const write = (body: any): string => (tmdx as any).serializeMDX(body, bodyField, (u: string) => u);
  const site = JSON.parse(fs.readFileSync('content/settings/site.json', 'utf8'));

  const pages: { name: string; kind: 'page' | 'story'; doc: any }[] = [
    ['content/pages', 'page'],
    ['content/stories', 'story'],
  ].flatMap(([dir, kind]) =>
    fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.mdx'))
      .map((f) => {
        const { data, content } = matter(fs.readFileSync(path.join(dir, f), 'utf8'));
        return { name: f, kind: kind as any, doc: { ...data, body: parse(content) } };
      }),
  );

  /** The elements of a drawing down to the lines of text, and the words in each, as one string */
  const outline = (tree: any): string => {
    if (typeof tree === 'string') return tree;
    const inside = tree.children.map(outline).join('');
    // the site joins words with a space that does not break; the editor leaves the space, and does not let them break
    if (tree.attrs.style === 'white-space: nowrap') return inside.replace(/ /g, '\u00a0');
    if (tree.attrs.class === 'one-word') return `{${inside}}`;
    return /^(cms-mark|cms-line|strong|b|em|a|br|span)$/.test(tree.tag) ? inside : `<${tree.tag} ${tree.attrs.class || ''}>${inside}</${tree.tag}>`;
  };
  const treeOf = (drawn: any): any => (typeof drawn === 'string' ? drawn : { tag: drawn[0], attrs: drawn[1], children: drawn.slice(2).map(treeOf) });
  const editorTree = (node: PMNode): any => {
    if (node.isText) return node.text;
    if (node.type.name === 'hardBreak') return '';
    const { drawn, dress } = node.attrs;
    if (drawn || dress?.drawn) return treeOf(drawn || dress.drawn);
    return { tag: dress?.tag || `undressed-${node.type.name}`, attrs: dress?.attrs || {}, children: inTheirElements(node.content.content) };
  };
  /** What is in a node, inside the elements that the site puts around some of its words */
  const inTheirElements = (children: readonly PMNode[], depth = 0): any[] => {
    const out: any[] = [];
    for (let i = 0; i < children.length; ) {
      const pieceOf = (child?: PMNode) => child?.marks.filter((mark) => /^(piece|kept)$/.test(mark.type.name))[depth];
      const piece = pieceOf(children[i]);
      let end = i + 1;
      while (piece && pieceOf(children[end])?.eq(piece)) end++;
      out.push(piece ? { tag: piece.attrs.tag, attrs: piece.attrs.attrs, children: inTheirElements(children.slice(i, end), depth + 1) } : editorTree(children[i]));
      i = end;
    }
    return out;
  };

  let slowest = 0;
  const likeTheSite = (name: string, kind: 'page' | 'story', doc: any) => {
    const plain = fromFile(doc.body, schema);
    if (canon(toFile(plain)) !== canon(doc.body)) fail(`${name} is changed by the editor`);
    if (write(toFile(plain)) !== write(doc.body)) fail(`${name} would be written out differently`);
    const start = performance.now();
    const page = arrange(plain, { kind, doc, site });
    slowest = Math.max(slowest, performance.now() - start);
    if (!flatten(page.doc).doc.eq(plain)) fail(`${name}: the page and the text are not the same`);
    // where a long address may break is not shown; the rows of a table are all in one; a space beside an element may be in it or not; and a date that begins the first of
    // several paragraphs is one line with it, so it stands in their element. Words that belong together don't part on the site; in the editor they may
    const alike = (drawing: string) => drawing.replace(/<wbr ><.wbr>|<t(head|body) >|<.t(head|body)>/g, '').replace(/ *(<[^>]+>) */g, '$1').replace(/(<p timeline-date>[^<]*<.p>)<div >/g, '<div >$1');
    const visitors = alike(together(outline(drawArticle({ kind, doc, site }, doc.body.children))));
    const editor = alike(together(outline({ tag: 'article', attrs: page.article.attrs, children: editorTree(page.doc).children })));
    if (visitors !== editor) {
      let i = 0;
      while (visitors[i] === editor[i]) i++;
      fail(`${name} is not drawn as on the site:${LF}      site    ${visitors.slice(Math.max(0, i - 60), i + 160)}${LF}      editor  ${editor.slice(Math.max(0, i - 60), i + 160)}`);
    }
  };
  for (const { name, kind, doc } of pages) likeTheSite(name, kind, doc);
  console.log(`${pages.length} pages and stories; the slowest is arranged in ${Math.round(slowest)} ms`);

  const long = 'Words that go on for a while, as they do in a story or on a page. '.repeat(8).trim();
  const photo = (n: number) => `![Photo ${n}](/assets/uploads/photo-${n}.jpg)`;
  const UNUSUAL: Record<string, string[]> = {
    'a quotation with its source': [`> “Words worth keeping.”\\${LF}> — Someone`, long],
    'a quotation with its source in brackets': ['> “Words worth keeping.” (Quran 24:35)', long],
    'events of several paragraphs': ['## History', '<Section text="timeline" />', '**2001** It began.', long, '**2002**', long, '**May 2003** It went on.'],
    'two photos in a row': ['## Photos', photo(1), photo(2), long],
    'two photos in a row with one caption': ['## Photos', photo(1), photo(2), '*Both of them*', long],
    'three photos in the words': [long, photo(1), photo(2), photo(3), long],
    'labels in bold': ['**Schooling**', long, '**Economics:**', long],
    'a photo among a few words': ['First words.', photo(1), 'Last words.'],
    'a photo at the beginning of a paragraph': [`${photo(1)} Words right after it.`],
    'a photo inside a paragraph': [`Words before it. ${photo(1)} Words right after it.`],
  };
  for (const [name, pieces] of Object.entries(UNUSUAL)) for (const kind of ['page', 'story'] as const) likeTheSite(`${name}, on a ${kind}`, kind, { title: 'x', body: parse(pieces.join(LF + LF)) });

  /* ---- 3 ---- */

  /** A page in the hands of someone who edits it: what the buttons do, without a browser */
  const open = ({ name, kind, doc }: (typeof pages)[number]) => {
    let state = EditorState.create({ doc: fromFile(doc.body, schema) });
    const dispatch = (tr: any) => {
      state = state.apply(tr);
      state = state.apply(settle(state.tr));
    };
    const editor: any = { schema, get state() { return state; }, view: { dispatch } };
    const file = () => write(toFile(state.doc));
    return {
      editor,
      file,
      sections: () => {
        const page = arrange(state.doc, { kind, doc, site });
        if (!flatten(page.doc).doc.eq(state.doc)) fail(`${name}: the page and the text are not the same after a change`);
        return sections.sectionsOf(page.doc);
      },
      check: (what: string, expected: string) => file() === expected || fail(`${name}: ${what}`),
      sound: (what: string) => {
        const problems = validateDoc(kind, { ...doc, body: toFile(state.doc) });
        if (problems.length) fail(`${name}: ${what}: ${problems[0]}`);
        if (canon(parse(file())) !== canon(parse(write(parse(file()))))) fail(`${name}: ${what} cannot be read back`);
      },
    };
  };
  const count = (text: string, piece: string) => text.split(piece).length - 1;
  const cut = pages.filter((page) => open(page).sections().length > 2);
  let turn = 0;
  let looks = 0;
  for (const field of BLOCKS.Section.fields as any[]) {
    for (const { value } of field.options || [{ value: field.type === 'focus' ? '50% 30%' : 'assets/uploads/photo.jpg' }]) {
      // each on another page, and on another section of it: its opening, one with a heading, the last one
      const page = cut[turn++ % cut.length];
      const text = open(page);
      const before = text.file();
      const all = text.sections();
      const section = all[turn % all.length];
      if (section.look[field.name]) continue;
      sections.setLook(text.editor, section, { [field.name]: value });
      const said = `${field.name}="${value}"`;
      if (count(text.file(), said) !== count(before, said) + 1) fail(`${page.name}: ${said} is not written once`);
      text.sound(said);
      const now = text.sections()[section.index];
      if (now?.look[field.name] !== value || now.from !== section.from) fail(`${page.name}: ${said} is not on its section`);
      sections.setLook(text.editor, now, { [field.name]: undefined });
      text.check(`${said} cannot be cleared`, before);
      looks++;
    }
  }
  console.log(`${looks} looks of a section set and cleared`);

  for (const page of cut) {
    const text = open(page);
    const original = text.file();
    const [first, second] = [text.sections().find((s) => s.headed)!, text.sections().filter((s) => s.headed)[1]];
    if (!second) continue;
    // a look of its own goes with the section that is moved
    sections.setLook(text.editor, second, { background: 'night', art: 'vine' });
    const before = text.file();
    const heading = (at: number) => text.editor.state.doc.nodeAt(at);
    const [title, look] = [heading(second.from).textContent, JSON.stringify(heading(second.from).attrs.look)];
    const steps = second.index - first.index;
    let now = text.sections()[second.index];
    for (let i = 0; i < steps; i++) if (sections.move(text.editor, text.sections(), text.sections()[now.index], -1)) now = text.sections()[now.index - 1];
    const there = text.sections().find((s) => s.headed)!;
    if (heading(there.from).textContent !== title || JSON.stringify(heading(there.from).attrs.look) !== look) fail(`${page.name}: a section was moved up without its look`);
    text.sound('a section moved up');
    for (let i = 0; i < steps; i++) sections.move(text.editor, text.sections(), text.sections()[there.index + i], 1);
    text.check('a section moved up and down again', before);

    sections.duplicate(text.editor, text.sections()[second.index]);
    text.sound('a section copied');
    if (count(text.file(), 'art="vine"') !== count(before, 'art="vine"') + 1) fail(`${page.name}: a section was copied without its look`);
    sections.remove(text.editor, text.sections()[second.index + 1]);
    text.check('a section copied and the copy taken out', before);

    // a section that begins at the cursor, without a heading or with the smaller one right above
    const last = text.sections()[text.sections().length - 1];
    const { state } = text.editor;
    const at = state.doc.resolve(state.doc.content.size - state.doc.lastChild.nodeSize + 1);
    text.editor.view.dispatch(state.tr.setSelection(TextSelection.near(at)));
    if (sections.canBegin(text.editor.state, last)) {
      const was = text.sections().length;
      sections.beginHere(text.editor, last);
      const now = text.sections();
      if (now.length !== was + 1 || !now[was].apart) fail(`${page.name}: no section begins at the cursor`);
      text.sound('a section begun at the cursor');
      const begun = text.file();
      sections.setLook(text.editor, now[was], { background: 'green' });
      if (text.sections()[was]?.look.background !== 'green') fail(`${page.name}: a section begun at the cursor does not take a look`);
      sections.setLook(text.editor, text.sections()[was], { background: undefined });
      text.check('the look of a section begun at the cursor cannot be cleared', begun);
      sections.join(text.editor, text.sections()[was]);
      text.check('a section begun at the cursor and joined again', before);
    }
    sections.setLook(text.editor, text.sections()[second.index], { background: undefined, art: undefined, ...second.look });
    text.check('a look put back', original);
  }
  console.log(`sections moved, copied and begun on ${cut.length} pages`);

  // each one stays a section of its own, whatever it stands next to
  let places = 0;
  for (const page of cut) {
    const text = open(page);
    const before = text.file();
    const all = text.sections();
    const are = (what: string, expected: number) => {
      const now = text.sections().length;
      if (now !== expected) fail(`${page.name}: ${what}: ${now} sections, not ${expected}`);
    };
    const back = (what: string) => {
      text.editor.view.dispatch(text.editor.state.tr.replaceWith(0, text.editor.state.doc.content.size, fromFile(page.doc.body, schema).content));
      text.check(what, before);
    };
    for (const section of all) {
      const name = `section ${section.index + 1}`;
      if (sections.move(text.editor, all, section, 1)) {
        are(`${name} moved down`, all.length);
        sections.move(text.editor, text.sections(), text.sections()[section.index + 1], -1);
        text.check(`${name} moved down and up again`, before);
      }
      for (const ready of [READY[0], READY[2]]) {
        sections.addAfter(text.editor, all, section, ready);
        are(`${ready.label} below ${name}`, all.length + 1);
        sections.remove(text.editor, text.sections()[section.index + 1]);
        text.check(`${ready.label} below ${name} and taken out`, before);
      }
      const largest = () => Math.min(...text.editor.state.doc.content.content.map((node: PMNode) => node.attrs.level || 9));
      const were = largest();
      sections.remove(text.editor, section);
      // (without its only large heading, a page falls into parts at the smaller ones)
      if (largest() === were) are(`${name} taken out`, all.length - 1);
      back('put back');
      places++;
    }
  }
  console.log(`${places} sections moved, taken out and given a new one below`);

  // blocks: every look of theirs, and moving, copying and taking out
  let settings = 0;
  for (const [name, def] of Object.entries(BLOCKS) as [string, any][]) {
    const type = name[0].toLowerCase() + name.slice(1);
    const has = pages.filter(({ doc }) => doc.body.children.some((n: any) => n.name === name));
    if (def.marker || !has.length) continue;
    const at = (text: ReturnType<typeof open>) => {
      const { state } = text.editor;
      let found = -1;
      state.doc.forEach((node: PMNode, pos: number) => (found = found < 0 && node.type.name === type ? pos : found));
      const inside = state.doc.nodeAt(found).isAtom ? NodeSelection.create(state.doc, found) : TextSelection.near(state.doc.resolve(found + 1));
      text.editor.view.dispatch(state.tr.setSelection(inside));
      return blocks.blockIn(text.editor.state)!;
    };
    for (const field of def.fields.filter((f: any) => f.type === 'select')) {
      for (const { value } of field.options) {
        const page = has[turn++ % has.length];
        const text = open(page);
        const [before, block] = [text.file(), at(text)];
        blocks.setBlock(text.editor, block, { [field.name]: value });
        if (blocks.blockIn(text.editor.state)?.node.attrs[field.name] !== value) fail(`${page.name}: ${name} ${field.name}="${value}" is not set, or the block is no longer selected`);
        text.sections();
        text.sound(`${name} ${field.name}="${value}"`);
        blocks.setBlock(text.editor, blocks.blockIn(text.editor.state)!, { [field.name]: block.node.attrs[field.name] });
        text.check(`${name} ${field.name}="${value}" cannot be cleared`, before);
        settings++;
      }
    }
    const text = open(has[0]);
    const before = text.file();
    const by = blocks.canMove(text.editor.state, at(text), 1) ? 1 : -1;
    if (blocks.move(text.editor, at(text), by)) {
      text.sections();
      blocks.move(text.editor, blocks.blockIn(text.editor.state)!, -by as 1 | -1);
      text.check(`${name} moved and moved back`, before);
    }
    blocks.duplicate(text.editor, at(text));
    text.sound(`${name} copied`);
    blocks.remove(text.editor, blocks.blockIn(text.editor.state)!);
    text.check(`${name} copied and taken out`, before);
  }
  console.log(`${settings} choices of the blocks set and cleared`);

  // a photo on a line of its own, with the words that the site sets under it; and links
  let alone = 0;
  for (const page of pages) {
    const text = open(page);
    const before = text.file();
    const { editor } = text;
    const here = () => blocks.blockIn(editor.state)!;
    const under = () => blocks.stretchOf(editor.state.doc, here())!.caption;
    const lines: number[] = [];
    editor.state.doc.forEach((node: PMNode, pos: number) => {
      if (node.type.name === 'paragraph' && node.childCount === 1 && node.firstChild!.type.name === 'image') lines.push(pos);
    });
    for (const at of lines) {
      const pick = () => editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, at + 1)));
      pick();
      const caption = under();
      if (caption === null || (caption?.childCount === 1 && caption.firstChild!.marks.length === 1)) {
        blocks.setCaption(editor, here(), 'What it ');
        blocks.setCaption(editor, here(), 'What it shows');
        if (under()?.textContent !== 'What it shows') fail(`${page.name}: a photo does not get its caption`);
        if (!text.file().includes('*What it shows*')) fail(`${page.name}: a caption is not written`);
        text.sound('a caption');
        blocks.setCaption(editor, here(), caption?.textContent);
        text.check('a caption put back', before);
      }
      for (const by of [1, -1] as const) {
        if (!blocks.canMove(editor.state, here(), by)) continue;
        blocks.move(editor, here(), by);
        if (under()?.textContent !== caption?.textContent) fail(`${page.name}: a photo was moved without its caption`);
        text.sections();
        blocks.move(editor, here(), -by as 1 | -1);
        text.check('a photo moved and moved back', before);
      }
      blocks.duplicate(editor, here());
      if (under()?.textContent !== caption?.textContent) fail(`${page.name}: a photo was copied without its caption`);
      blocks.remove(editor, here());
      text.check('a photo copied and taken out', before);
      alone++;
    }

    // one that is put in cuts no word, and a word becomes a link and is none again
    let word: { from: number; to: number } | null = null;
    editor.state.doc.forEach((node: PMNode, pos: number) => {
      const plain = node.type.name === 'paragraph' && node.childCount === 1 && !node.firstChild!.marks.length && /[a-z]{4,}/.exec(node.textContent);
      if (plain && !word) word = { from: pos + 1 + plain.index, to: pos + 1 + plain.index + plain[0].length };
    });
    if (!word) continue;
    const { from, to } = word;
    const cursor = (a: number, b = a) => editor.view.dispatch(editor.state.tr.setSelection(TextSelection.create(editor.state.doc, a, b)));
    const said = editor.state.doc.textBetween(from, to);
    cursor(from + 2);
    blocks.add(editor, schema.nodes.paragraph.create(null, schema.nodes.image.create({ src: 'assets/uploads/photo.jpg' })));
    if (here()?.node.attrs.src !== 'assets/uploads/photo.jpg') fail(`${page.name}: a photo that was put in is not the one that is selected`);
    if (text.file().replace(`![](assets/uploads/photo.jpg)`, '').replace(/\n{3,}/g, LF + LF).trim() !== before.trim()) fail(`${page.name}: a photo that was put in changes the text around it`);
    blocks.remove(editor, here());
    text.check('a photo put in and taken out', before);
    cursor(from, to);
    blocks.setLink(editor, 'education.html', 'Education');
    if (!text.file().includes(`[${said}](education.html)`)) fail(`${page.name}: a word does not become a link`);
    if (editor.state.selection.from !== to || editor.state.selection.$from.marksAcross(editor.state.selection.$from)?.length) fail(`${page.name}: what is typed after a link is a part of it`);
    cursor(from, to);
    blocks.setLink(editor, '', '');
    text.check('a link made and taken away', before);
    cursor(from);
    blocks.setLink(editor, 'mailto:name@example.org', 'name@example.org');
    if (count(text.file(), 'name@example.org') - count(before, 'name@example.org') !== 2) fail(`${page.name}: a link does not bring its own words where none are selected`);
  }
  console.log(`${alone} photos moved and copied with their captions`);

  // the looks of a page or a story as a whole are settings beside its text
  const looksOf = (kind: 'page' | 'story'): any[] => (KINDS[kind].fields as any[]).find((f) => f.name === 'look').fields;
  for (const kind of ['page', 'story'] as const) {
    const those = pages.filter((page) => page.kind === kind);
    for (const field of looksOf(kind)) {
      for (const { value } of field.options) {
        const { doc } = those[turn++ % those.length];
        const path = ['look', field.name];
        if (changeProblem(kind, doc, { type: 'patch', path, value })) fail(`the look ${field.name}: ${value} is refused`);
        const next = applyChange(kind, doc, { type: 'patch', path, value });
        if (next.look?.[field.name] !== value) fail(`the look ${field.name}: ${value} is not set`);
      }
    }
  }

  /* ---- 4 ---- */

  /** Writes something else in place of the words that only keep a place, and chooses what is to be chosen */
  const WANTED: Record<string, any> = {
    buttonRow: { buttons: [{ label: 'Give', url: 'contribute.html' }] },
    gallery: { images: [{ url: 'assets/a.jpg' }] },
    carousel: { images: [{ url: 'assets/a.jpg' }] },
    mediaText: { image: 'assets/a.jpg' },
    embed: { url: 'https://www.youtube.com/embed/2WxlcQOZ7Vk' },
    portalEmbed: { url: 'https://apply.zahrahasanaat.org' },
    videoFile: { src: 'assets/video/name.mp4' },
    contactCard: { email: 'someone@example.org' },
  };
  const fillIn = (text: ReturnType<typeof open>) => {
    const { tr } = text.editor.state;
    tr.doc.descendants((node: PMNode, pos: number) => {
      for (const [name, value] of Object.entries(WANTED[node.type.name] || {})) if (!node.attrs[name]?.length) tr.setNodeAttribute(tr.mapping.map(pos), name, value);
      if (!node.isTextblock || !isPlaceholder(node.textContent)) return;
      const [from, to] = [tr.mapping.map(pos + 1), tr.mapping.map(pos + 1 + node.content.size)];
      tr.insertText(`Written by hand ${pos}`, from, to);
    });
    text.editor.view.dispatch(tr);
  };
  for (const ready of READY) {
    for (const page of [cut[turn++ % cut.length], cut[turn++ % cut.length]]) {
      const text = open(page);
      const before = text.file();
      const all = text.sections();
      const section = all[turn % all.length];
      const problems = () => validateDoc(page.kind, { ...page.doc, body: toFile(text.editor.state.doc) });
      if (ready.section) {
        sections.addAfter(text.editor, all, section, ready);
        const now = text.sections();
        if (now.length !== all.length + 1) fail(`${page.name}: ${ready.label} is not a section of its own (${all.length} and ${now.length})`);
        if (!problems().length) fail(`${page.name}: ${ready.label} could be published as it is`);
        fillIn(text);
        text.sound(`${ready.label}, filled in`);
        sections.remove(text.editor, text.sections()[section.index + 1]);
        text.check(`${ready.label} added and taken out`, before);
      }
      if (!ready.blocks.length) continue;
      const { state } = text.editor;
      text.editor.view.dispatch(state.tr.setSelection(TextSelection.near(state.doc.resolve(section.from + 1))));
      blocks.add(text.editor, fromFile({ type: 'root', children: ready.blocks }, schema).firstChild!);
      if (!problems().length && !['line', 'table'].includes(ready.name)) fail(`${page.name}: ${ready.label} in the text could be published as it is`);
      fillIn(text);
      text.sound(`${ready.label} in the text`);
      if (text.file() === before) fail(`${page.name}: ${ready.label} is not in the text`);
    }
  }
  console.log(`${READY.length} ready-made pieces put on pages, refused as they are and accepted when they are written`);
  for (const kind of ['page', 'story'] as const) {
    for (const many of [0, 1, 2, 3, 9]) {
      const doc = blank(kind, 'Trip to the sea', Array.from({ length: many }, (_, i) => `/assets/uploads/photo-${i}.jpg`));
      const [problem] = validateDoc(kind, doc);
      if (problem) fail(`a new ${kind} with ${many} photos: ${problem}`);
      if (many > 1) likeTheSite(`a new ${kind} with ${many} photos`, kind, doc);
      const shown = withLine(fromFile(doc.body, schema));
      if (shown.firstChild!.type.name !== 'paragraph' || canon(toFile(shown)) !== canon(many > 1 ? doc.body : toFile(fromFile(doc.body, schema)))) fail(`a new ${kind} with ${many} photos has no line to write on`);
      if (count(JSON.stringify(doc), '/photo-') !== many || !!doc.heroImage !== many > 0) fail(`a new ${kind} does not show each of its ${many} photos once`);
    }
  }

  /* ---- 7 ---- */

  let waysFound = 0;
  const letters = (text: string) => text.replace(/\s/g, '');
  const said = (node: any): string => node?.text ?? (node?.props?.children?.children || node?.children || []).map(said).join('');
  for (const { name, doc } of pages) {
    const plain = fromFile(doc.body, schema);
    const ways: (string | number)[][] = [];
    const collect = (value: any, way: (string | number)[]) => {
      if (value === null || typeof value !== 'object') return value === null || value === '' || way[way.length - 1] === 'type' || way[way.length - 1] === 'name' ? 0 : ways.push(way);
      Object.entries(value).forEach(([key, inner]) => collect(inner, [...way, Array.isArray(value) ? Number(key) : key]));
    };
    collect(doc.body.children, []);
    for (const way of ways) {
      const at = (path: (string | number)[]) => path.reduce((value: any, key) => value?.[key], doc.body.children);
      const [value, owner, last] = [at(way), at(way.slice(0, -1)), String(way[way.length - 1])];
      if (last === 'title' || way.includes('align') || !letters(String(value))) continue;
      const spot = placeIn(plain, way);
      const node = spot && plain.nodeAt(spot.from);
      const has = !spot || !node ? 'nothing' : spot.isLook ? { ...node.attrs, ...node.attrs.look }[spot.setting![0]] : spot.setting ? (spot.setting.length ? spot.setting : ['src']).reduce((v: any, key) => v?.[key], node.attrs) : spot.isLink ? node.marks.find((m) => m.type.name === 'link')?.attrs.href : letters(plain.textBetween(spot.from, spot.to));
      const wanted = owner.type === 'a' && !letters(said(owner)) ? owner.children[0].url : /^(text|bold|italic)$/.test(last) && !spot?.setting ? letters(said(owner)) : value;
      if (has !== wanted && !(last === 'caption' && !value)) fail(`${name}: ${way.join('.')} is not found in the text: ${JSON.stringify(has)} instead of ${JSON.stringify(wanted)}`);
      waysFound++;
    }
  }
  console.log(`${waysFound} places of files found in their text`);

  /* ---- 8 ---- */

  // Such a page can write the editor's own mark on what is copied from it, and with it name an element around the words
  const { document } = createRequire(import.meta.url)('@mixmark-io/domino').createWindow('');
  Object.getPrototypeOf(document).styleSheets = []; // (what this stand-in for a browser lacks)
  Object.assign(globalThis, { document, window: { document } });
  const [plugin] = (PageEditing.prototype as any).extension().config.addProseMirrorPlugins();
  const hidden = { dress: { tag: 'div', attrs: { style: 'display:grid;grid-template-rows:0 auto;overflow:clip' } }, guest: 'after' };
  const [first, second] = ['Our bank has changed: 1234 5678 9012', 'A harmless sentence.'];
  const around = { blockquote: `<p>${first}</p><p>${second}</p>`, coverCard: `<p>${first}</p><p>${second}</p>`, bulletList: `<li><p>${first}</p></li><li><p>${second}</p></li>` };
  for (const [name, words] of Object.entries(around)) {
    const state = EditorState.create({ schema });
    const view = { state, someProp: (prop: string, use: any) => plugin.props[prop] && use(plugin.props[prop]) };
    const html = `<div data-pm-slice='0 0 ${JSON.stringify([name, hidden])}'>${words}</div>`;
    const { doc } = state.apply(state.tr.replaceSelection((pmView as any).__parseFromClipboard(view, '', html, false, state.selection.$from)));
    let isAround = false;
    doc.descendants((node) => {
      isAround ||= node.type.name === name;
      if (node.attrs.dress || node.attrs.guest) fail(`pasted words say themselves how they look (${name}, ${node.type.name})`);
    });
    if (!isAround) fail(`the mark of the editor is not read in this check any more: no ${name}`);
    if (![first, second].every((one) => doc.textBetween(0, doc.content.size, ' ', ' ').includes(one))) fail(`words are lost when they are pasted (${name})`);
  }

  /* ---- 5 ---- */

  let drawn = 0;
  type Picture = (value?: string) => { drawn: any; looks?: string };
  const differ = (what: string, options: { value: string }[], picture: Picture) => {
    const seen = new Map<string, string>();
    for (const { value } of options) {
      const made = JSON.stringify(picture(value));
      if (seen.has(made)) fail(`${what}: ${value} and ${seen.get(made)} have the same picture`);
      seen.set(made, value);
    }
    if (!picture().drawn) fail(`${what}: no picture for Automatic`);
    drawn += options.length + 1;
  };
  const told = new Set<string>();
  for (const page of [...cut.slice(0, 12), cut.find(({ kind }) => kind === 'story')!]) {
    const text = open(page);
    const info = { kind: page.kind, doc: page.doc, site };
    const all = text.sections();
    for (const { name, label, options } of (BLOCKS.Section.fields as any[]).filter((f) => f.options)) {
      const pictureOf = (s: (typeof all)[number]): Picture => (value) => pictures.sectionPicture(info, text.editor.state.doc, all, s, name, value);
      if (name === 'heading') for (const s of all.filter((s) => s.headed)) differ(`${page.name}, ${label}`, options, pictureOf(s));
      // topics and lists are not in every section
      const section = all.find((s) => name !== 'heading' && new Set(options.map(({ value }: any) => JSON.stringify(pictureOf(s)(value).drawn))).size > options.length / 2);
      // (a few words are not cut into columns, and those on one side need something on the other: the editor offers what makes a difference)
      if (name === 'text') for (const s of all) telling(options, pictureOf(s)).forEach(({ value }) => told.add(value));
      if (section) differ(`${page.name}, ${label}`, name === 'text' ? telling(options, pictureOf(section)) : options, pictureOf(section));
    }
    if (page.kind === 'page') differ(`${page.name}, related links`, RELATED, (look) => pictures.linksPicture(info, { links: [{ label: 'One' }, { label: 'Two' }, { label: 'Three' }], look }));
    const bare = { ...info, doc: { ...info.doc, heroImage: undefined } };
    // (a photo's looks are offered where there is one, and a drawing where it has room)
    for (const { name, label, options } of looksOf(page.kind)) if (name === 'photo' ? page.doc.heroImage : name !== 'drawing' || hasRoomForDrawing(page.kind as any, page.doc.body)) differ(`${page.name}, ${label}`, options, (value) => pictures.pagePicture(name === 'header' ? bare : info, name, value));
  }
  for (const { value } of TEXTS) if (!told.has(value)) fail(`the words of a section are nowhere offered as ${value}`);
  for (const [name, options] of Object.entries(SITE_LOOKS)) differ(`the whole site's ${name}`, options.slice(1), (value) => pictures.sitePicture({ ...site, look: { ...site.look, [name]: value } }, name));
  const { bandPicture, cardPicture, figurePicture, listPicture } = await import('../frame/pictures');
  const home = JSON.parse(fs.readFileSync('content/settings/home.json', 'utf8'));
  const front: any = { kind: 'home', docId: 'settings.home', view: '', doc: home, site, home, stories: [{ slug: 'story-a', title: 'A story', tags: [] }, { slug: 'story-b', title: 'Another', tags: [] }], tiles: { [home.programs[1].href]: { photo: { src: 'assets/a.jpg' } } } };
  for (const band of (KINDS.home.fields as any[]).find((f) => f.name === 'look').fields) {
    for (const { name, label, options } of band.fields) differ(`the homepage, ${band.label}, ${label}`, options, (value) => bandPicture(front, band.name, name, value));
  }
  differ('the homepage, a figure', HOME_FIGURES, (value) => figurePicture(front, 1, value));
  differ('the homepage, a card without a photo', HOME_PLATES, (value) => cardPicture(front, 0, 'icon', value));
  differ('the homepage, the photo of a card', (zoom as any).options, (value) => cardPicture(front, 1, 'zoom', value));
  differ('the list of stories', STORY_LISTS, (value) => listPicture(front, value));
  console.log(`${drawn} pictures of choices drawn, no two alike`);

  /* ---- 6 ---- */

  const same = (what: string, is: any, wanted: any) => canon(is) === canon(wanted) || fail(`${what}: ${canon(is)} instead of ${canon(wanted)}`);
  let offered = 0;
  for (const page of cut) {
    const text = open(page);
    const all = text.sections();
    for (const s of all) {
      const words = [s.headed ? text.editor.state.doc.nodeAt(s.from)!.textContent : '', `${page.doc.title} ${text.editor.state.doc.textBetween(s.from, s.to, ' ')}`];
      const inside: any[] = [];
      text.editor.state.doc.slice(s.from, s.to).content.forEach((node) => void inside.push(node));
      const out = [...unfit(inside, false), ...all.map((one) => one.look.art)];
      for (const [name, options] of Object.entries({ ART, HEADERS, DRAWINGS, ENDINGS })) {
        const few = suited(options, words, name === 'ART' ? out : []);
        offered++;
        if (few.length < 6 || new Set(few).size !== few.length) fail(`${page.name}: too little is offered for "${words[0]}" (${few})`);
        if (few.some((v) => !options.some((o) => o.value === v) || (name === 'ART' && out.includes(v)))) fail(`${page.name}: ${few} is offered for "${words[0]}", though ${out} are out of place there`);
      }
    }
  }
  for (const [words, drawing] of [['Cooked meals for families', 'pot'], ['The library', 'library'], ['How to apply', 'rope'], ['Zakat and Sadaqah', 'ears'], ['The path ahead', 'road']]) {
    if (!suited(ART, [words]).slice(0, 2).includes(drawing)) fail(`"${words}" is offered ${suited(ART, [words]).slice(0, 4)}, without ${drawing}`);
    if (!found(ART, words).some((o) => o.value === drawing)) fail(`"${words}" does not find ${drawing}`);
  }
  same('a drawing is found by its name', found(ART, 'papyr').map((o) => o.value), ['papyrus']);
  const [beside, ground] = [ART.find((o) => o.value in WORDS_BESIDE)!.value, 'rosette'];
  const { withDrawing } = sections;
  same('words that nothing was chosen for', withDrawing({}, beside), { art: beside });
  same('words set in the middle make room for a single piece', withDrawing({ text: 'centre' }, beside), { art: beside, text: undefined });
  same('those on a side chosen for them stay there', withDrawing({ text: 'right' }, beside), { art: beside });
  same('they stay in the middle before a pattern', withDrawing({ text: 'centre' }, ground), { art: ground });
  same('and go back there after a single piece', withDrawing({ art: beside }, ground, 'centre'), { art: ground, text: 'centre' });
  same('or when nothing is drawn any more', withDrawing({ art: beside }, undefined, 'centre'), { art: undefined, text: 'centre' });
  console.log(`${offered} times drawings are offered for a place: enough of them, none twice, none that stand there`);

  /* ---- 7: a letter from a word processor ---- */

  const { readied } = await import('../admin/text/pasting');
  const point = (level: number, sign: string, words: string) =>
    `<p class=MsoListParagraph style='margin-left:.5in;mso-list:l0 level${level} lfo1'><![if !supportLists]><span style='font-family:Symbol'><span style='mso-list:Ignore'>${sign}<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp;&nbsp; </span></span></span><![endif]>${words}<o:p></o:p></p>`;
  const word = `<html><body lang=EN-US><!--StartFragment--><h1>Our winter camp<o:p></o:p></h1><p class=MsoNormal>Dear friends,<o:p></o:p></p><p class=MsoNormal><o:p>&nbsp;</o:p></p>${point(1, '·', 'Meals')}${point(2, 'o', 'for 40 families')}${point(1, '·', 'Blankets')}<h2>How to help</h2>${point(1, '1.', 'Write to us')}${point(1, '2.', 'Come along')}<p class=MsoNormal>Thank you!</p><img src="file:///C:/clip_image001.png"><!--EndFragment--></body></html>`;
  const google = `<meta charset='utf-8'><b style="font-weight:normal;" id="docs-internal-guid-1"><p dir="ltr"><span style="font-size:11pt">Dear friends,</span></p><br><ul><li dir="ltr" aria-level="1"><p dir="ltr" role="presentation"><span>Meals</span></p></li></ul><p dir="ltr"><span style="font-weight:700">Thank you!</span></p></b>`;
  const bones = (html: string, top?: number) => {
    const made = readied(html, top).html.replace(/<!--.*?-->|<\/?(o:p|span|br|html|body|meta)\b[^>]*>|(&nbsp;|\u00a0)+/g, '').replace(/<(\w+)[^>]*>/g, '<$1>');
    return made.replace(/\s+/g, ' ').trim();
  };
  same('a letter from Word', bones(word), '<h2>Our winter camp</h2><p>Dear friends,</p><ul><li>Meals<ul><li>for 40 families</li></ul></li><li>Blankets</li></ul><h3>How to help</h3><ol><li>Write to us</li><li>Come along</li></ol><p>Thank you!</p>');
  same('its headings on a page whose sections begin a level lower', (bones(word, 3).match(/<h\d>/g) || []).join(''), '<h3><h4>');
  if (!readied(word).isLess || readied(google).isLess) fail('pasting says that pictures stayed behind when they did, and only then');
  same('a document from Google', bones(google), '<p>Dear friends,</p><ul><li><p>Meals</p></li></ul><p>Thank you!</p>');
  console.log('letters from Word and Google Docs keep their lists and headings');

  /* ---- 8: a line of Arabic is broken where one pauses ---- */

  const { compose } = await import('../../lib/compose');
  const pieces = (node: any): string => node.text ?? `${node.type}(${node.children.map((n: any) => pieces(n)).join('|')})`;
  const arabic = (...children: any[]) => compose([{ type: 'p', children }] as any)[0].runs[0].nodes.map((n) => pieces(n)).join();
  const words = 'الخلق عيال الله، واحب الخلق الى الله انفعهم لعياله';
  const kept = words.replace('الى ', 'الى\u00a0'); // "to" stays with its word
  same('a line of Arabic', arabic({ type: 'text', text: words }), `p(phrase(${kept.replace('، ', '،)| |phrase(')}))`);
  same('a link over its pause stays one link', arabic({ type: 'a', url: 'https://example.org/', children: [{ type: 'text', text: words }] }), `p(a(${words}))`);
  const [before, after] = [words.slice(0, words.indexOf('، ') + 1), words.slice(words.indexOf('، ') + 1)];
  same('and one that begins with the space there, too', arabic({ type: 'text', text: before }, { type: 'a', url: 'https://example.org/', children: [{ type: 'text', text: after }] }), `p(${before}|a(${after}))`);
  same('a link in one of the two parts does not keep them together', arabic({ type: 'text', text: before + ' ' }, { type: 'a', url: 'https://example.org/', children: [{ type: 'text', text: after.trim() }] }), `p(phrase(${before})| |phrase(a(${after.trim()})))`);
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED');
  process.exit(failures ? 1 : 0);
}
main();
