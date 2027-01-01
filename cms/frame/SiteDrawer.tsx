/**
 * What the drawer holds for a page that is not a text: how a section of the homepage looks and what is in it, a card,
 * a button, an entry of the menus, the footer. Each thing has a face of its own, made from its fields in the schema,
 * and leads to the things that are in it.
 */
import React from 'react';
import { siteClasses } from '../../lib/looks.mjs';
import { parted } from '../admin/FieldForm';
import { PlusIcon } from '../admin/icons';
import { chosen } from '../admin/text/arrange';
import Drawer, { Arrow, groupsOf, inRow, type Action, type Aim, type Change, type Field, type Group } from '../admin/text/Drawer';
import { sitePicture, type Picture } from '../admin/text/pictures';
import { LOOK, VIEWS } from '../admin/util';
import { fieldsAt, valueAt } from '../shared/tagging.mjs';
import type { PageProps } from './Page';
import { bandPicture, cardPicture, figurePicture, listPicture } from './pictures';
import { around, BANDS, pathOf } from './things';

/** The settings that are those of a listing page */
const LISTINGS = Object.values(VIEWS);
const isItem = (at: string) => /\d$/.test(at);
const isMore = ({ type }: Field) => type === 'list' || type === 'object';
const isWritten = ({ type }: Field) => type === 'string' || type === 'text';
const isPictured = ({ type, plain }: Field) => type === 'select' && !plain;
/** What it shows, which comes first */
const isShown = ({ type }: Field) => type === 'image' || type === 'focus' || type === 'slugs';

/** What a thing is called: a card by its title, a section by what the schema says, a thing that is chosen by what the choice says */
export function titleOf(kind: PageProps['kind'], doc: any, at: string): string {
  if (!at) return kind === 'home' ? 'Homepage' : 'Menus and footer';
  const path = pathOf(at);
  const { field, fields } = fieldsAt(kind, path);
  const { name } = parted(field.label);
  if (!isItem(at)) return name;
  const title = valueAt(doc, path)?.[field.itemLabel];
  const options = fields?.find((f: Field) => f.name === field.itemLabel)?.options || [];
  return options.find((o: { value: string }) => o.value === title)?.label || title || `${name} ${Number(path[path.length - 1]) + 1}`;
}

/** Everything that a thing is made of: its fields, each with its place in the document */
function fieldsOf(kind: PageProps['kind'], at: string): [Field, string][] {
  return [at, ...(BANDS[at] || [])].flatMap((place): [Field, string][] => {
    const { field, fields } = fieldsAt(kind, pathOf(place));
    // (in its section, "Programs: heading" is the heading)
    if (!fields || (field?.type === 'list' && !isItem(place))) return [[{ ...field, label: field.label.replace(/^.*: (.)/, (_: string, first: string) => first.toUpperCase()) }, place]];
    return fields.map((f: Field) => [f, place ? `${place}.${f.name}` : f.name]);
  });
}

function pictureFor(page: PageProps, at: string, name: string, value?: string): Picture {
  const last = pathOf(at).pop();
  if (at === VIEWS.stories) return listPicture(page, value);
  if (name === 'figure') return figurePicture(page, Number(last), value);
  if (at.startsWith('programs.')) return cardPicture(page, Number(last), name, value);
  return bandPicture(page, String(last), name, value);
}

/** The looks of the whole site: the first of each is what it has when nothing is chosen */
function looksOf({ doc, site }: PageProps, onChange: Change): Group[] {
  const { fields } = fieldsAt('site', ['look']) as { fields: Field[] };
  const look: Record<string, any> = { ...doc.look };
  for (const { name, options } of fields) if (look[name] === options[0].value) delete look[name];
  const about = {
    value: look,
    set(changes: Record<string, any>) {
      const next = chosen({ ...look, ...changes });
      onChange(['look'], Object.keys(next).length ? next : undefined);
    },
    picture: ({ name }: Field, value?: string) => sitePicture({ ...site, look: { ...look, [name]: value } }, name),
    of: ({ name }: Field) => JSON.stringify({ ...look, [name]: '' }),
  };
  return groupsOf(fields, about).map((group) => {
    const [first, ...options] = group.choice!.options;
    return { ...group, choice: { ...group.choice!, options, automatic: first.label } };
  });
}

