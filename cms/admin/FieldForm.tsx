/**
 * Builds the form for anything on a page straight from its description in
 * cms/shared/schema.mjs, so the form, the save check and the publish check
 * always agree on what a document may contain. A label says no more than a
 * name: what its brackets say is an example in the empty box, or behind a (?).
 */
import React, { createContext, useContext, useEffect, useId, useRef, useState } from 'react';
import type { Photo } from '../../lib/content';
import { frameAddress, urlProblem } from '../shared/urls.mjs';
import { whyOf } from '../shared/why.mjs';
import { Wrong } from './Dialog';
import { ChevronDownIcon, ChevronUpIcon, CloseIcon, DesktopIcon, ForwardIcon, LinkIcon, PhoneIcon, PictureIcon, PlusIcon, TrashIcon } from './icons';
import { tip, Why } from './Tip';
import type { Path } from './text/ways';
import { BaselineEntry, imageSrc, letters, LISTINGS, nameOf, slugOf } from './util';

export type FormContext = {
  /** Every page and story, for what a link leads to */
  index: BaselineEntry[];
  /** Lets the person choose pictures in the editor's own window; none if they thought better of it */
  pick: (many?: boolean) => Promise<string[]>;
  /** The photo at the top of the page that a link leads to */
  photoAt: (href?: string) => Photo | null;
  /** The way to the page that a link leads to, if it can be opened here */
  way?: (href: string) => (() => void) | undefined;
  /** What someone tapped on the page: words, or the address of a photo. The item that has it is open at first */
  tapped?: string;
  /** The way to the one setting that the form was opened for */
  setting?: Path;
  /** Says something for a few seconds. `canUndo`: what was just done can be taken back from there */
  say?: (words: string, canUndo?: boolean) => void;
  /** The themes that stories have */
  themes?: string[];
  /** Is the page shown as on a phone, and the way to show it so, or not */
  phone?: boolean;
  onPhone?: (phone: boolean) => void;
};
export const Forms = createContext<FormContext>({ index: [], pick: async () => [], photoAt: () => null });

export type FieldDef = { type: string; name: string; label: string; [k: string]: any };

/** Is it from this value that something on the page was drawn? */
export function isFrom(value: unknown, tapped = ''): boolean {
  if (value && typeof value === 'object') return Object.values(value).some((one) => isFrom(one, tapped));
  const [has, wanted] = [letters(typeof value === 'string' ? value : ''), letters(tapped)];
  return !!wanted && (has.includes(wanted) || (has.length > 2 && wanted.includes(has)));
}

/** The name in a label, and what stands in brackets after it: an example, or an explanation */
export function parted(label: string): { name: string; example?: string; why?: string } {
  const [, name, more] = /^(.*?) [(]([^()]*)[)](?:, optional)?$/.exec(label) || [];
  if (!name) return { name: label };
  if (more.startsWith('e.g. ')) return { name, example: more };
  // (that something can be left empty, or what kind of file it is, is not worth a word)
  return more === 'optional' || more.length < 5 ? { name } : { name, why: `${more[0].toUpperCase()}${more.slice(1)}` };
}
const Label = ({ label, id, children }: { label: string; id?: string; children?: React.ReactNode }) => {
  const { name, why } = parted(label);
  return (
    <div className="cms-label">
      <label htmlFor={id}>{name}</label>
      {why && <Why>{why}</Why>}
      {children}
    </div>
  );
};

/* ----------------------------------------------------------------- photos */

/** "left top", "50% 30%" or nothing, as percentages from the left and from the top */
function pointOf(focus?: string | null): [number, number] {
  const point: [number, number] = [50, 50];
  const sides: Record<string, [number, number]> = { left: [0, 0], right: [0, 100], top: [1, 0], bottom: [1, 100] };
  (focus || '').trim().split(' ').filter(Boolean).forEach((word, i) => {
    const [way, at] = sides[word] || [i, parseFloat(word)];
    point[way] = Number.isNaN(at) ? 50 : at;
  });
  return point;
}

