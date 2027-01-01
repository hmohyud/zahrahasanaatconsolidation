/**
 * The drawer with everything that can be said about one thing on the page, opened with its cog or with a "+": how it
 * looks, in pictures, what is to be filled in, and what can be done with it. Where it stands says beside.ts, what is
 * in it PageDrawer.tsx and cms/frame/SiteDrawer.tsx. What is chosen is seen on the page at once.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { WORDS_BESIDE } from '../../../lib/looks.mjs';
import { FieldForm, Forms, isFrom, parted } from '../FieldForm';
import { BackIcon, ChevronDownIcon, ChevronUpIcon, CloseIcon, PictureIcon, PlusIcon, TrashIcon } from '../icons';
import { tip, Why } from '../Tip';
import { telling } from './alike';
import { FINGER, is, reveal, useBeside } from './beside';
import type { Picture } from './pictures';
import { found, suited } from './suits';
import Tiles, { NOTHING, type Option } from './Tiles';
import type { Path } from './ways';

export type Field = { type: string; name: string; label: string; [more: string]: any };
/** Where on the page it is seen what someone did, if that may be out of sight */
export type Seen = DOMRect | void;
/** What settings and choices are about */
type About = {
  value: Record<string, any>;
  /** `step`: what is typed into one field is undone together */
  set: (changes: Record<string, any>, step?: string) => Seen;
  picture: (field: Field, value?: string) => Picture;
  /** What the pictures of a choice depend on, besides the choice itself */
  of: (field: Field) => string;
  /** Where on the page it is, if not where the whole face is about */
  at?: () => Seen;
};
/** A choice in pictures, and what is to be filled in below it. The label may be none, and explain itself in brackets */
export type Group = About & {
  name: string;
  label: string;
  choice?: Field;
  form: Field[];
  /** The things that are in it, each with a face of its own. `said`: all its words, to find it by */
  ways?: [title: string, open: () => void, said?: string][];
  /** Another one of them */
  add?: () => void;
  /** The words that a long choice is about. What suits them is offered, but for what is `out` of place here or used nearby, and the rest is behind "All" */
  words?: string[];
  out?: string[];
  /** The pictures are things to add, and not choices */
  things?: boolean;
};
/** Does a thing stand beside its neighbour, and not above or below it? */
export function inRow(el?: Element | null): boolean {
  const box = el?.getBoundingClientRect();
  return !!box && [el!.previousElementSibling, el!.nextElementSibling].some((other) => {
    const { top = Infinity, bottom = 0, height = 0 } = other?.getBoundingClientRect() || {};
    return height > 0 && Math.min(bottom, box.bottom) - Math.max(top, box.top) > Math.min(height, box.height) / 2;
  });
}
/** Where something goes with the next press */
export const Arrow = ({ by, isRow }: { by: 1 | -1; isRow?: boolean | null }) => <span className={isRow ? 'cms-sideways' : undefined}>{by < 0 ? <ChevronUpIcon /> : <ChevronDownIcon />}</span>;
export type Action = [title: string, icon: React.ReactNode, on: () => Seen, off?: boolean];
export type Face = {
  /** Tells one thing from another */
  id: string;
  title: string;
  /** What it is a part of */
  up?: [title: string, open: () => void];
  groups: Group[];
  /** Where it is on the page */
  at: () => Seen;
  actions: Action[];
  /** Takes it out, and says where on the page it was. That closes the drawer */
  onDelete?: () => Seen;
  /** Something for the whole of it, below everything else. `off`: why it cannot be done just now */
  last?: { name: string; icon: React.ReactNode; on: () => void; off?: string };
  /** The looks of the whole site that the pictures are drawn in, as classes */
  looks?: string;
  /** Its first words are what it was opened for */
  words?: boolean;
};
/** What the drawer was opened for: the part of the face that is seen at first, the way to one setting, or the words or the photo that were tapped on the page. (Every time has its number) */
export type Aim = { first: string; setting?: Path; tapped?: Element | null; n?: number };
/** Something about the page, or about the site, is to change (undefined: it is taken out). `step` tells an action of its own
 *  from the next one, for undo */
export type Change = (path: (string | number)[], value: any, step?: string) => void;
let steps = 0;
export const newStep = () => String(++steps);

const PHOTO = ['image', 'focus'];
/** The parts of a form: what is shown (a photo with its focal points, or pictures, or buttons), then each choice, then what else there is to say */
export function groupsOf(fields: Field[], about: About): Group[] {
  const group = (name: string, form: Field[]): Group[] => (form.length ? [{ ...about, name, label: '', form }] : []);
  const plain = fields.filter((f) => f.type !== 'select' && f.type !== 'richtext');
  const first = PHOTO.includes(plain[0]?.type) ? plain.filter((f) => PHOTO.includes(f.type) || f.name === 'caption' || f.name === 'alt') : plain.filter((f) => f.type === 'list');
  const choices = fields.filter((f) => f.type === 'select').map((choice): Group => ({ ...about, name: choice.name, label: choice.label, form: [], choice }));
  return [...group('first', first), ...choices, ...group('more', plain.filter((f) => !first.includes(f)))];
}

