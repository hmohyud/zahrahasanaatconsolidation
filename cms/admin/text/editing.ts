/**
 * Editing on the page. Inside a line, the browser and ProseMirror do the typing. Everything that changes more
 * than one line (Enter, Backspace at the start of a line, lists, headings, pasting, moving a section) happens in
 * the plain document, where one block stands after the other as in the file, and comes back arranged. So it does
 * what people know from any text editor, whatever the site puts around the blocks.
 *
 * What is typed can change how the site sets a page out. The page follows in the next pause.
 */
import { CommandManager, Editor, Extension, getExtensionField, sortExtensions } from '@tiptap/core';
import { keydownHandler } from '@tiptap/pm/keymap';
import { Fragment, Slice, type Node as PMNode } from '@tiptap/pm/model';
import { EditorState, NodeSelection, Plugin, PluginKey, Selection, TextSelection, type Transaction } from '@tiptap/pm/state';
import { dropPoint, ReplaceStep, Transform } from '@tiptap/pm/transform';
import { Decoration, DecorationSet, type EditorView } from '@tiptap/pm/view';
import { isInk } from '../../../lib/photo.mjs';
import { arrange, flatten, fromFile, isPiece, moved, plainly, settle, toPage, toPlain, undress, type Dress, type Page } from './arrange';
import { reveal } from './beside';
import { photoSizes, type PageInfo } from './drawing';
import { add } from './blocks';
import { blockOf, isUnfinished, placeOf, pointOut } from './nodes';
import { readied } from './pasting';
import { levelOf, sectionAt, sectionsOf, type Section } from './sections';

/** Enter at the end of a quotation goes on below it, and after a heading in the line that waits there to be written */
function goOn({ state, view }: Editor): boolean {
  const { $from, empty } = state.selection;
  if (!empty || $from.depth < 1 || $from.parentOffset < $from.parent.content.size) return false;
  const [around, i] = [$from.node(-1), $from.index(-1)];
  const next = around.maybeChild(i + 1);
  const { tr } = state;
  if (around.type.name === 'blockquote' && !next) {
    const at = $from.after(-1);
    tr.insert(at, state.schema.nodes.paragraph.create());
    view.dispatch(tr.setSelection(TextSelection.create(tr.doc, at + 1)));
    return true;
  }
  if ($from.parent.type.name !== 'heading' || !next?.isTextblock || !isUnfinished(next)) return false;
  view.dispatch(tr.setSelection(TextSelection.create(tr.doc, $from.after() + 1, $from.after() + 1 + next.content.size)));
  return true;
}

const PAUSE = 700; // milliseconds without a key before the page is set out again
/** On a transaction: it is an action of its own, which one press of undo takes back */
export const STEP = 'step';

/** `fresh`: nothing was typed since the page was set out */
type Arrangement = { article: Dress; fresh: boolean };
const arrangement = new PluginKey<Arrangement>('arrangement');
const LF = String.fromCharCode(10);

/** Whether a picture is only black lines (scripts/photos.mjs asks the same). One from another address doesn't let itself be read */
function inkOf(img: HTMLImageElement): boolean {
  const scale = 300 / Math.max(img.naturalWidth, img.naturalHeight);
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [img.naturalWidth, img.naturalHeight].map((side) => Math.max(1, Math.round(side * scale)));
  const brush = canvas.getContext('2d');
  if (!brush) return false;
  try {
    brush.drawImage(img, 0, 0, canvas.width, canvas.height);
    return isInk(brush.getImageData(0, 0, canvas.width, canvas.height).data);
  } catch {
    return false;
  }
}

/** Makes a document into another one and leaves alone whatever is the same in both */
export function replaceDoc(tr: Transaction, next: PMNode): Transaction {
  const now = tr.doc.content;
  const start = now.findDiffStart(next.content);
  if (start === null) return tr;
  const end = now.findDiffEnd(next.content)!;
  const overlap = Math.max(0, start - Math.min(end.a, end.b));
  try {
    return tr.step(new ReplaceStep(start, end.a + overlap, next.slice(start, end.b + overlap)));
  } catch {
    return tr.step(new ReplaceStep(0, now.size, new Slice(next.content, 0, 0)));
  }
}