export type ListChange = { list: string; op: 'add' | 'remove' | 'up' | 'down'; index: number };
type Props = {
  /** `written`: the document with every address as it was typed, for the boxes */
  page: PageProps & { written: any };
  /** The place of the thing in the document, or '' for the whole of it */
  at: string;
  aim: Aim;
  /** Its element on the page */
  elementOf: (at: string) => Element | null;
  /** `setting`: the box that the cursor goes into */
  onOpen: (at: string, first?: string, setting?: string[]) => void;
  onChange: Change;
  onList: (change: ListChange) => void;
  onClose: () => void;
};
export default function SiteDrawer({ page, at, aim, elementOf, onOpen, onChange, onList, onClose }: Props) {
  const { kind, written: doc, site, tiles } = page;
  const valueOf = (place: string) => valueAt(doc, pathOf(place));
  // a card has the photo of the page it leads to, or a drawing in its place
  const isCard = isItem(at) && around(at) === 'look.programs';
  const without = !isCard ? [] : tiles[valueOf(at).href]?.photo ? ['icon'] : ['focus', 'zoom'];
  const all = fieldsOf(kind, at).filter(([{ name }]) => !without.includes(name) && (at || (name !== 'look' && !LISTINGS.includes(name))));
  const places = Object.fromEntries(all.map(([{ name }, place]) => [name, place]));

  const about = {
    value: Object.fromEntries(all.map(([{ name }, place]) => [name, valueOf(place)])),
    set: (changes: Record<string, any>, step?: string) => Object.entries(changes).forEach(([name, value]) => onChange(pathOf(places[name]), value, step)),
    picture: ({ name }: Field, value?: string) => pictureFor(page, at, name, value),
    of: ({ name }: Field) => JSON.stringify([at, site.look, { ...about.value, [name]: '' }]),
  };
  const group = (name: string, more: Partial<Group>): Group[] => [{ ...about, name, label: '', form: [], ...more }];
  const form = (name: string, fields: Field[]) => (fields.length ? group(name, { form: fields }) : []);
  const way = (place: string): [string, () => void] => [titleOf(kind, doc, place), () => onOpen(place)];
  const add = (list: string, index: number) => () => {
    onList({ list, op: 'add', index });
    const { fields } = fieldsAt(kind, pathOf(list));
    onOpen(`${list}.${index + 1}`, '', [(fields.find(isWritten) || fields[0]).name]);
  };
  const title = titleOf(kind, doc, at);
  const entries = ([field, place]: [Field, string]) => {
    const items: any[] = valueOf(place) || [];
    const wordsOf = (item: any) => Object.values(item || {}).filter((one) => typeof one === 'string').join('\n');
    return group(field.name, { label: field.label === title ? '' : field.label, ways: items.map((item, i) => [...way(`${place}.${i}`), wordsOf(item)]), add: add(place, items.length - 1) });
  };

  const plain = all.flatMap(([field]) => (isMore(field) ? [] : [field]));
  // (a list that is there to put something right comes last: nobody has to fill it in)
  const [more, late] = [false, true].map((isLate) => all.filter(([field]) => isMore(field) && !!field.late === isLate));
  const said = plain.flatMap((field) => (isWritten(field) && about.value[field.name]) || []);
  const seen = [...form('photo', plain.filter(isShown)), ...groupsOf(plain.filter(isPictured), about).map((choice) => ({ ...choice, words: [title, ...said] }))];
  const words = form('words', plain.filter((f) => !isPictured(f) && !isShown(f)));
  // a section is what one sees of it, an entry of a menu or a button is what it says
  const isWords = isItem(at) && !seen.length;
  const groups = () => (isWords ? [...words, ...more.flatMap(entries)] : [...seen, ...more.flatMap(entries), ...words, ...late.flatMap(entries)]);
  const whole = () => {
    if (kind === 'home') return group('ways', { ways: Object.keys(BANDS).map(way) });
    // the entries of the menu are here at once: they are what most come for
    const [lists, parts] = [more.filter(([{ type }]) => type === 'list'), more.filter(([{ type }]) => type !== 'list')];
    return [...lists.flatMap(entries), ...group('ways', { ways: parts.map(([, place]) => way(place)) }), ...words];
  };

  const actions = (): Action[] => {
    const [list, index] = [at.replace(/\.\d+$/, ''), Number(pathOf(at).pop())];
    const isRow = inRow(elementOf(at));
    const change = (op: ListChange['op'], next: string) => () => {
      onList({ list, op, index });
      onOpen(next);
    };
    return [
      ['Move earlier', <Arrow by={-1} isRow={isRow} />, change('up', `${list}.${index - 1}`), index === 0],
      ['Move later', <Arrow by={1} isRow={isRow} />, change('down', `${list}.${index + 1}`), index === valueOf(list).length - 1],
      ['Add another', <PlusIcon />, add(list, index)],
    ];
  };
  const face = {
    id: `thing:${at}`,
    title,
    up: at && at !== LOOK && !LISTINGS.includes(at) ? way(around(at)) : undefined,
    at: () => elementOf(at)?.getBoundingClientRect(),
    groups: at === LOOK ? looksOf(page, onChange) : at ? groups() : whole(),
    actions: isItem(at) ? actions() : [],
    onDelete: isItem(at) ? () => onList({ list: at.replace(/\.\d+$/, ''), op: 'remove', index: Number(pathOf(at).pop()) }) : undefined,
    looks: siteClasses(site.look),
    words: isWords,
  };
  return <Drawer face={face} aim={aim} onClose={onClose} />;
}
