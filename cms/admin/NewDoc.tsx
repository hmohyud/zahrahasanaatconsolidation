/** A new page or story: what it begins with, and the window in which it gets its title and its photos */
import React, { useState } from 'react';
import type { Kind } from '../backend/types';
import { slugProblem } from '../shared/validate.mjs';
import { whyOf } from '../shared/why.mjs';
import { Dialog, Wrong } from './Dialog';
import { CloseIcon, PictureIcon, PlusIcon } from './icons';
import Pictures, { FileButton, useUploads } from './Pictures';
import { tip, Why } from './Tip';
import { BaselineEntry, docIdFor, imageSrc, slugify } from './util';

const NOTHING = [{ type: 'text', text: '' }];
const photo = (url: string) => ({ type: 'p', children: [{ type: 'img', url, caption: null, children: NOTHING }] });
const gallery = (urls: string[]) => ({ type: 'mdxJsxFlowElement', name: 'Gallery', children: NOTHING, props: { children: { type: 'root', children: urls.map(photo) } } });

/** A page before anything is written on it. The first of its photos stands at its top, the others in the text */
export function blank(kind: Kind, title: string, [first, ...others]: string[] = []): any {
  if (kind !== 'page' && kind !== 'story') return {};
  return {
    title,
    ...(kind === 'story' && { eyebrow: 'Story', date: new Date().toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) }),
    ...(first && { heroImage: first }),
    body: { type: 'root', children: others.length ? [gallery(others)] : [] },
  };
}

/**
 * Why a new page or story cannot be created under this name, or null when it
 * can. Pages and stories share one set of web addresses (name.html), so a name
 * is taken if EITHER kind already has it: two documents at one address would
 * leave only one of them on the website, without any error.
 */
export function newDocProblem(kind: 'page' | 'story', title: string, name: string, taken: string[]): string | null {
  if (!title.trim()) return 'Give it a title';
  const refused = slugProblem(name, kind);
  if (refused) return refused;
  return taken.includes(docIdFor('page', name)) || taken.includes(docIdFor('story', name)) ? 'That web address is already used' : null;
}

type Props = { kind: 'page' | 'story'; taken: string[]; onCreate: (entry: BaselineEntry, photos: string[]) => void; onClose: () => void };
export default function NewDoc({ kind, taken, onCreate, onClose }: Props) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState<string | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [isChoosing, setIsChoosing] = useState(false);
  const add = (paths: string[]) => setPhotos((now) => [...now, ...paths.filter((path) => !now.includes(path))]);
  const { busy, error, upload, dropping } = useUploads(true, (added) => add(added.map(({ path }) => path)));
  const name = slug ?? (title.trim() ? `${kind === 'story' ? 'story-' : ''}${slugify(title)}` : '');
  const problem = newDocProblem(kind, title, name, taken);
  const create = () => problem || busy || onCreate({ id: docIdFor(kind, name), kind, title: title.trim() }, photos);
  return (
    <>
      <Dialog title={`New ${kind}`} onClose={onClose}>
        <form onSubmit={(e) => (e.preventDefault(), create())} {...dropping}>
          <input className="cms-input cms-input--title" autoFocus aria-label="Title" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
          {/* as they will stand: the first over everything, the others in a row */}
          {photos.length > 0 && (
            <div className="cms-new-photos">
              {photos.map((path) => (
                <button type="button" key={path} {...tip('Leave it out')} onClick={() => setPhotos(photos.filter((other) => other !== path))}>
                  <img src={imageSrc(path)} alt="" />
                  <CloseIcon />
                </button>
              ))}
            </div>
          )}
          <div className="cms-row">
            <FileButton many busy={busy} onFiles={upload}>
              <PlusIcon /> Photos
            </FileButton>
            <button type="button" className="cms-btn cms-btn--icon cms-btn--ghost" {...tip('Photos of the website')} onClick={() => setIsChoosing(true)}>
              <PictureIcon />
            </button>
          </div>
          <Wrong said={error} />
          <div className="cms-address" style={{ visibility: name || slug !== null ? undefined : 'hidden' }}>
            <input className="cms-input" aria-label="Web address" size={Math.max(name.length, 10)} value={name} spellCheck={false} onChange={(e) => setSlug(e.target.value)} />
            .html <Why>The web address. It cannot be changed later, because other pages link to it.</Why>
          </div>
          {title && problem && <Wrong said={{ words: problem, why: whyOf(problem) }} />}
          <button type="submit" className="cms-btn cms-btn--primary" disabled={!!problem || !!busy}>
            Create
          </button>
        </form>
      </Dialog>
      {isChoosing && (
        <Pictures
          many
          onClose={() => setIsChoosing(false)}
          onPick={(chosen) => {
            add(chosen.map(({ path }) => path));
            setIsChoosing(false);
          }}
        />
      )}
    </>
  );
}
