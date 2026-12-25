/** The bar for text: how words are set, and what can stand between them. It lies over the site's own bar while someone is writing */
import { NodeSelection } from '@tiptap/pm/state';
import React, { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { urlProblem } from '../../shared/urls.mjs';
import { Forms, LinkInput } from '../FieldForm';
import { BulletsIcon, GearIcon, LinkIcon, NumbersIcon, PictureIcon, PlusIcon, QuoteIcon, TrashIcon } from '../icons';
import { tip } from '../Tip';
import { add, blockIn, setLink } from './blocks';
import { FINGER, is, NARROW, useMedia } from './beside';
import type { Subject } from './PageDrawer';
import type { PageEditing } from './editing';

/** The box with its list of pages is about so high */
const LINK_ROOM = 300;
/** Below the marked words: where they lead to. A page that is chosen is taken at once, an address with Enter or the button.
 *  (It is no form: the page's frame is not allowed to send one) */
function LinkBox({ text, onClose }: { text: PageEditing; onClose: () => void }) {
  const forms = useContext(Forms);
  const [current] = useState<string>(text.editor.getAttributes('link').href || '');
  const [href, setHref] = useState(current);
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const { view, state } = text.editor;
    const words = () => [view.coordsAtPos(state.selection.from), view.coordsAtPos(state.selection.to, -1)];
    // there is room for it below them, and for the keyboard of a phone
    const [first, last] = words();
    const upTo = first.top - Math.max(...['.site-header', '.cms-toolbar'].map((bar) => document.querySelector(bar)?.getBoundingClientRect().bottom || 0)) - 14;
    window.scrollBy({ top: Math.min(upTo, is(FINGER) ? upTo : Math.max(0, last.bottom + LINK_ROOM - window.innerHeight)), behavior: 'instant' });
    const [{ left }, { bottom }] = words();
    const { style, offsetWidth } = box.current!;
    Object.assign(style, { top: `${bottom + window.scrollY + 8}px`, left: `${Math.max(6, Math.min(left - 12, document.documentElement.clientWidth - offsetWidth - 6))}px` });
    box.current!.querySelector('input')!.focus({ preventScroll: true });
    const onDown = ({ target }: Event) => box.current!.contains(target as Node) || onClose();
    document.addEventListener('pointerdown', onDown, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      if (!text.editor.isDestroyed) text.mark(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  const set = (to: string, name = to.replace(/^(mailto|tel):/, '')) => {
    text.act((editor) => setLink(editor, to, name));
    onClose();
  };
  const isRight = !!href && !urlProblem(href, 'link');
  return createPortal(
    <div ref={box} className="cms-linkbox" data-cms-ui="" role="dialog" aria-label="Link" onKeyDown={(e) => e.key === 'Enter' && isRight && (e.preventDefault(), set(href))}>
      {/* (the arrow to the page is only for a link that is there) */}
      <Forms.Provider value={{ ...forms, way: href === current ? forms.way : undefined }}>
        <LinkInput id="cms-link" value={href} onChange={(to = '') => setHref(to)} onTyping={setHref} onPage={set} />
      </Forms.Provider>
      {href !== current && (
        <button type="button" className="cms-btn cms-btn--primary" disabled={!isRight} onClick={() => set(href)}>
          Set
        </button>
      )}
      {current && (
        <button type="button" className="cms-icon" {...tip('Remove the link')} onClick={() => set('')}>
          <TrashIcon />
        </button>
      )}
    </div>,
    document.body,
  );
}

/** A button each, or where there is no room for them, more ways to set a line */
const BLOCKS: [name: string, title: string, icon: React.ReactNode, toggle: (chain: any) => any][] = [
  ['bulletList', 'Bulleted list', <BulletsIcon />, (c) => c.toggleBulletList()],
  ['orderedList', 'Numbered list', <NumbersIcon />, (c) => c.toggleOrderedList()],
  ['blockquote', 'Quote', <QuoteIcon />, (c) => c.toggleBlockquote()],
];

export default function Toolbar({ text, bar, onOpen }: { text: PageEditing; bar: React.RefObject<HTMLDivElement>; onOpen: (subject: Subject, tab?: string) => void }) {
  const { pick } = useContext(Forms);
  const [on, setOn] = useState(false);
  const [isLinking, setLinking] = useState(false);
  const { editor } = text;
  const isNarrow = useMedia(NARROW);
  const isSmall = useMedia(`${FINGER}, (max-width: 999px)`);
  const openLink = useCallback(() => {
    text.mark(true);
    setLinking(true);
  }, [text]);
  useEffect(() => void (text.onLink = openLink), [text, openLink]);
  useEffect(() => {
    const inBar = (el: any) => !!bar.current?.contains(el);
    const show = () => setOn(true);
    const leave = ({ event }: any) => setOn(inBar(event.relatedTarget));
    editor.on('focus', show);
    editor.on('blur', leave);
    return () => {
      editor.off('focus', show);
      editor.off('blur', leave);
    };
  }, [editor, bar]);

  const run = (action: (chain: any) => any) => text.act((plain) => action(plain.chain()).run());
  const tool = (title: string, label: React.ReactNode, click: () => void, active = false) => (
    <button key={title} type="button" className={`cms-tool${active ? ' is-active' : ''}`} {...tip(title)} aria-pressed={active} onMouseDown={(e) => e.preventDefault()} onClick={click}>
      {label}
    </button>
  );
  /** One is a photo in the text, on a line of its own; several are a gallery */
  const pictures = async () => {
    const paths = await pick(true);
    if (!paths.length) return;
    const { image, gallery, paragraph } = editor.schema.nodes;
    text.act((plain) => add(plain, paths.length > 1 ? gallery.create({ images: paths.map((url) => ({ url, alt: '' })) }) : paragraph.create(null, image.create({ src: paths[0] }))));
    text.seeAdded();
  };
  const level = [2, 3, 4].find((l) => editor.isActive('heading', { level: l }));
  const around = isNarrow && BLOCKS.find(([name]) => editor.isActive(name));
  const setLine = (to: string) =>
    run((c) => {
      const plain = around ? around[3](c) : c;
      const block = BLOCKS.find(([name]) => name === to);
      return block ? block[3](plain) : to === 'p' ? plain.setParagraph() : plain.setHeading({ level: Number(to) });
    });
  const styles = (
    <select className="cms-select" aria-label="Text style" value={around ? around[0] : level ? String(level) : 'p'} onChange={({ target }) => setLine(target.value)}>
      <option value="p">Text</option>
      <option value="2">Heading</option>
      <option value="3">Subheading</option>
      <option value="4">Small heading</option>
      {isNarrow &&
        BLOCKS.map(([name, title]) => (
          <option key={name} value={name}>
            {title}
          </option>
        ))}
    </select>
  );
  // a block without words that is selected has none to set
  const hasWords = !(editor.state.selection instanceof NodeSelection);
  return (
    <div ref={bar} className={`cms-toolbar${on || isLinking ? '' : ' is-away'}`} data-cms-ui="" role="toolbar" aria-label="Text" onKeyDown={(e) => e.key === 'Escape' && (setLinking(false), editor.view.focus())} onBlur={(e) => setOn(e.currentTarget.contains(e.relatedTarget) || editor.view.dom.contains(e.relatedTarget))}>
      {hasWords && (
        <>
          {isSmall ? (
            <span className="cms-tool cms-tool--style" data-tip="Text style">
              Aa
              {styles}
            </span>
          ) : (
            styles
          )}
          {tool('Bold', <b>B</b>, () => run((c) => c.toggleBold()), editor.isActive('bold'))}
          {tool('Italic', <i>I</i>, () => run((c) => c.toggleItalic()), editor.isActive('italic'))}
          {tool('Link', <LinkIcon />, openLink, editor.isActive('link'))}
          {!isNarrow && BLOCKS.map(([name, title, icon, toggle]) => tool(title, icon, () => run(toggle), editor.isActive(name)))}
        </>
      )}
      {tool('Pictures', <PictureIcon />, pictures)}
      {editor.isActive('table') && (
        <select className="cms-select" aria-label="Table" value="" onChange={({ target }) => run((c) => c[target.value]())}>
          <option value="">Table</option>
          <option value="addRowAfter">Add a row below</option>
          <option value="addColumnAfter">Add a column to the right</option>
          <option value="deleteRow">Delete this row</option>
          <option value="deleteColumn">Delete this column</option>
          <option value="deleteTable">Delete the table</option>
        </select>
      )}
      {tool('Add', <PlusIcon />, () => onOpen('add', 'words'))}
      <button type="button" data-first="" className="cms-tool" {...tip('Look')} onMouseDown={(e) => e.preventDefault()} onClick={() => onOpen(blockIn(editor.state) ? 'block' : 'section')}>
        <GearIcon />
      </button>
      {isLinking && <LinkBox text={text} onClose={() => setLinking(false)} />}
    </div>
  );
}