/** The point on a photo that stays in sight wherever it is cropped: set with a click, by dragging the ring, or with the arrow keys. `usual` is where it is unless it is set */
function Point({ picture, value, usual, onChange }: { picture: string; value?: string | null; usual?: string | null; onChange: (v?: string) => void }) {
  const [x, y] = pointOf(value || usual);
  const set = (...point: number[]) => onChange(point.map((n) => `${Math.max(0, Math.min(100, Math.round(n)))}%`).join(' '));
  const setTo = ({ currentTarget, clientX, clientY }: React.MouseEvent) => {
    const box = currentTarget.getBoundingClientRect();
    set(((clientX - box.left) / box.width) * 100, ((clientY - box.top) / box.height) * 100);
  };
  const onDown = (e: React.PointerEvent) => {
    // (a finger beside the ring may be about to scroll)
    if (e.pointerType === 'mouse' || (e.target as Element).matches('span')) e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const [dx, dy] = ({ ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] } as Record<string, number[]>)[e.key] || [0, 0];
    if (!dx && !dy) return;
    e.preventDefault();
    set(x + dx, y + dy);
  };
  return (
    <button type="button" className="cms-point" {...tip('What must be seen', 'Drag the ring onto it: it stays in sight where the photo is cropped')} onPointerDown={onDown} onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && setTo(e)} onClick={(e) => e.detail && setTo(e)} onKeyDown={onKeyDown}>
      <img src={imageSrc(picture)} alt="" draggable={false} />
      <span className={value ? undefined : 'is-usual'} style={{ left: `${x}%`, top: `${y}%` }} />
    </button>
  );
}

