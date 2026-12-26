/**
 * The text of a page or a story, edited where it stands. It takes the place of the finished article in
 * components/ContentView.tsx and looks like it; everything around it (the bar for text, the cogs, the panels)
 * lies over the page and takes no room in it.
 */
import { TextSelection } from '@tiptap/pm/state';
import React, { useCallback, useContext, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Forms } from '../FieldForm';
import { toFile } from './arrange';
import { FINGER, is, WIDE } from './beside';
import { blockIn } from './blocks';
import Cogs from './Cogs';
import { newStep, type Aim, type Change } from './Drawer';
import type { PageInfo } from './drawing';
import { PageEditing, STEP } from './editing';
import { CHANGED, CHOSEN, extensions } from './nodes';
import PageDrawer, { choosePhotos, linksOn, type Stand, type Subject } from './PageDrawer';
import { sameIn, sectionsOf, wordsOf } from './sections';
import Toolbar from './Toolbar';
import { placeIn, type Path } from './ways';

type Props = {
  info: PageInfo;
  /** A new number says that the text was replaced from outside, as an undo does */
  stamp: number;
  readOnly: boolean;
  /** A new number asks for the settings of the whole page, for a part of them or for one, if it says so, or else for something in the text, by its way through the file */
  asked: { n: number; first?: string; setting?: Path; way?: Path };
  /** In an earlier version: what differs from the one before it */
  changed?: Path[];
  /** Nothing is written yet, and whoever made the page is about to */
  isNew: boolean;
  stand: Stand;
  /** There are changes that are not published */
  dirty: boolean;
  /** Takes the page off the website, or puts it back */
  onStand: (message: { type: 'take-off' | 'put-back' | 'throw-away' }) => void;
  /** One of the page's settings, or its text (`body`), has changed. What is typed in the text has no `step` */
  onChange: Change;
};