/** So many pictures of a long choice are offered at first */
const FEW = 6;
/** Is it one? (the drawings for a section are large) */
const isLong = ({ name, options }: Field) => options.length > (name === 'art' ? FEW : 12);
/** The same for the things that are in it */
const isMany = ({ ways = [] }: Group) => ways.length > 12;

/** The box or the button for one setting: a field or a choice by its name, and an entry of a list by its number */
function controlOf(body: HTMLElement, first: string, setting: Path): HTMLElement | null {
  let place = (first && body.querySelector(`[data-group="${first}"]`)) || body;
  for (const key of setting) place = (typeof key === 'number' ? place.querySelectorAll('.cms-list-item')[key] : place.querySelector(`[data-field~="${key}"], [data-group="${key}"]`)) || place;
  const kinds = ['[aria-checked="true"]', 'input, textarea, select', 'button:not(.cms-why, .cms-more)'];
  return kinds.map((kind) => place.querySelector<HTMLElement>(kind)).find(Boolean) || null;
}

/** The first ones of a long choice: automatic, nothing, the present one, and what suits the place best. That row stays as it
 *  is while the drawer is open (`rows`), unless another one was chosen elsewhere */
function Few({ group, rows, id, ...tiles }: { group: Group; rows: Map<string, Option[]>; id: string } & Omit<React.ComponentProps<typeof Tiles>, 'parts' | 'choice'>) {
  const { words = [''], out } = group;
  const choice = group.choice!;
  const { value, of, picture, things } = tiles;
  const shown = useMemo((): (Option | null)[] => {
    const options: Option[] = choice.options;
    if (things) return options;
    if (!isLong(choice)) return [null, ...telling(options, picture, value, choice.name)];
    let row = rows.get(id);
    const own = options.find((o) => o.value === value);
    if (!row) {
      const names = new Set([NOTHING, ...(value ? [value] : []), ...suited(options, words, out)].slice(0, FEW));
      row = telling([...names].flatMap((name) => options.find((o) => o.value === name) || []), picture, value).slice(0, FEW - 1);
    }
    // one that was chosen elsewhere comes after them
    if (own && !row.includes(own)) row = [...row, ...telling([own], picture)];
    rows.set(id, row);
    return [null, ...row];
    // (`of` says what the pictures depend on)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice.options, value, of, rows, id, things]);
  // where nothing would change anything there is nothing to choose
  if (!things && shown.length < 2 && !tiles.children) return null;
  // a choice that comes out as the automatic one is that one
  return <Tiles {...tiles} value={shown.some((o) => o?.value === value) ? value : undefined} choice={choice} parts={[['', shown]]} />;
}

/** All of them, with a box to look for one. The drawings for a section are patterns in its ground, or single pieces that the words make room for */
function Whole({ group, ...tiles }: { group: Group } & Omit<React.ComponentProps<typeof Tiles>, 'parts' | 'choice'>) {
  const [words, setWords] = useState('');
  const options: Option[] = group.choice!.options;
  const isPiece = ({ value, label }: Option) => value in WORDS_BESIDE || label.includes(', ');
  const pieces = group.name === 'art' ? options.filter(isPiece) : [];
  const all: [string, (Option | null)[]][] = pieces.length
    ? [
        ['Single pieces', [null, ...pieces]],
        ['In the ground', options.filter((o) => !isPiece(o))],
      ]
    : [['', [null, ...options]]];
  const wanted = words.trim();
  return (
    <>
      <input className="cms-input" type="search" placeholder="Search" aria-label="Search" value={words} onChange={(e) => setWords(e.target.value)} />
      <Tiles {...tiles} choice={group.choice!} parts={wanted ? [['', found(options, wanted)]] : all} />
    </>
  );
}

/** The ways to the things that are in it, and another one of them */
const Entries = ({ ways = [], add }: Pick<Group, 'ways' | 'add'>) => (
  <div className="cms-list">
    {ways.map(([title, open], i) => (
      <div key={i} className="cms-list-item">
        <button type="button" className="cms-list-toggle" onClick={open}>
          <ChevronDownIcon /> <span>{title}</span>
        </button>
      </div>
    ))}
    {add && (
      <button type="button" className="cms-btn" onClick={add}>
        <PlusIcon /> Add
      </button>
    )}
  </div>
);

/** The marks on a keyboard find the ones of a printed text */
const typed = (words: string) => words.toLowerCase().replace(/[‘’ʼ`]/g, "'").replace(/[“”]/g, '"');
/** All of many things, with a box to look for one by any of its words. What was typed is there again on the way back (`sought`) */
function AllEntries({ group: { ways = [], add }, id, sought }: { group: Group; id: string; sought: Map<string, string> }) {
  const [words, setWords] = useState(sought.get(id) || '');
  const wanted = typed(words.trim());
  useEffect(() => void sought.set(id, words), [sought, id, words]);
  return (
    <>
      <input className="cms-input" type="search" placeholder="Search" aria-label="Search" value={words} onChange={(e) => setWords(e.target.value)} />
      <Entries ways={ways.filter(([title, , said = title]) => typed(said).includes(wanted))} add={add} />
    </>
  );
}

export default function Drawer({ face, aim, onClose }: { face: Face; aim: Aim; onClose: () => void }) {
  const { first, setting } = aim;
  const tapped = aim.tapped ? aim.tapped.getAttribute('src') || aim.tapped.textContent! : '';
  const isMeant = !!(tapped || setting);
  const gap = useRef<Seen>();
  // the part of its face that is asked for can have a place of its own, as the links at the end of a page have
  const at = () => gap.current || (aim.tapped?.isConnected ? aim.tapped.getBoundingClientRect() : face.groups.find(({ name }) => name === first)?.at?.() || face.at());
  const isBack = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const forms = React.useContext(Forms);
  const { pick } = forms;
  useBeside(box, at);
  const show = (seen: Seen) => reveal(seen, box.current);
  // the group of which everything is open, and what the drawer had been opened for until then: who is led to a group or a setting after
  // that finds it, and not the box of the search
  const [[open, since], setOpen] = useState<[group: string, since?: Aim]>(['']);
  const whole = (first || setting) && since !== aim ? undefined : face.groups.find(({ name }) => `${face.id} ${name}` === open);

  // whoever is not writing goes on in here; and the keyboard on a screen makes room for it
  useLayoutEffect(() => {
    const now = document.activeElement;
    const words = !is(FINGER) && face.words && body.current!.querySelector<HTMLInputElement>('.cms-field input, textarea');
    if (!now?.closest('.cms-typing') && (is(FINGER) || !now?.closest('.cms-text'))) (words || box.current!).focus({ preventScroll: true });
    if (words && words === document.activeElement) words.select();
    // (the way back leads from drawer to drawer, and not over the page)
    if (!isBack.current) show(at());
    isBack.current = false;
    // (not when the cursor goes to another section: that one is in sight)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [face.id.split(' ')[0]]);
  // the cursor goes into the setting it was opened for, or into the words that were tapped, on a phone too
  useLayoutEffect(() => {
    if (!isMeant) return;
    const boxes = body.current!.querySelectorAll<HTMLInputElement>('.cms-field :is(input:not([type="number"]), textarea)');
    const meant = setting ? controlOf(body.current!, first, setting) : Array.from(boxes).find((one) => isFrom(one.value, tapped));
    meant?.focus({ preventScroll: true });
    const place = meant?.closest('.cms-field, .cms-part') || body.current!.querySelector<HTMLElement>('.cms-list-body');
    if (place) body.current!.scrollTop += place.getBoundingClientRect().top - body.current!.getBoundingClientRect().top - 12;
    show(at());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aim]);
  // the group that is seen at first: the one asked for, or the one whose whole list was open
  const start = useRef('');
  useEffect(() => void (start.current = first), [face.id, first]);
  useEffect(() => {
    if (isMeant) return;
    const group = body.current!.querySelector<HTMLElement>(`[data-group="${start.current}"]`);
    if (group) body.current!.scrollTop = group.offsetTop - 12;
  }, [face.id, first, open]);

  // what was chosen last is in sight again when the page is shown as on a phone, or no longer
  const picked = useRef<Group>();
  useEffect(() => {
    if (!picked.current) return;
    let timer = setTimeout(function look() {
      // (while the page still moves to its place nothing stands where it will: beside.ts)
      if (document.documentElement.classList.contains('cms-moving')) return void (timer = setTimeout(look, 60));
      reveal(picked.current!.at?.(), box.current, true);
      body.current?.querySelector(`[data-group="${picked.current!.name}"]`)?.scrollIntoView({ block: 'nearest' });
    }, 150);
    return () => clearTimeout(timer);
  }, [forms.phone]);

  const rows = useRef(new Map<string, Option[]>());
  const sought = useRef(new Map<string, string>());
  // what is gone is not to be mistaken for what comes after it: the page stays where it was, and the drawer closes
  const onDelete = () => {
    const seen = face.onDelete!();
    const from = window.scrollY;
    reveal(seen, box.current, true);
    gap.current = seen && new DOMRect(seen.x, seen.y + from - window.scrollY, seen.width, seen.height);
    onClose();
    forms.say?.('Deleted', true);
  };

  const [wide, setWide] = useState(0);
  useEffect(() => {
    const note = () => setWide(window.innerWidth);
    note();
    window.addEventListener('resize', note);
    return () => window.removeEventListener('resize', note);
  }, []);
  const choiceOf = (group: Group) => ({
    group,
    value: group.value[group.choice!.name],
    things: group.things,
    of: `${wide} ${group.choice!.name} ${group.of(group.choice!)}`, // (drawn afresh in another width: as on a phone, on a tablet that is turned)
    picture: (one?: string) => ({ looks: face.looks, ...group.picture(group.choice!, one) }),
    onPick: (one?: string) => ((picked.current = group), show(group.set({ [group.choice!.name]: one }) || group.at?.())),
  });
  const part = (group: Group) => {
    const { name, why } = parted(group.label);
    const { choice, form, value, ways, add } = group;
    // a choice with a photo to go with it: until there is one, only the way to it
    const photo = choice && form.find((f) => f.type === 'image' && !value[f.name]);
    const takePhoto = () => pick().then(([chosen]) => chosen && show(group.set({ [photo!.name]: chosen })));
    return (
      <section key={group.name} className="cms-part" data-group={group.name}>
        {(name || isMany(group)) && (
          <div className="cms-part-head">
            {name && <h3>{name}</h3>}
            {why && <Why>{why}</Why>}
            {((choice && !group.things && isLong(choice)) || isMany(group)) && (
              <button type="button" className="cms-more" onClick={() => ((start.current = group.name), setOpen([`${face.id} ${group.name}`, aim]))}>
                All
              </button>
            )}
          </div>
        )}
        {choice && (
          <Few {...choiceOf(group)} rows={rows.current} id={`${face.id} ${group.name}`}>
            {photo && (
              <button type="button" className="cms-tile cms-tile--photo" {...tip(photo.label)} tabIndex={-1} onClick={takePhoto}>
                <span className="cms-mini">
                  <PictureIcon />
                </span>
              </button>
            )}
          </Few>
        )}
        {form.length > 0 && !photo && (
          <FieldForm
            fields={form}
            value={value}
            onChange={(next) => {
              const names = Object.keys({ ...value, ...next }).filter((name) => next[name] !== value[name]);
              // another photo is a step of its own
              const isPhoto = form.some((f) => f.type === 'image' && names.includes(f.name));
              if (names.length) group.set(Object.fromEntries(names.map((name) => [name, next[name]])), isPhoto ? newStep() : `${group.name} ${names}`);
            }}
          />
        )}
        {ways && <Entries ways={isMany(group) ? ways.slice(0, FEW) : ways} add={add} />}
      </section>
    );
  };
  const back: Face['up'] = whole ? [face.title, () => setOpen([''])] : face.up;
  const { last } = face;
  return (
    <div ref={box} className="cms-drawer" data-cms-ui="" role="dialog" aria-label={face.title} tabIndex={-1} onKeyDown={(e) => e.key === 'Escape' && (whole ? setOpen(['']) : onClose())}>
      <div className="cms-drawer-head">
        {back && (
          <button type="button" className="cms-tool" {...tip(back[0])} onClick={() => ((isBack.current = !whole), back[1]())}>
            <BackIcon />
          </button>
        )}
        <h2>{(whole && parted(whole.label).name) || face.title}</h2>
        <div className="cms-drawer-actions">
          {!whole &&
            face.actions.map(([name, icon, on, off]) => (
              // (a button that is switched off while it has the focus would lose it)
              <button key={name} type="button" className="cms-tool" {...tip(name)} aria-disabled={off || undefined} onClick={() => off || show(on())}>
                {icon}
              </button>
            ))}
          {!whole && face.onDelete && (
            <button type="button" className="cms-tool" {...tip('Delete')} onClick={onDelete}>
              <TrashIcon />
            </button>
          )}
        </div>
        <button type="button" className="cms-tool" {...tip('Close')} onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <div ref={body} className="cms-drawer-body" key={whole ? 'all' : `${face.id} ${isMeant && aim.n}`}>
        <Forms.Provider value={{ ...forms, tapped, setting }}>
          {!whole ? face.groups.map(part) : whole.choice ? <Whole {...choiceOf(whole)} /> : <AllEntries group={whole} id={open} sought={sought.current} />}
        </Forms.Provider>
        {!whole && last && (
          <button type="button" className="cms-btn cms-btn--quiet" data-tip={last.off} aria-disabled={!!last.off || undefined} onClick={last.off ? undefined : last.on}>
            {last.icon} {last.name}
          </button>
        )}
      </div>
    </div>
  );
}