/** A photo with everything that is said about it: which one, and what must be seen of it on a computer and on a phone, or here and on links */
function PhotoField({ name, label, src, isNeeded, points, value, usual, onChange, onPoint }: {
  name: string;
  label: string;
  src?: string;
  /** Without it there would be nothing: it can be replaced, and not removed */
  isNeeded?: boolean;
  /** Its focal points: for everywhere, and for phones or for links to this page where that can be another one */
  points: FieldDef[];
  value: Record<string, any>;
  usual?: string | null;
  /** Without it the photo belongs to the page that is linked to */
  onChange?: (src?: string) => void;
  onPoint: (name: string, v?: string) => void;
}) {
  const { pick, phone = false, onPhone } = useContext(Forms);
  const isForLinks = points[1]?.name === 'cardFocus';
  const [at, setAt] = useState(!isForLinks && phone && value[points[1]?.name] ? 1 : 0);
  const point = points[at];
  // what must be seen on a phone is set with the page as on a phone
  const see = (i: number) => {
    setAt(i);
    if (!isForLinks) onPhone?.(i === 1);
  };
  const shown = useRef(phone);
  useEffect(() => {
    if (shown.current !== phone && points[1] && !isForLinks) setAt(phone ? 1 : 0);
    shown.current = phone;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phone]);
  const change = () => pick().then(([chosen]) => chosen && onChange!(chosen));
  const button = (name: string, icon: React.ReactNode, on: () => void, pressed?: boolean) => (
    <button type="button" className={typeof icon === 'string' ? 'cms-icon cms-icon--word' : 'cms-icon'} {...tip(name)} aria-pressed={pressed} onClick={on}>
      {icon}
    </button>
  );
  return (
    <div className="cms-field cms-photo" data-field={[name, ...points.map((p) => p.name)].join(' ')}>
      {label && (
        <Label label={label}>
          <span className="cms-label-tools">
            {src && point && button('Automatic', 'Auto', () => onPoint(point.name, undefined), !value[point.name])}
            {src && points.length > 1 && (
              <>
                {button(isForLinks ? 'On this page' : 'On a computer', isForLinks ? <PictureIcon /> : <DesktopIcon />, () => see(0), at === 0)}
                {button(isForLinks ? 'On links to this page' : 'On a phone', isForLinks ? <LinkIcon /> : <PhoneIcon />, () => see(1), at === 1)}
              </>
            )}
          </span>
        </Label>
      )}
      {src && point ? <Point picture={src} value={value[point.name]} usual={at ? value[points[0].name] || usual : usual} onChange={(v) => onPoint(point.name, v)} /> : src && <img src={imageSrc(src)} alt="" />}
      {onChange && (
        <div className="cms-row">
          <button type="button" className="cms-btn" onClick={change}>
            <PictureIcon /> {src ? 'Replace' : 'Choose'}
          </button>
          {src && !isNeeded && button('Remove', <TrashIcon />, () => onChange(undefined))}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------- pages by their names */

/** A page, by what it is written down as */
type Target = { value: string; title: string };
/** Every page that a link can lead to */
const targetsOf = (index: BaselineEntry[]): Target[] =>
  index.flatMap((d) =>
    d.kind === 'site'
      ? Object.keys(LISTINGS).flatMap((view) => (view === 'notfound' ? [] : { value: `${view}.html`, title: nameOf(d, view) }))
      : { value: `${d.kind === 'home' ? 'index' : slugOf(d.id)}.html`, title: nameOf(d) },
  );
/** Words by which a page is known, however they are typed: "getinvolved" is "Get Involved" */
const bare = (words: string) => words.toLowerCase().replace(/[\s&,.'’–—-]+|[.]html$/g, '');
/** What is wrong with a link, in a few words. (A page can have been taken away since) */
const NO_PAGE = 'leads to no page of this website';
function linkProblem(pages: Target[], href: string): string | null {
  const [, to] = /^[/]?([\w-]+[.]html)([?#]|$)/i.exec(href) || [];
  return urlProblem(href, 'link') || (to && pages.length > 1 && !pages.some(({ value }) => value === to) ? NO_PAGE : null);
}
const WrongLink = ({ problem }: { problem: string }) => <Wrong said={{ words: problem === NO_PAGE ? 'There is no such page' : `This link ${problem}`, why: whyOf(problem) }} />;
/** What stands in the box for an address: the name of a page here, or an email address or a number as people write them */
function nameOfLink(pages: Target[], href: string): string {
  const [, to, place = ''] = /^[/]?([a-z0-9-]+[.]html)(#.*)?$/.exec(href) || [];
  const page = pages.find(({ value }) => value === to);
  return page ? `${page.title} ${place}`.trim() : href.replace(/^(mailto|tel):/, '');
}
/** And the address for what people write in it */
function linkTo(pages: Target[], words: string): string {
  const [, name, place = ''] = /^(.*?)\s*(#\S+)?$/.exec(words) || [];
  const page = pages.find(({ title }) => name && bare(title) === bare(name));
  if (page) return page.value + place;
  if (/^[^\s@/:?]+@[^\s@/:?]+[.][a-z]+$/i.test(words)) return `mailto:${words}`;
  if (/^[+]?[\d\s()-]{7,}$/.test(words)) return `tel:${words.replace(/[^\d+]/g, '')}`;
  return /^([a-z0-9-]+[.])+(?!(html?|pdf|docx?)\b)[a-z]{2,}([/?#]\S*)?$/i.test(words) ? `https://${words}` : words;
}

/** A box to type in, with the pages below it whose names have those words in them, or all of them while it is empty */
function PageInput({ id, value, among, placeholder, isWrong, onType, onPage, onLeave }: {
  id?: string;
  value: string;
  among: Target[];
  placeholder: string;
  isWrong?: boolean;
  onType: (words: string) => void;
  onPage: (page: string) => void;
  onLeave?: () => void;
}) {
  const [isOpen, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const list = useId();
  const words = bare(value.trim());
  const shown = isOpen && !words.includes('//') ? among.filter((d) => bare(d.title).includes(words) || bare(d.value).includes(words)) : [];
  useEffect(() => {
    const options = document.getElementById(list);
    (options?.children[at] || options)?.scrollIntoView({ block: 'nearest' });
  }, [list, at, shown.length > 0]);
  const take = (page: Target) => {
    onPage(page.value);
    setOpen(false);
  };
  const onBlur = () => {
    // words that can only mean one page are that page
    const named = shown.find((d) => bare(d.title) === words) || (words.length > 2 && shown.length === 1 && shown[0]);
    setOpen(false);
    if (named) take(named);
    else onLeave?.();
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (by && shown.length) setAt((at + by + shown.length) % shown.length);
    else if (e.key === 'Enter' && shown[Math.max(at, 0)]) take(shown[Math.max(at, 0)]);
    else if (e.key === 'Escape' && shown.length && words) setOpen(false);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div className="cms-pick">
      <input
        id={id}
        className="cms-input"
        role="combobox"
        aria-expanded={shown.length > 0}
        aria-controls={list}
        aria-activedescendant={shown[at] && `${list}${at}`}
        aria-invalid={isWrong || undefined}
        value={value}
        placeholder={placeholder}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => (setOpen(true), setAt(-1), onType(e.target.value))}
        onFocus={(e) => (e.target.select(), setOpen(!words))}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
      />
      {shown.length > 0 && (
        <ul id={list} role="listbox">
          {shown.map((d, i) => (
            // (pressed, and not clicked: by then the box would have lost the cursor, and the list be gone)
            <li key={d.value} id={`${list}${i}`} role="option" aria-selected={i === at} onMouseDown={(e) => (e.preventDefault(), take(d))}>
              {d.title}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type LinkProps = {
  id: string;
  value?: string;
  onChange: (v?: string) => void;
  /** A page was chosen, with its name */
  onPage?: (page: string, name: string) => void;
  /** What the letters typed so far would lead to */
  onTyping?: (address: string) => void;
};
/** What is typed is only an address when it is finished: with Enter, or when the cursor leaves the box */
export function LinkInput({ id, value = '', onChange, onPage = onChange, onTyping }: LinkProps) {
  const { index, way } = useContext(Forms);
  const pages = targetsOf(index);
  const [typed, setTyped] = useState<string | null>(null);
  const isDone = typed === null;
  const go = value && isDone && way?.(value);
  const problem = value && isDone ? linkProblem(pages, value) : null;
  const finish = () => {
    if (typed === null) return;
    const address = linkTo(pages, typed.trim());
    setTyped(null);
    if (address !== value) onChange(address || undefined);
  };
  return (
    <>
      <div className="cms-link-field" onKeyDown={(e) => e.key === 'Enter' && finish()}>
        <PageInput
          id={id}
          value={typed ?? nameOfLink(pages, value)}
          among={pages}
          placeholder="A page's name, or https://…"
          isWrong={!!problem}
          onType={(words) => (setTyped(words), onTyping?.(linkTo(pages, words.trim())))}
          onPage={(page) => (setTyped(null), onPage(page, pages.find((d) => d.value === page)!.title))}
          onLeave={finish}
        />
        {go && (
          <button type="button" className="cms-icon" {...tip('Go to this page')} onClick={go}>
            <ForwardIcon />
          </button>
        )}
      </div>
      {problem && <WrongLink problem={problem} />}
    </>
  );
}

/** The address of a film or a form. The page keeps the last one that works while another is typed */
function AddressInput({ id, type, value = '', onChange }: { id: string; type: 'video' | 'iframe'; value?: string; onChange: (v?: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const problem = value && typed === null ? urlProblem(value, type) : null;
  const addressOf = (words: string): string => (type === 'iframe' ? frameAddress(words.trim()) : words.trim());
  const onType = (words: string) => {
    setTyped(words);
    const address = addressOf(words);
    if (address && !urlProblem(address, type)) onChange(address);
  };
  const finish = () => {
    if (typed === null) return;
    setTyped(null);
    if (addressOf(typed) !== value) onChange(addressOf(typed) || undefined);
  };
  return (
    <>
      <input id={id} className="cms-input" aria-invalid={!!problem || undefined} value={typed ?? value} placeholder={type === 'video' ? 'assets/video/name.mp4' : 'https://…'} spellCheck={false} onChange={(e) => onType(e.target.value)} onBlur={finish} onKeyDown={(e) => e.key === 'Enter' && finish()} />
      {problem && <WrongLink problem={problem} />}
    </>
  );
}

/* ----------------------------------------------------------------- lists */

const Chip = ({ name, onRemove }: { name: string; onRemove: () => void }) => (
  <span className="cms-chip">
    <span>{name}</span>
    <button type="button" {...tip(`Remove ${name}`)} onClick={onRemove}>
      <CloseIcon />
    </button>
  </span>
);
/** All the themes there are, the ones it has filled. One that is new is typed behind the plus */
function Themes({ name, value = [], onChange }: { name: string; value?: string[]; onChange: (v?: string[]) => void }) {
  const { themes = [] } = useContext(Forms);
  const [isAdding, setAdding] = useState(false);
  const all = [...new Set([...themes, ...value])];
  const keep = (next: string[]) => onChange(next.length ? next : undefined);
  const add = (typed: string) => {
    const word = typed.trim();
    const theme = all.find((one) => one.toLowerCase() === word.toLowerCase()) || word;
    if (theme && !value.includes(theme)) keep([...value, theme]);
    setAdding(false);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    add(e.key === 'Enter' ? e.currentTarget.value : '');
  };
  return (
    <div className="cms-chips" role="group" aria-label={name}>
      {all.map((theme) => (
        <button type="button" key={theme} className="cms-chip" aria-pressed={value.includes(theme)} onClick={() => keep(value.includes(theme) ? value.filter((one) => one !== theme) : [...value, theme])}>
          {theme}
        </button>
      ))}
      {isAdding ? (
        <input className="cms-input" autoFocus aria-label="New theme" onBlur={(e) => add(e.target.value)} onKeyDown={onKeyDown} />
      ) : (
        <button type="button" className="cms-chip" {...tip('New theme')} onClick={() => setAdding(true)}>
          <PlusIcon />
        </button>
      )}
    </div>
  );
}
function Stories({ id, value = [], onChange }: { id: string; value?: string[]; onChange: (v?: string[]) => void }) {
  const { index } = useContext(Forms);
  const [text, setText] = useState('');
  const stories = index.filter((d) => d.kind === 'story');
  const keep = (next: string[]) => onChange(next.length ? next : undefined);
  return (
    <div className="cms-chips">
      {value.map((slug, i) => (
        <Chip key={`${slug}-${i}`} name={stories.find((d) => slugOf(d.id) === slug)?.title || slug} onRemove={() => keep(value.filter((_, j) => j !== i))} />
      ))}
      <PageInput id={id} value={text} among={stories.flatMap((d) => (value.includes(slugOf(d.id)) ? [] : { value: slugOf(d.id), title: d.title }))} placeholder="Add a story by its name" onType={setText} onPage={(slug) => (keep([...value, slug]), setText(''))} />
    </div>
  );
}

function ItemList({ field, value, onChange }: { field: FieldDef; value?: any[]; onChange: (v?: any[]) => void }) {
  const { pick, tapped, setting = [] } = useContext(Forms);
  // (some have one from the start, still to be filled in)
  const items = value?.length || !field.begun ? value || [] : [{}];
  const photo = field.fields.find((f: FieldDef) => f.type === 'image')?.name;
  const [open, setOpen] = useState<number | null>(() => {
    const meant = setting[0] === field.name && setting.length > 1 ? Number(setting[1]) : items.findIndex((item) => isFrom(item, tapped));
    return meant < 0 && items.length === 1 ? 0 : meant;
  });
  // one that is alone is open
  const keep = (next: any[], at: number | null = null) => {
    onChange(next.length ? next : undefined);
    setOpen(next.length > 1 ? at : 0);
  };
  const move = (i: number, by: number) => {
    const next = items.slice();
    next.splice(i + by, 0, ...next.splice(i, 1));
    keep(next, open === i ? i + by : null);
  };
  // where an item is its picture, several can be taken at once
  const list = useRef<HTMLDivElement>(null);
  const [added, setAdded] = useState(0);
  useEffect(() => void (added && list.current!.querySelector<HTMLElement>('.cms-list-body input, .cms-list-body textarea')?.focus()), [added]);
  const add = () => {
    if (photo) return void pick(true).then((paths) => paths.length && keep([...items, ...paths.map((path) => ({ [photo]: path }))]));
    keep([...items, {}], items.length);
    setAdded(added + 1);
  };
  return (
    <div className="cms-list" ref={list}>
      {items.map((item, i) => {
        const label = String((field.itemLabel && item?.[field.itemLabel]) || (field.itemLabel && !photo ? 'New' : i + 1));
        return (
          <div className="cms-list-item" key={i}>
            <div className="cms-list-head">
              <button type="button" className="cms-list-toggle" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                <ChevronDownIcon /> {photo && item?.[photo] && <img src={imageSrc(item[photo])} alt="" />}
                <span>{label.slice(0, 70)}</span>
              </button>
              {i > 0 && (
                <button type="button" className="cms-icon" {...tip('Move up')} onClick={() => move(i, -1)}>
                  <ChevronUpIcon />
                </button>
              )}
              {open === i && i < items.length - 1 && (
                <button type="button" className="cms-icon" {...tip('Move down')} onClick={() => move(i, 1)}>
                  <ChevronDownIcon />
                </button>
              )}
              {open === i && !!value?.length && (
                <button type="button" className="cms-icon" {...tip('Remove')} onClick={() => keep(items.filter((_, j) => j !== i))}>
                  <TrashIcon />
                </button>
              )}
            </div>
            {open === i && (
              <div className="cms-list-body">
                <FieldForm fields={field.fields} value={item || {}} onChange={(v) => onChange(items.map((x, j) => (j === i ? v : x)))} />
              </div>
            )}
          </div>
        );
      })}
      <button type="button" className="cms-btn" onClick={add}>
        <PlusIcon /> Add
      </button>
    </div>
  );
}

/* ----------------------------------------------------------------- the form */

/** A box that is as high as what is written in it */
function Text({ id, value, placeholder, onChange }: { id: string; value: string; placeholder?: string; onChange: (v: string) => void }) {
  const box = useRef<HTMLTextAreaElement>(null);
  React.useLayoutEffect(() => {
    const { style, scrollHeight, offsetHeight, clientHeight } = box.current!;
    if (scrollHeight > clientHeight) style.height = `${Math.min(scrollHeight + offsetHeight - clientHeight, 260)}px`;
  }, [value]);
  // whoever comes into it goes on after the words that are there (a press puts the cursor elsewhere after this)
  const toEnd = ({ target }: React.FocusEvent<HTMLTextAreaElement>) => target.setSelectionRange(target.value.length, target.value.length);
  return <textarea ref={box} id={id} className="cms-input" dir="auto" rows={2} value={value} placeholder={placeholder} onFocus={toEnd} onChange={(e) => onChange(e.target.value)} />;
}

function Field({ field, value, onChange, onPage }: { field: FieldDef; value: any; onChange: (v: any) => void; onPage: LinkProps['onPage'] }) {
  const id = useId();
  const { name, example } = parted(field.label);
  const typed = (v: string) => onChange(v === '' ? undefined : v);
  // what is needed, as a title is, gets its words back if it is left empty
  const before = useRef(value);
  const needed = field.required && { onFocus: () => void (before.current = value), onBlur: () => value || !before.current || onChange(before.current) };
  let control: React.ReactNode;
  switch (field.type) {
    case 'string':
      control = <input id={id} className="cms-input" dir="auto" value={value ?? ''} placeholder={example} {...needed} onChange={(e) => typed(e.target.value)} />;
      break;
    case 'text':
      control = <Text id={id} value={value ?? ''} placeholder={example} onChange={typed} />;
      break;
    case 'link':
      control = <LinkInput id={id} value={value} onChange={onChange} onPage={onPage} />;
      break;
    case 'video':
    case 'iframe':
      control = <AddressInput id={id} type={field.type} value={value} onChange={onChange} />;
      break;
    case 'select':
      control = (
        <select id={id} className="cms-input" value={value ?? ''} onChange={(e) => typed(e.target.value)}>
          <option value="">{field.plain ? 'Choose' : 'Automatic'}</option>
          {field.options.map((o: any) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      );
      break;
    case 'boolean':
      return (
        <label className="cms-check" data-field={field.name}>
          <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked ? true : undefined)} /> {name}
        </label>
      );
    case 'number':
      control = <input id={id} className="cms-input cms-input--short" type="number" value={value ?? ''} min={field.min} max={field.max} onChange={(e) => onChange(e.target.value === '' || Number.isNaN(Number(e.target.value)) ? undefined : Number(e.target.value))} />;
      break;
    case 'tags':
      control = <Themes name={name} value={value} onChange={onChange} />;
      break;
    case 'slugs':
      control = <Stories id={id} value={value} onChange={onChange} />;
      break;
    case 'list':
      control = <ItemList field={field} value={value} onChange={onChange} />;
      break;
    default:
      return null;
  }
  return (
    <div className="cms-field" data-field={field.name}>
      <Label label={field.label} id={id} />
      {control}
    </div>
  );
}

export function FieldForm({ fields: all, value, onChange }: { fields: FieldDef[]; value: any; onChange: (v: any) => void }) {
  const { photoAt } = useContext(Forms);
  const fields = all.filter((field) => !field.look); // (a look is chosen by its picture, in text/Drawer.tsx)
  // (a page that is chosen gives its name to what has none yet)
  const name = fields.find((field) => field.name === 'label' || field.name === 'title')?.name;
  const set = (name: string, v: any, without: string[] = []) => {
    const next = { ...(value || {}), [name]: v };
    for (const one of [...(v === undefined ? [name] : []), ...without]) delete next[one];
    onChange(next);
  };
  return (
    <>
      {fields.map((field, i) => {
        if (field.type !== 'image' && field.type !== 'focus') {
          const onPage = (page: string, title: string) => onChange({ ...value, ...(name && !value?.[name] && { [name]: title }), [field.name]: page });
          return <Field key={field.name} field={field} value={value?.[field.name]} onChange={(v) => set(field.name, v)} onPage={onPage} />;
        }
        if (field.type === 'focus' && ['image', 'focus'].includes(fields[i - 1]?.type)) return null; // drawn with the photo before it
        // a photo, with the focal points right after it; or the focal point for the photo of the page that is linked to
        const isOwn = field.type === 'image';
        const rest = fields.slice(isOwn ? i + 1 : i);
        const points = rest.slice(0, rest.findIndex((f) => f.type !== 'focus') < 0 ? undefined : rest.findIndex((f) => f.type !== 'focus'));
        const photo = isOwn ? { src: value?.[field.name], focus: null } : photoAt(value?.href);
        if (!isOwn && !photo) return null;
        return (
          <PhotoField
            key={field.name}
            name={field.name}
            label={isOwn ? field.label : 'Photo'}
            src={photo!.src}
            isNeeded={field.required}
            points={points}
            value={value || {}}
            usual={photo!.focus}
            // (what was said about the photo before is not true of another one)
            onChange={isOwn ? (v) => set(field.name, v, ['alt', ...points.map((p) => p.name)]) : undefined}
            onPoint={set}
          />
        );
      })}
    </>
  );
}