/** Did a change stay inside one line? */
function withinLine(before: PMNode, after: PMNode): boolean {
  const start = before.content.findDiffStart(after.content);
  if (start === null) return true;
  const end = before.content.findDiffEnd(after.content)!;
  return [
    [before, end.a],
    [after, end.b],
  ].every(([doc, to]: any) => {
    const [$start, $end] = [doc.resolve(Math.min(start, to)), doc.resolve(Math.max(start, to))];
    return $start.parent.isTextblock && $start.sameParent($end);
  });
}
const isBlock = (selection: Selection) => selection instanceof NodeSelection && selection.node.isBlock;
const isStill = (el: Element) => placeOf(el, () => true) === placeOf(el, (node) => node.type.name === 'still');
const acrossLines = ({ $from, $to, empty }: Selection) => !empty && !($from.parent.isTextblock && $from.sameParent($to));

/** The word with the cursor in it */
function wordAt({ parent, parentOffset, pos }: Selection['$from']): { from: number; to: number } | null {
  if (!parent.isTextblock) return null;
  const text = parent.textBetween(0, parent.content.size, '', ' ');
  const [before] = /[\p{L}\p{N}'’-]*$/u.exec(text.slice(0, parentOffset))!;
  const [after] = /^[\p{L}\p{N}'’-]*/u.exec(text.slice(parentOffset))!;
  return before || after ? { from: pos - before.length, to: pos + after.length } : null;
}

/** A page with nothing but photos on it gets a line to write on, over them. (The file has no empty lines) */
export function withLine(doc: PMNode): PMNode {
  let isWritten = false;
  doc.descendants((node) => !(isWritten ||= node.isTextblock));
  if (isWritten) return doc;
  // (what stands before everything is the look of the page's opening)
  const at = doc.firstChild!.type.name === 'section' ? doc.firstChild!.nodeSize : 0;
  return doc.replace(at, at, new Slice(Fragment.from(doc.type.schema.nodes.paragraph.create()), 0, 0));
}

export class PageEditing {
  readonly editor: Editor;
  /** A photo or a block without words was clicked, or the drawing beside the opening words. `tapped`: the words or the photo under the pointer */
  onThing: (thing: 'block' | 'drawing', tapped?: Element | null) => void = () => undefined;
  /** Someone at the keyboard leaves the text for its tools */
  onTools: (key: string) => void = () => undefined;
  /** A link is asked for with Ctrl+K */
  onLink: () => void = () => undefined;
  /** Something is to be said in a few words */
  onNote: (words: string) => void = () => undefined;
  private isMarked = false;
  private timer = 0;

  constructor(el: HTMLElement, extensions: any[], private info: PageInfo) {
    this.editor = new Editor({ element: { mount: el }, extensions: [...extensions, this.extension()], editorProps: { attributes: { spellcheck: 'true' } } });
    this.replace(info);
    // what the site's build notes about a photo is known here once it has loaded
    el.addEventListener('load', this.onLoad, true);
  }

  private onLoad = ({ target }: Event) => {
    const img = target as HTMLImageElement;
    const [src, w, h] = [img.getAttribute('src'), img.naturalWidth, img.naturalHeight];
    const known = photoSizes.get(src || '');
    if (!w || !src || known?.ink !== undefined) return;
    const ink = inkOf(img);
    photoSizes.set(src, { w, h, ink });
    if (ink || !known) this.later();
  };

  /** The text as its file has it */
  get text(): PMNode {
    return flatten(this.editor.state.doc).doc;
  }

  destroy() {
    window.clearTimeout(this.timer);
    this.editor.destroy();
  }

  /* -------------------------------------------------------- showing */

  /** Shows a state of the plain document on the page */
  private show(now: EditorState, more?: (tr: Transaction) => void) {
    const state = now.apply(settle(now.tr));
    this.lay(arrange(state.doc, this.info), state, more);
  }
  private lay(page: Page, state: EditorState, more?: (tr: Transaction) => void) {
    const flat = flatten(page.doc);
    const tr = replaceDoc(this.editor.state.tr, page.doc);
    tr.setSelection(moved(state.selection, tr.doc, (pos) => toPage(flat, pos)));
    tr.setStoredMarks(state.storedMarks && [...tr.selection.$from.marks().filter(isPiece), ...state.storedMarks]);
    tr.setMeta(arrangement, page.article).setMeta('preventClearDocument', true);
    more?.(tr);
    this.editor.view.dispatch(tr);
  }

  /** Sets the page out again, for words that were typed or a setting of the page that has changed. The caret keeps its place on the screen */
  arrange(info = this.info) {
    window.clearTimeout(this.timer);
    this.info = info;
    const { view } = this.editor;
    if (view.composing) return this.later();
    const caret = () => (view.hasFocus() ? view.coordsAtPos(view.state.selection.head).top : 0);
    const before = caret();
    this.show(this.plain());
    if (caret() !== before) window.scrollBy(0, caret() - before);
  }

  private later() {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.editor.isDestroyed || this.arrange(), PAUSE);
  }

  /** Shows another version of the text, from an undo or from the outside */
  replace(info: PageInfo) {
    const now = this.plain();
    this.info = info;
    this.show(now.apply(replaceDoc(now.tr, withLine(fromFile(info.doc.body, this.editor.schema)))));
  }

  /* -------------------------------------------------------- changing the plain document */

  /** The plain document, with the selection where it is on the page */
  plain(): EditorState {
    const { doc, selection, storedMarks } = this.editor.state;
    const flat = flatten(doc);
    return EditorState.create({ doc: flat.doc, storedMarks: storedMarks?.filter((mark) => !isPiece(mark)), selection: moved(selection, flat.doc, (pos) => toPlain(flat, pos)) });
  }

  /**
   * Runs commands on the plain document and shows the result. They are given an editor that stands on it:
   * `run((editor) => editor.commands.toggleBulletList())`. Returns what they return.
   */
  run(action: (editor: Editor) => boolean, more = (tr: Transaction): any => tr.scrollIntoView()): boolean {
    const real = this.editor;
    const start = this.plain();
    let state = start;
    const view = {
      dom: real.view.dom,
      composing: false,
      editable: true,
      get state() {
        return state;
      },
      dispatch: (tr: Transaction) => void (state = state.apply(tr)),
      hasFocus: () => true,
      focus: () => undefined,
    };
    const stand: any = Object.create(real, {
      state: { get: () => state },
      view: { get: () => view },
      commands: { get: () => new CommandManager({ editor: stand }).commands },
      chain: { value: () => new CommandManager({ editor: stand }).chain() },
      can: { value: () => new CommandManager({ editor: stand }).can() },
    });
    const done = action(stand);
    if (state === start) return done;
    if (state.doc.eq(start.doc)) this.lay({ doc: real.state.doc, article: arrangement.getState(real.state)!.article }, state, more);
    else this.show(state, more);
    return done;
  }

  /**
   * What a button does. It is a step of its own for undo, unless `step` names what is being filled in; and the
   * cursor is in the text again. With `stay` neither the keyboard nor the page moves: what is changed stays in
   * its place on the screen.
   */
  act(action: (editor: Editor) => boolean, { step = '', stay = false } = {}): boolean {
    const top = () => (stay ? this.elementHere().getBoundingClientRect().top : 0);
    const before = top();
    const done = this.run(action, (tr) => (stay ? tr : tr.scrollIntoView()).setMeta(STEP, step || true));
    if (stay) window.scrollBy(0, top() - before);
    else this.editor.view.focus();
    return done;
  }

  /** Brings what was just added into sight, once the drawer is gone and a photo is there: a whole section, or the thing with the cursor in it or on it */
  seeAdded(isSection = false) {
    requestAnimationFrame(() => {
      const { view, state } = this.editor;
      const { selection } = state;
      const thing = (isSection ? this.elementHere() : view.nodeDOM(selection instanceof NodeSelection ? selection.from : selection.$from.before())) as Element;
      const photo = thing?.querySelector('img');
      const see = () => reveal(thing.getBoundingClientRect(), document.querySelector('.cms-drawer'));
      if (photo && !photo.complete) photo.addEventListener('load', see, { once: true });
      else if (thing) see();
    });
  }

  /** The words that a link is for are seen to be marked while the cursor is in the box for it: those selected, or else the link or the word around the cursor */
  mark(on: boolean) {
    const { state, commands, view } = this.editor;
    this.isMarked = on;
    const word = on && state.selection.empty && wordAt(state.selection.$from);
    if (word) commands.setTextSelection(word);
    if (on) commands.extendMarkRange('link');
    view.dispatch(view.state.tr);
  }

  /** The part of the page that a place in the plain document is in */
  partOf(at: number): Element {
    const { view, state } = this.editor;
    return view.nodeDOM(sectionAt(sectionsOf(state.doc), at).page) as Element;
  }
  /** The section with the cursor in it, and its element */
  sectionHere = (): Section => sectionAt(sectionsOf(this.editor.state.doc), this.plain().selection.from);
  elementHere = (): Element => this.editor.view.nodeDOM(this.sectionHere().page) as Element;
  /** The element of the block at a place in the plain document */
  elementOf(at: number): Element | null {
    const { view, state } = this.editor;
    return view.nodeDOM(toPage(flatten(state.doc), at)) as Element | null;
  }

  /** Puts the cursor into the first words of what is at a place in the plain document */
  goTo(at: number) {
    this.run(({ state, view }) => (view.dispatch(state.tr.setSelection(Selection.near(state.doc.resolve(at)))), true), (tr) => tr);
  }
  /** Selects a thing or some words of the plain document, or puts the cursor there, and brings them into sight */
  select(from: number, to = from) {
    const { view } = this.editor;
    this.run(({ state: { doc, tr }, view }) => {
      const node = doc.nodeAt(from);
      const isThing = !!node && !node.isText && !node.isTextblock && node.nodeSize === to - from && NodeSelection.isSelectable(node);
      view.dispatch(tr.setSelection(isThing ? NodeSelection.create(doc, from) : TextSelection.between(doc.resolve(from), doc.resolve(to))));
      return true;
    }, (tr) => tr);
    view.focus();
    const { $from, empty } = view.state.selection;
    const { top } = view.coordsAtPos($from.pos);
    if (top < 120 || top > window.innerHeight - 120) window.scrollBy({ top: top - window.innerHeight / 2, behavior: 'instant' });
    if (empty) pointOut(view.nodeDOM($from.before()) as Element);
  }
  /** Selects a block of the page, unless the cursor is in its words */
  pick(at: number) {
    const { state, view } = this.editor;
    const { from, to } = state.selection;
    if (from > at && to < at + state.doc.nodeAt(at)!.nodeSize) return;
    view.dispatch(state.tr.setSelection(NodeSelection.create(state.doc, at)));
  }

  /** The keys of every extension, on the plain document. (The same way TipTap collects them, for its own document) */
  private keys(editor: Editor, view: EditorView, event: KeyboardEvent): boolean {
    return sortExtensions([...editor.extensionManager.extensions].reverse()).some((extension) => {
      const { name, options } = extension;
      const keys = getExtensionField<any>(extension, 'addKeyboardShortcuts', { name, options, storage: (editor.extensionStorage as any)[name], editor, type: editor.schema.nodes[name] || editor.schema.marks[name] })?.();
      return keys && keydownHandler(Object.fromEntries(Object.entries<any>(keys).map(([key, press]) => [key, () => press({ editor })])))(view, event);
    });
  }

  private onKey(event: KeyboardEvent): boolean {
    const { selection } = this.editor.state;
    if (event.key.length === 1 && !(event.ctrlKey || event.metaKey || event.altKey)) return isBlock(selection); // a letter never takes the place of a block
    if (event.key === 'Escape') return this.onTools(event.key), true;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') return this.onLink(), true;
    // the first line begins before its large letter, and not behind it, where Chrome goes
    if (event.key === 'Home' && !(event.ctrlKey || event.metaKey || event.altKey))
      setTimeout(() => {
        const { view, state } = this.editor;
        const { focusNode, focusOffset } = document.getSelection()!;
        const $now = focusNode && view.dom.contains(focusNode) ? state.doc.resolve(view.posAtDOM(focusNode, focusOffset)) : null;
        if (!$now?.parent.isTextblock || !$now.parentOffset || $now.parentOffset > 2) return;
        const { node, offset } = view.domAtPos($now.start());
        document.getSelection()![event.shiftKey ? 'extend' : 'collapse'](node, offset);
      });
    // an input method is about to replace what is selected
    if (event.keyCode === 229) return acrossLines(selection) && this.run((e) => e.commands.deleteSelection()) && false;
    const back = event.key === 'Backspace';
    if (event.key === 'Enter' && isBlock(selection)) return this.run((editor) => add(editor, editor.schema.nodes.paragraph.create()));
    if (event.key === 'Enter' && !event.shiftKey && this.run((editor) => goOn(editor))) return true;
    if (event.key === 'Tab') return this.run((editor) => this.keys(editor, editor.view, event)) || (!event.shiftKey && (this.onTools(event.key), true));
    if (!back && event.key !== 'Delete') return this.run((editor) => this.keys(editor, editor.view, event));
    const { $from, empty } = selection;
    const atEdge = empty && $from.parent.isTextblock && (back ? $from.parentOffset === 0 : $from.parentOffset === $from.parent.content.size);
    // at the edge of a line the browser would join two elements of the page: that is never its business
    return this.run((editor) => (atEdge && this.joinBands(editor, back)) || this.keys(editor, editor.view, event)) || atEdge;
  }

  /** Between the last words of a band and the first of the next one stands a Section block, unseen: the key that joins them takes it away */
  private joinBands({ state, view }: Editor, back: boolean): boolean {
    const { $from } = state.selection;
    if ($from.depth !== 1) return false;
    const i = $from.index(0) + (back ? -1 : 1);
    if (state.doc.maybeChild(i)?.type.name !== 'section') return false;
    // what stands before the first words is the look of the page's opening
    if (i > 0) view.dispatch(state.tr.delete($from.before(1) + (back ? -1 : $from.parent.nodeSize), $from.before(1) + (back ? 0 : $from.parent.nodeSize + 1)));
    return true;
  }

  private isPressed = false;
  private onPress(): boolean {
    this.isPressed = true;
    window.addEventListener('mouseup', () => setTimeout(() => (this.isPressed = false)), { once: true });
    return false;
  }

  /** A click on a photo or on a block without words selects it, and opens its settings */
  private onClick(event: MouseEvent): boolean {
    const el = event.target as Element;
    if (el.closest('.opening-art')) return this.onThing('drawing'), true;
    const { doc } = this.editor.state;
    const at = placeOf(el, (node) => !!blockOf(node) || node.type.name === 'image');
    const node = at === undefined ? null : doc.nodeAt(at);
    // in a photo row or a card, a click in the words is for the cursor
    if (!node || (node.childCount && !isStill(el))) return false;
    this.pick(at!);
    this.onThing('block', el.closest('img, a, figcaption, p, li, h2, h3, h4'));
    return true;
  }

  private onDrop(event: DragEvent, slice: Slice, moving: boolean): boolean {
    const { view } = this.editor;
    const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
    if (!at) return true;
    const flat = flatten(view.state.doc);
    const picture = (view.dragging as any)?.node; // one that was dragged without being selected first
    this.run(({ state, view }) => {
      const place = dropPoint(state.doc, toPlain(flat, at.pos), slice) ?? toPlain(flat, at.pos);
      const { tr } = state;
      if (moving && picture) tr.delete(toPlain(flat, picture.from), toPlain(flat, picture.from) + 1);
      else if (moving) tr.deleteSelection();
      const from = tr.mapping.map(place);
      tr.replaceRange(from, from, slice);
      view.dispatch(tr.setSelection(Selection.near(tr.doc.resolve(tr.mapping.map(place)), -1)));
      return true;
    });
    view.focus();
    return true;
  }

  private extension() {
    const text = this;
    return Extension.create({
      name: 'pageEditing',
      priority: 10000,
      // Cut takes what is selected out of the page by itself: across lines, the plain document does it
      dispatchTransaction({ transaction, next }: any) {
        if (transaction.getMeta('uiEvent') === 'cut' && acrossLines(text.editor.state.selection)) text.run((editor) => editor.commands.deleteSelection());
        else next(transaction);
      },
      addProseMirrorPlugins: () => [
        new Plugin<Arrangement>({
          key: arrangement,
          state: {
            init: () => ({ article: { tag: 'article', attrs: { class: 'page-content' } }, fresh: true }),
            apply(tr, now) {
              const article = tr.getMeta(arrangement);
              return article ? { article, fresh: true } : tr.docChanged ? { ...now, fresh: false } : now;
            },
          },
          props: {
            attributes: (state) => ({ class: `${arrangement.getState(state)!.article.attrs.class} cms-text` }),
            decorations: ({ doc, selection: { from, to } }) => (text.isMarked && from < to ? DecorationSet.create(doc, [Decoration.inline(from, to, { class: 'cms-marked' })]) : null),
            handleKeyDown: (_, event) => text.onKey(event),
            // (its own handler of clicks takes no notice of fingers)
            handleDOMEvents: { click: (_view, event) => text.onClick(event as MouseEvent), mousedown: () => text.onPress() },
            // what is pressed is in sight, and the page stays under the finger, wherever the cursor goes
            handleScrollToSelection: () => text.isPressed,
            handleTextInput: (view, _from, _to, typed) => acrossLines(view.state.selection) && text.run(({ state, view }) => (view.dispatch(state.tr.insertText(typed)), true)),
            handlePaste: (_view, _event, slice) =>
              text.run(
                ({ state, view }) => {
                  const only = slice.openStart === 0 && slice.openEnd === 0 && slice.content.childCount === 1 ? slice.content.firstChild! : null;
                  view.dispatch(only ? state.tr.replaceSelectionWith(only) : state.tr.replaceSelection(slice));
                  return true;
                },
                (tr) => tr.scrollIntoView().setMeta('paste', true).setMeta(STEP, true),
              ),
            handleDrop: (_, event, slice, moving) => text.onDrop(event as DragEvent, slice, moving),
            // what is copied is the text itself, without what the site puts around it
            transformCopied: (slice, view) => (slice.eq(view.state.selection.content()) ? text.plain().selection.content() : new Slice(undress(slice.content), slice.openStart, slice.openEnd)),
            transformPastedHTML(html, { state: { doc } }) {
              const { html: ready, isLess } = readied(html, levelOf(flatten(doc).doc, sectionsOf(doc)));
              if (isLess) text.onNote('Pictures left out. Add your own copies.');
              return ready;
            },
            transformPasted: (slice) => new Slice(plainly(slice.content), slice.openStart, slice.openEnd),
            clipboardTextSerializer: (slice) => slice.content.textBetween(0, slice.content.size, LF + LF, (leaf) => (leaf.type.name === 'hardBreak' ? LF : '')),
          },
          appendTransaction(changes, before, after) {
            if (!changes.some((tr) => tr.docChanged)) {
              // whoever comes into a line that is still to be written writes in place of what it says
              const { $from, empty } = after.selection;
              if (!empty || !$from.parent.isTextblock || $from.sameParent(before.selection.$from) || !isUnfinished($from.parent)) return null;
              return after.tr.setSelection(TextSelection.create(after.doc, $from.start(), $from.end()));
            }
            if (changes.some((tr) => tr.getMeta(arrangement)) || withinLine(before.doc, after.doc)) return null;
            // something typed made another kind of block ("## " a heading, "- " a list)
            const now = flatten(after.doc);
            const { doc, mapping } = settle(new Transform(now.doc));
            const page = arrange(doc, text.info);
            const next = flatten(page.doc);
            const tr = replaceDoc(after.tr, page.doc).setMeta(arrangement, page.article);
            return tr.setSelection(moved(after.selection, tr.doc, (pos) => toPage(next, mapping.map(toPlain(now, pos))))).setStoredMarks(after.storedMarks);
          },
          view: () => ({
            update: ({ state }, before) => {
              if (state.doc !== before.doc && !arrangement.getState(state)!.fresh) text.later();
            },
          }),
        }),
      ],
    });
  }
}
