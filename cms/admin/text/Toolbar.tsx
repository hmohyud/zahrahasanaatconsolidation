/** The bar for text: how words are set, and what can stand between them. It lies over the site's own bar while someone is writing */
import React, { useContext, useEffect, useRef, useState } from 'react';
import { urlProblem } from '../../shared/urls.mjs';
import { FieldForm, Forms } from '../FieldForm';
import { BulletsIcon, GearIcon, LinkIcon, NumbersIcon, PictureIcon, PlusIcon, QuoteIcon, TrashIcon } from '../icons';
import { tip } from '../Tip';
import { add, blockIn } from './blocks';
import { NARROW, useMedia } from './beside';
import type { Subject } from './PageDrawer';
import type { PageEditing } from './editing';

/** Below the bar: where the words that are selected lead to */
function LinkBox({ text, onClose }: { text: PageEditing; onClose: () => void }) {
  const current = text.editor.getAttributes('link').href || '';
  const [href, setHref] = useState<string>(current);
  const box = useRef<HTMLFormElement>(null);
  useEffect(() => box.current!.querySelector('input')!.focus(), []);
  const apply = (action: (chain: any) => any) => {
    text.act((editor) => action(editor.chain().extendMarkRange('link')).run());
    onClose();
  };
  const isRight = !!href && !urlProblem(href, 'link');
  return (
    <form ref={box} className="cms-linkbox" onSubmit={(e) => (e.preventDefault(), isRight && apply((chain) => chain.setLink({ href })))}>
      <FieldForm fields={[{ type: 'link', name: 'href', label: 'Link' }]} value={{ href }} onChange={(v) => setHref(v.href || '')} />
      <div className="cms-row">
        <button type="submit" className="cms-btn cms-btn--primary" disabled={!isRight}>
          Set
        </button>
        {current && (
          <button type="button" className="cms-icon" {...tip('Remove the link')} onClick={() => apply((chain) => chain.unsetLink())}>
            <TrashIcon />
          </button>
        )}
      </div>
    </form>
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
  /** One is a photo in the text, several are a gallery */
  const pictures = async () => {
    const paths = await pick(true);
    if (!paths.length) return;
    const { image, gallery } = editor.schema.nodes;
    text.act((plain) => (paths.length > 1 ? add(plain, gallery.create({ images: paths.map((url) => ({ url, alt: '' })) })) : plain.commands.insertContent({ type: image.name, attrs: { src: paths[0] } })));
  };
  const level = [2, 3, 4].find((l) => editor.isActive('heading', { level: l }));
  const around = isNarrow && BLOCKS.find(([name]) => editor.isActive(name));
  const setLine = (to: string) =>
    run((c) => {
      const plain = around ? around[3](c) : c;
      const block = BLOCKS.find(([name]) => name === to);
      return block ? block[3](plain) : to === 'p' ? plain.setParagraph() : plain.setHeading({ level: Number(to) });
    });
  return (
    <div ref={bar} className={`cms-toolbar${on || isLinking ? '' : ' is-away'}`} data-cms-ui="" role="toolbar" aria-label="Text" onKeyDown={(e) => e.key === 'Escape' && (setLinking(false), editor.view.focus())} onBlur={(e) => setOn(e.currentTarget.contains(e.relatedTarget) || editor.view.dom.contains(e.relatedTarget))}>
      <select className="cms-select" aria-label="Text style" value={around ? around[0] : level ? String(level) : 'p'} onChange={({ target }) => setLine(target.value)}>
        <option value="p">Normal text</option>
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
      {tool('Bold', <b>B</b>, () => run((c) => c.toggleBold()), editor.isActive('bold'))}
      {tool('Italic', <i>I</i>, () => run((c) => c.toggleItalic()), editor.isActive('italic'))}
      {tool('Link', <LinkIcon />, () => setLinking(!isLinking), editor.isActive('link'))}
      {!isNarrow && BLOCKS.map(([name, title, icon, toggle]) => tool(title, icon, () => run(toggle), editor.isActive(name)))}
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
