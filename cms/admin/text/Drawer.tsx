/**
 * The drawer with everything that can be said about one thing on the page, opened with its cog or with a "+": how it
 * looks, in pictures, what is to be filled in, and what can be done with it. Where it stands says beside.ts, what is
 * in it PageDrawer.tsx and cms/frame/SiteDrawer.tsx. What is chosen is seen on the page at once.
 */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { WORDS_BESIDE } from '../../../lib/looks.mjs';
import { FieldForm, Forms, isFrom, parted } from '../FieldForm';
import { BackIcon, ChevronDownIcon, CloseIcon, PictureIcon, PlusIcon } from '../icons';
import { tip, Why } from '../Tip';
import { FINGER, is, isCalm, useBeside } from './beside';
import type { Picture } from './pictures';
import { found, suited } from './suits';
import Tiles, { NOTHING, telling, type Option } from './Tiles';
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
  /** The things that are in it, each with a face of its own */
  ways?: [title: string, open: () => void][];
  /** Another one of them */
  add?: () => void;
  /** The words that a long choice is about. What suits them is offered, but for what is `used` nearby, and the rest is behind "All" */
  words?: string[];
  used?: string[];
  /** The pictures are things to add, and not choices */
  things?: boolean;
};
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
  const first = PHOTO.includes(plain[0]?.type) ? plain.filter((f) => PHOTO.includes(f.type)) : plain.filter((f) => f.type === 'list');
  const choices = fields.filter((f) => f.type === 'select').map((choice): Group => ({ ...about, name: choice.name, label: choice.label, form: [], choice }));
  return [...group('first', first), ...choices, ...group('more', plain.filter((f) => !first.includes(f)))];
}

/** So many pictures of a long choice are offered at first */
const FEW = 6;
/** Is it one? (the drawings for a section are large) */
const isLong = ({ name, options }: Field) => options.length > (name === 'art' ? FEW : 12);

/** Moves the page, if it must, so that something is seen between the site's bar and the drawer */
function reveal(box: Seen, drawer: HTMLElement, isBeside: boolean) {
  if (!box || !box.height) return;
  const [from, to] = isBeside ? [0, window.innerHeight] : [document.querySelector('.site-header')?.getBoundingClientRect().bottom || 0, drawer.getBoundingClientRect().top];
  const seen = Math.min(box.bottom, to) - Math.max(box.top, from);
  if (seen >= Math.min(box.height, (to - from) * 0.9)) return;
  window.scrollBy({ top: box.top - from - Math.max(0, to - from - box.height) / 2, behavior: isCalm() ? 'auto' : 'smooth' });
}

/** The box or the button for one setting: a field or a choice by its name, and an entry of a list by its number */
function controlOf(body: HTMLElement, first: string, setting: Path): HTMLElement | null {
  let place = (first && body.querySelector(`[data-group="${first}"]`)) || body;
  for (const key of setting) place = (typeof key === 'number' ? place.querySelectorAll('.cms-list-item')[key] : place.querySelector(`[data-field~="${key}"], [data-group="${key}"]`)) || place;
  const kinds = ['[aria-checked="true"]', 'input, textarea, select', 'button:not(.cms-why, .cms-more)'];
  return kinds.map((kind) => place.querySelector<HTMLElement>(kind)).find(Boolean) || null;
}

