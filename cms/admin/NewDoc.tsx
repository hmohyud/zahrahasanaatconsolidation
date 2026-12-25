/** A new page or story: what it begins with, and the window in which it gets its title and its photos */
import React, { useState } from 'react';
import type { Kind } from '../backend/types';
import { STORY_PREFIX } from '../shared/schema.mjs';
import { slugProblem } from '../shared/validate.mjs';
import { Dialog, Wrong } from './Dialog';
import { CloseIcon, PictureIcon, PlusIcon } from './icons';
import Pictures, { FileButton, useUploads } from './Pictures';
import { tip } from './Tip';
import { docIdFor, imageSrc, slugify } from './util';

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
 * The name a new page or story gets on the website (name.html): from its title, with a number where that is taken or has
 * no letters for one. Pages and stories share one set of names: two under one name would leave only one of them on the
 * website, without any error.
 */
export function freeName(kind: 'page' | 'story', title: string, taken: string[]): string {
  const words = slugify(title);
  const start = kind === 'story' ? STORY_PREFIX : !words || words.startsWith(STORY_PREFIX) ? 'page-' : '';
  for (let n = 1; ; n++) {
    const name = start + [words, words && n === 1 ? '' : n].filter(Boolean).join('-');
    if (!slugProblem(name, kind) && !taken.includes(docIdFor('page', name)) && !taken.includes(docIdFor('story', name))) return name;
  }
}

type Props = { kind: 'page' | 'story'; onCreate: (title: string, photos: string[]) => void; onClose: () => void };
export default function NewDoc({ kind, onCreate, onClose }: Props) {
  const [title, setTitle] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [isChoosing, setIsChoosing] = useState(false);
  const add = (paths: string[]) => setPhotos((now) => [...now, ...paths.filter((path) => !now.includes(path))]);
  const { busy, error, upload, dropping } = useUploads(true, (added) => add(added.map(({ path }) => path)));
  const canCreate = !!title.trim() && !busy;
  return (
    <>
      <Dialog title={`New ${kind}`} onClose={onClose}>
        <form onSubmit={(e) => (e.preventDefault(), canCreate && onCreate(title.trim(), photos))} {...dropping}>
          <input className="cms-input cms-input--title" autoFocus dir="auto" aria-label="Title" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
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
          <button type="submit" className="cms-btn cms-btn--primary" disabled={!canCreate}>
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
