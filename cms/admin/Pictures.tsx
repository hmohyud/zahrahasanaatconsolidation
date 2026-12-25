/** Pictures to choose from: new ones from this computer, and those the website has. With `many`, several at once, in the order they are taken */
import React, { useMemo, useRef, useState } from 'react';
import { useCms } from './context';
import { Dialog, saying, Wrong, type Said } from './Dialog';
import { PlusIcon } from './icons';
import { tip, Why } from './Tip';
import { IMAGE_ACCEPT, imageSrc, pendingMedia, prepareImage } from './util';

/** `url`: an address that works now, for one the website does not have yet */
export type Picked = { path: string; url?: string };
const PAGE = 60;
const HEK = `${process.env.NEXT_PUBLIC_BASE_PATH || ''}/cms-data/hek/site/`;
const nameOf = (path: string) => path.split('/').pop() || path;

/** New pictures from this computer or phone, one after the other. `dropping`: what an element needs to take them when they are dropped on it */
export function useUploads(many: boolean, onAdded: (added: Picked[]) => void) {
  const { backend, site, addUploaded } = useCms();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState<Said | null>(null);
  async function upload(list?: FileList | null) {
    const chosen = Array.from(list || []).slice(0, many ? 30 : 1);
    if (!chosen.length) return;
    setError(null);
    const added: Picked[] = [];
    try {
      for (const [i, file] of chosen.entries()) {
        setBusy(chosen.length > 1 ? `Uploading ${i + 1} of ${chosen.length}…` : 'Uploading…');
        const { path, url } = await backend.uploadImage(site, await prepareImage(file));
        pendingMedia()[path] = url;
        // (a Humrahe Khair page calls an uploaded picture something else than the store does)
        const used = site === 'hek' ? path.replace('assets/uploads/cms/', 'images/cms/') : `/${path}`;
        addUploaded(used);
        added.push({ path: used, url });
      }
    } catch (e) {
      setError(saying(e));
    }
    setBusy('');
    if (added.length) onAdded(added);
  }
  const dropping = {
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDrop(e: React.DragEvent) {
      e.preventDefault();
      upload(e.dataTransfer.files);
    },
  };
  return { busy, error, upload, dropping };
}

/** Asks this computer or phone for pictures. While they are on their way (`busy`) it says so */
export function FileButton({ many, busy, onFiles, className = '', children }: { many?: boolean; busy: string; onFiles: (files: FileList | null) => void; className?: string; children: React.ReactNode }) {
  const files = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={files} type="file" accept={IMAGE_ACCEPT} multiple={many} hidden onChange={(e) => (onFiles(e.target.files), (e.target.value = ''))} />
      <button type="button" className={`cms-btn ${className}`} disabled={!!busy} onClick={() => files.current!.click()}>
        {busy || children}
      </button>
    </>
  );
}

export default function Pictures({ many = false, onPick, onClose }: { many?: boolean; onPick: (pictures: Picked[]) => void; onClose: () => void }) {
  const { site, media, uploaded } = useCms();
  const [search, setSearch] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [taken, setTaken] = useState<string[]>([]);
  const { busy, error, upload, dropping } = useUploads(many, (added) => (many ? setTaken((now) => [...now, ...added.map(({ path }) => path)]) : onPick(added)));

  const srcOf = (path: string) => (site === 'hek' ? pendingMedia()[path.replace('images/cms/', 'assets/uploads/cms/')] || HEK + path : imageSrc(path));
  const all = useMemo(() => [...new Set([...uploaded, ...media.map(({ path }) => path)])], [uploaded, media]);
  const words = search.trim().toLowerCase();
  const found = words ? all.filter((path) => path.toLowerCase().includes(words)) : all;
  const take = (path: string) => (many ? setTaken((now) => (now.includes(path) ? now.filter((p) => p !== path) : [...now, path])) : onPick([{ path }]));

  return (
    <Dialog title={many ? 'Pictures' : 'Picture'} onClose={onClose} kind="wide">
      <div className="cms-pictures" {...dropping}>
        <div className="cms-row">
          <FileButton many={many} busy={busy} onFiles={upload}>
            Upload
          </FileButton>
          <Why>From this computer or phone. You can also drop pictures here. They are made smaller for the web.</Why>
          <input className="cms-input" type="search" placeholder="Search" aria-label="Search" value={search} onChange={(e) => (setSearch(e.target.value), setShown(PAGE))} />
        </div>
        <Wrong said={error} />
        <div className="cms-media">
          {found.slice(0, shown).map((path) => {
            const nth = taken.indexOf(path) + 1;
            return (
              <button type="button" key={path} aria-pressed={many ? nth > 0 : undefined} {...tip(nameOf(path))} onClick={() => take(path)}>
                <img src={srcOf(path)} alt="" loading="lazy" />
                {nth > 0 && <b>{nth}</b>}
              </button>
            );
          })}
          {found.length > shown && (
            <button type="button" className="cms-media-more" {...tip(`Show more (${found.length - shown})`)} onClick={() => setShown(shown + 2 * PAGE)}>
              <PlusIcon />
            </button>
          )}
        </div>
        {!found.length && <p className="cms-hint">Nothing found</p>}
        {many && (
          <div className="cms-row cms-dialog-foot">
            <button type="button" className="cms-btn cms-btn--primary" disabled={!taken.length || !!busy} onClick={() => onPick(taken.map((path) => ({ path })))}>
              {taken.length ? `Add ${taken.length}` : 'Add'}
            </button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