/** The first ones of a long choice: automatic, nothing, the present one, and what suits the place best */
function Few({ group, kept, ...tiles }: { group: Group; kept: string[] } & Omit<React.ComponentProps<typeof Tiles>, 'parts' | 'choice'>) {
  const choice = group.choice!;
  const { value, of, picture, things } = tiles;
  const shown = useMemo((): (Option | null)[] => {
    const options: Option[] = choice.options;
    if (things) return options;
    if (!isLong(choice)) return [null, ...telling(options, picture, value)];
    const names = new Set([NOTHING, ...(value && !kept.slice(0, FEW - 3).includes(value) ? [value] : []), ...kept].slice(0, FEW));
    return [null, ...telling([...names].flatMap((name) => options.find((o) => o.value === name) || []), picture, value).slice(0, FEW - 1)];
    // (`of` says what the pictures depend on)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [choice.options, value, of, kept, things]);
  return <Tiles {...tiles} choice={choice} parts={[['', shown]]} />;
}

/** All of them, with a box to look for one. The drawings for a section are patterns in its ground, or single pieces that the words make room for */
function Whole({ group, ...tiles }: { group: Group } & Omit<React.ComponentProps<typeof Tiles>, 'parts' | 'choice'>) {
  const [words, setWords] = useState('');
  const options: Option[] = group.choice!.options;
  const isPiece = ({ value, label }: Option) => value in WORDS_BESIDE || label.includes(', ');
  const pieces = group.name === 'art' ? options.filter(isPiece) : [];
  const all: [string, (Option | null)[]][] = pieces.length
    ? [
        ['In the ground', [null, ...options.filter((o) => !isPiece(o))]],
        ['Single pieces', pieces],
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

export default function Drawer({ face, aim, onClose }: { face: Face; aim: Aim; onClose: () => void }) {
  const { first, setting } = aim;
  const tapped = aim.tapped ? aim.tapped.getAttribute('src') || aim.tapped.textContent! : '';
  const isMeant = !!(tapped || setting);
  const at = () => (aim.tapped?.isConnected ? aim.tapped.getBoundingClientRect() : face.at());
  const box = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const forms = React.useContext(Forms);
  const { pick } = forms;
  const isBeside = useBeside(box, at);
  const show = (seen: Seen) => reveal(seen, box.current!, isBeside);
  const [open, setOpen] = useState('');
  const whole = face.groups.find(({ name }) => `${face.id} ${name}` === open);

  // whoever is not writing goes on in here; and the keyboard on a screen makes room for it
  useLayoutEffect(() => {
    const now = document.activeElement;
    const words = !is(FINGER) && face.words && body.current!.querySelector<HTMLInputElement>('.cms-field input, textarea');
    if (!now?.closest('.cms-typing') && (is(FINGER) || !now?.closest('.cms-text'))) (words || box.current!).focus({ preventScroll: true });
    if (words && words === document.activeElement) words.select();
    show(at());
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

  // what is offered for a place stays as it is while the drawer is open
  const offers = useRef(new Map<string, string[]>());
  const kept = ({ name, choice, words = [''], used }: Group) => {
    const key = `${face.id} ${name}`;
    if (!offers.current.has(key)) offers.current.set(key, suited(choice!.options, words, used));
    return offers.current.get(key)!;
  };

  const choiceOf = (group: Group) => ({
    group,
    value: group.value[group.choice!.name],
    things: group.things,
    of: `${group.choice!.name} ${group.of(group.choice!)}`,
    picture: (one?: string) => ({ looks: face.looks, ...group.picture(group.choice!, one) }),
    onPick: (one?: string) => show(group.set({ [group.choice!.name]: one }) || group.at?.()),
  });
  const part = (group: Group) => {
    const { name, why } = parted(group.label);
    const { choice, form, value, ways, add } = group;
    // a choice with a photo to go with it: until there is one, only the way to it
    const photo = choice && form.find((f) => f.type === 'image' && !value[f.name]);
    const takePhoto = () => pick().then(([chosen]) => chosen && show(group.set({ [photo!.name]: chosen })));
    return (
      <section key={group.name} className="cms-part" data-group={group.name}>
        {name && (
          <div className="cms-part-head">
            <h3>{name}</h3>
            {why && <Why>{why}</Why>}
            {choice && !group.things && isLong(choice) && (
              <button type="button" className="cms-more" onClick={() => ((start.current = group.name), setOpen(`${face.id} ${group.name}`))}>
                All
              </button>
            )}
          </div>
        )}
        {choice && (
          <Few {...choiceOf(group)} kept={kept(group)}>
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
              for (const { name } of form) if (next[name] !== value[name]) group.set({ [name]: next[name] }, `${group.name} ${name}`);
            }}
          />
        )}
        {ways && (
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
        )}
      </section>
    );
  };
  const back: Face['up'] = whole ? [face.title, () => setOpen('')] : face.up;
  const { last } = face;
  return (
    <div ref={box} className="cms-drawer" data-cms-ui="" role="dialog" aria-label={face.title} tabIndex={-1} onKeyDown={(e) => e.key === 'Escape' && (whole ? setOpen('') : onClose())}>
      <div className="cms-drawer-head">
        {back && (
          <button type="button" className="cms-tool" {...tip(back[0])} onClick={back[1]}>
            <BackIcon />
          </button>
        )}
        <h2>{whole ? parted(whole.label).name : face.title}</h2>
        <div className="cms-drawer-actions">
          {!whole &&
            face.actions.map(([name, icon, on, off]) => (
              // (a button that is switched off while it has the focus would lose it)
              <button key={name} type="button" className="cms-tool" {...tip(name)} aria-disabled={off || undefined} onClick={() => off || show(on())}>
                {icon}
              </button>
            ))}
        </div>
        <button type="button" className="cms-tool" {...tip('Close')} onClick={onClose}>
          <CloseIcon />
        </button>
      </div>
      <div ref={body} className="cms-drawer-body" key={open ? 'all' : `${face.id} ${isMeant && aim.n}`}>
        <Forms.Provider value={{ ...forms, tapped, setting }}>{whole ? <Whole {...choiceOf(whole)} /> : face.groups.map(part)}</Forms.Provider>
        {!whole && last && (
          <button type="button" className="cms-btn cms-btn--quiet" data-tip={last.off} aria-disabled={!!last.off || undefined} onClick={last.off ? undefined : last.on}>
            {last.icon} {last.name}
          </button>
        )}
      </div>
    </div>
  );
}