export default function PageText({ info, stamp, readOnly, asked, changed, isNew, stand, dirty, onStand, onChange }: Props) {
  const article = useRef<HTMLElement>(null);
  const [text, setText] = useState<PageEditing | null>(null);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [open, setOpen] = useState<Subject | null>(null);
  const [aim, setAim] = useState<Aim>({ first: '' });
  const taps = useRef(0);
  const bar = useRef<HTMLDivElement>(null);
  const { pick, say } = useContext(Forms);
  const report = useRef(onChange);
  report.current = onChange;
  // what the page's file has: only what makes a difference there is a change
  const stored = useRef('');

  // (before the page is painted: it is never seen without its text)
  useLayoutEffect(() => {
    const made = new PageEditing(article.current!, extensions, info);
    stored.current = JSON.stringify(toFile(made.text));
    made.editor.on('transaction', ({ transaction }) => {
      redraw();
      if (!transaction.docChanged || !stored.current) return;
      const body = toFile(made.text);
      const now = JSON.stringify(body);
      if (now === stored.current) return;
      stored.current = now;
      const step = transaction.getMeta(STEP);
      if (!step && !is(WIDE)) setOpen(null); // whoever writes wants to see the page
      report.current(['body'], body, step === true ? newStep() : step);
    });
    setText(made);
    return () => made.destroy();
    // one editor for as long as this page is open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // making the text editable is no change to it (false: TipTap would report one)
  useEffect(() => void text?.editor.setEditable(!readOnly, false), [text, readOnly]);
  useEffect(() => {
    if (text && isNew) text.editor.commands.focus('start', { scrollIntoView: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  // an undo brings another text; anything else that changes about the page can change how its text is set out
  const shown = useRef(stamp);
  const { body, ...others } = info.doc;
  const around = JSON.stringify([others, info.site.labels, info.site.look]);
  useEffect(() => {
    if (!text) return;
    if (shown.current === stamp) return text.arrange(info);
    shown.current = stamp;
    stored.current = ''; // what comes from there is not sent back
    const before = wordsOf(text.editor.state.doc);
    const [{ index }, block] = [text.sectionHere(), blockIn(text.plain())];
    text.replace(info);
    stored.current = JSON.stringify(toFile(text.text));
    // an open drawer stays with its section or its block, and closes if that is gone
    if (open !== 'section' && open !== 'block') return;
    const [all, now] = [sectionsOf(text.editor.state.doc), sameIn(before, wordsOf(text.editor.state.doc), index)];
    if (now === undefined) return setOpen(null);
    if (text.sectionHere().index !== now) text.goTo(all[now].from);
    if (open === 'block' && blockIn(text.plain())?.node.type !== block?.node.type) setOpen(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, stamp, around]);

  useEffect(() => {
    if (!text) return;
    article.current!.querySelectorAll(`[${CHANGED}]`).forEach((el) => el.removeAttribute(CHANGED));
    for (const [, , block] of (changed || []).filter(([field]) => field === 'body')) {
      const spot = placeIn(text.text, [block]);
      if (spot) (spot.isLook ? text.partOf(spot.from) : text.elementOf(spot.from))?.setAttribute(CHANGED, '');
    }
  }, [text, stamp, changed]);

  // on the page a ring says what the drawer is about
  useLayoutEffect(() => {
    const block = open === 'block' && blockIn(text!.plain());
    const thing = open === 'section' ? text!.elementHere() : block ? text!.elementOf(block.at) : null;
    thing?.setAttribute(CHOSEN, '');
    return () => thing?.removeAttribute(CHOSEN);
  });

  const show = useCallback((subject: Subject, first = '', more: Pick<Aim, 'tapped' | 'setting'> = {}) => {
    setAim({ first, ...more, n: ++taps.current });
    setOpen(subject);
  }, []);
  // closing a drawer gives the cursor back to whoever was writing before, and to nobody else
  const wasWriting = useRef(false);
  useEffect(() => {
    if (!text) return;
    const onPress = ({ target }: Event) => {
      if (!(target as Element).closest?.('.cms-drawer')) wasWriting.current = text.editor.isFocused && text.editor.state.selection instanceof TextSelection;
    };
    document.addEventListener('mousedown', onPress, true);
    document.addEventListener('keydown', onPress, true);
    return () => {
      document.removeEventListener('mousedown', onPress, true);
      document.removeEventListener('keydown', onPress, true);
    };
  }, [text]);
  const close = useCallback(() => {
    setOpen(null);
    // (on a phone it would bring the keyboard up)
    if (wasWriting.current && !is(FINGER)) text?.editor.view.focus();
  }, [text]);
  useEffect(() => {
    if (!text) return;
    text.onThing = (thing, tapped) => {
      if (thing === 'drawing') return show('page', 'drawing');
      show('block', '', { tapped });
      choosePhotos(text, pick);
    };
    text.onNote = (words) => say?.(words);
    text.onTools = (key) => {
      if (key === 'Escape' && open) return close();
      document.querySelector<HTMLElement>(open ? '.cms-drawer' : '.cms-toolbar [data-first]')?.focus();
    };
  }, [text, open, show, close, pick, say]);
  const setPage: Change = (path, value, step) => report.current(path, value, step || newStep());
  // (the same goes for whoever types a title: SiteFrame.tsx)
  useEffect(() => {
    const onFocus = ({ target }: FocusEvent) => !is(WIDE) && (target as Element).matches('.cms-typing') && setOpen(null);
    document.addEventListener('focusin', onFocus);
    return () => document.removeEventListener('focusin', onFocus);
  }, []);
  const seen = useRef(asked.n);
  useEffect(() => {
    if (!text || seen.current === asked.n) return;
    seen.current = asked.n;
    const { first = '', setting, way } = asked;
    if (!way) {
      setAim({ first, setting, n: ++taps.current });
      return setOpen((now) => (now === 'page' && !first && !setting ? null : 'page'));
    }
    const spot = placeIn(text.text, way);
    if (!spot) return;
    if (spot.isLook) text.select(spot.from + 1);
    else if (spot.setting || spot.isLink) text.select(spot.from, spot.to);
    else text.select(spot.to);
    if (spot.setting) show(spot.isLook ? 'section' : 'block', '', { setting: spot.setting });
    else if (spot.isLink) text.onLink();
  }, [asked, text, show]);

  return (
    <>
      <article ref={article} />
      {text &&
        !readOnly &&
        createPortal(
          <>
            <Toolbar text={text} bar={bar} onOpen={show} />
            <Cogs text={text} links={linksOn(info)} onOpen={show} onAdd={() => show('add', 'section')} />
            {open && <PageDrawer text={text} info={info} subject={open} aim={aim} onOpen={show} onPage={setPage} onClose={close} stand={stand} dirty={dirty} onStand={onStand} />}
          </>,
          document.body,
        )}
    </>
  );
}
