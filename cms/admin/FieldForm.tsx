/**
 * Builds the editing form for a document straight from its description in
 * cms/shared/schema.mjs, so the form, the save check and the publish check
 * always agree on what a document may contain.
 */
import React, { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Backend, SiteId } from '../backend/types';
import { urlProblem } from '../shared/urls.mjs';
import { BaselineEntry, IMAGE_ACCEPT, MediaEntry, imageSrc, pendingMedia, prepareImage, slugOf } from './util';
import RichText from './RichText';

export type CmsContextValue = {
  backend: Backend;
  site: SiteId;
  me: string; // the signed-in person's address
  role: 'owner' | 'editor';
  solo?: boolean; // TEMPORARY, for testing: may approve their own changes
  index: BaselineEntry[]; // every page and story, for link suggestions
  media: MediaEntry[]; // pictures already on the website
  uploaded: string[]; // pictures uploaded during this session
  barSlot?: HTMLElement | null; // where the open page puts its tools: the one bar at the top
  addUploaded: (path: string) => void;
  /** The newest published menus/footer and homepage, so every page is drawn with the current ones. */
  shared?: { site: any | null; home: any | null };
  /**
   * Set only inside the page frame, which has no sign-in of its own: choosing or
   * uploading a picture is handed to the editor window, and this resolves to
   * the chosen picture (or null if the person closed the chooser).
   */
  pickImage?: () => Promise<string | null>;
};
export const CmsContext = createContext<CmsContextValue | null>(null);
export const useCms = () => {
  const ctx = useContext(CmsContext);
  if (!ctx) throw new Error('Editor context is missing');
  return ctx;
};

type FieldDef = { type: string; name: string; label: string; [k: string]: any };

/* ----------------------------------------------------------------- dialog */

export function Dialog({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="cms-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`cms-dialog${wide ? ' cms-dialog--wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="cms-dialog-head">
          <strong>{title}</strong>
          <button type="button" className="cms-btn cms-btn--quiet" onClick={onClose} aria-label="Close">
            Close
          </button>
        </div>
        <div className="cms-dialog-body">{children}</div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------- image picker */

/** Asks the editor window to show the picture chooser (used inside the page frame). */
function RemotePicker({ pick, onPick, onClose }: { pick: () => Promise<string | null>; onPick: (path: string) => void; onClose: () => void }) {
  useEffect(() => {
    let live = true;
    pick().then(
      (path) => {
        if (!live) return;
        if (path) onPick(path);
        else onClose();
      },
      () => live && onClose(),
    );
    return () => {
      live = false;
    };
    // asked once, when the chooser is opened
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

export function MediaPicker({ onPick, onClose }: { onPick: (path: string) => void; onClose: () => void }) {
  const { pickImage } = useCms();
  return pickImage ? <RemotePicker pick={pickImage} onPick={onPick} onClose={onClose} /> : <LocalMediaPicker onPick={onPick} onClose={onClose} />;
}

function LocalMediaPicker({ onPick, onClose }: { onPick: (path: string) => void; onClose: () => void }) {
  const { backend, site, media, uploaded, addUploaded } = useCms();
  const [filter, setFilter] = useState('');
  const [shown, setShown] = useState(48);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const library = useMemo(() => {
    const all = [...uploaded.map((path) => ({ path, bytes: 0 })), ...media];
    const q = filter.trim().toLowerCase();
    return q ? all.filter((m) => m.path.toLowerCase().includes(q)) : all;
  }, [media, uploaded, filter]);

  async function upload(file?: File | null) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const prepared = await prepareImage(file);
      const result = await backend.uploadImage(site, prepared);
      pendingMedia()[result.path] = result.url;
      addUploaded(`/${result.path}`);
      onPick(`/${result.path}`);
    } catch (e: any) {
      setError(e?.message || 'The picture could not be uploaded.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title="Choose a picture" onClose={onClose} wide>
      <div
        className="cms-drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          upload(e.dataTransfer.files && e.dataTransfer.files[0]);
        }}
      >
        <input ref={input} type="file" accept={IMAGE_ACCEPT} hidden onChange={(e) => upload(e.target.files && e.target.files[0])} />
        <button type="button" className="cms-btn cms-btn--primary" disabled={busy} onClick={() => input.current && input.current.click()}>
          {busy ? 'Uploading…' : 'Upload a new picture'}
        </button>
        <span className="cms-hint">or drop one here. It is resized for the web automatically.</span>
      </div>
      {error && <p className="cms-error">{error}</p>}
      <input className="cms-input" placeholder="Search pictures already on the site" value={filter} onChange={(e) => { setFilter(e.target.value); setShown(48); }} />
      <div className="cms-media-grid">
        {library.slice(0, shown).map((m) => (
          <button type="button" key={m.path} className="cms-media-item" title={m.path} onClick={() => onPick(m.path)}>
            <img src={imageSrc(m.path)} alt="" loading="lazy" />
            <span>{m.path.split('/').pop()}</span>
          </button>
        ))}
      </div>
      {library.length > shown && (
        <button type="button" className="cms-btn" onClick={() => setShown(shown + 96)}>
          Show more ({library.length - shown} left)
        </button>
      )}
      {library.length === 0 && <p className="cms-hint">No pictures match.</p>}
    </Dialog>
  );
}

function ImageField({ value, onChange }: { value?: string; onChange: (v?: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="cms-image-field">
      {value ? <img src={imageSrc(value)} alt="" /> : <div className="cms-image-empty">No picture</div>}
      <div className="cms-row">
        <button type="button" className="cms-btn" onClick={() => setOpen(true)}>
          {value ? 'Change' : 'Choose'}
        </button>
        {value && (
          <button type="button" className="cms-btn cms-btn--quiet" onClick={() => onChange(undefined)}>
            Remove
          </button>
        )}
      </div>
      {open && (
        <MediaPicker
          onClose={() => setOpen(false)}
          onPick={(path) => {
            onChange(path);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}

/* ----------------------------------------------------------------- fields */

function UrlInput({ kind, value, onChange, id }: { kind: 'link' | 'video' | 'iframe'; value?: string; onChange: (v?: string) => void; id: string }) {
  const { index } = useCms();
  const problem = value ? urlProblem(value, kind) : null;
  const listId = `${id}-pages`;
  return (
    <>
      <input
        id={id}
        className={`cms-input${problem ? ' cms-input--bad' : ''}`}
        value={value || ''}
        list={kind === 'link' ? listId : undefined}
        // what the checks accept (cms/shared/urls.mjs): a video is a file of this site; a frame is one YouTube video or one of the charity's own sites
        placeholder={kind === 'link' ? 'https://…  or a page, e.g. education.html' : kind === 'video' ? 'A video file of this site, e.g. assets/video/name.mp4' : 'https://www.youtube.com/embed/…  or a page on apply. or contribute.zahrahasanaat.org'}
        onChange={(e) => onChange(e.target.value.trim() || undefined)}
        spellCheck={false}
      />
      {kind === 'link' && (
        <datalist id={listId}>
          {index.map((d) => (
            <option key={d.id} value={`${slugOf(d.id)}.html`}>
              {d.title}
            </option>
          ))}
        </datalist>
      )}
      {problem && <span className="cms-error">This link {problem}.</span>}
    </>
  );
}

function ListInput({ value, onChange, placeholder }: { value?: string[]; onChange: (v?: string[]) => void; placeholder: string }) {
  const [text, setText] = useState('');
  const items = value || [];
  const add = () => {
    const t = text.trim();
    if (t && !items.includes(t)) onChange([...items, t]);
    setText('');
  };
  return (
    <div className="cms-chips">
      {items.map((t, i) => (
        <span className="cms-chip" key={`${t}-${i}`}>
          {t}
          <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(items.filter((_, j) => j !== i).length ? items.filter((_, j) => j !== i) : undefined)}>
            ×
          </button>
        </span>
      ))}
      <input
        className="cms-input cms-input--inline"
        value={text}
        placeholder={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            add();
          }
        }}
        onBlur={add}
      />
    </div>
  );
}

function ItemList({ field, value, onChange }: { field: FieldDef; value?: any[]; onChange: (v?: any[]) => void }) {
  const items = value || [];
  const [open, setOpen] = useState<number | null>(null);
  const move = (i: number, by: number) => {
    const next = items.slice();
    const [it] = next.splice(i, 1);
    next.splice(i + by, 0, it);
    onChange(next);
    setOpen(null);
  };
  return (
    <div className="cms-list">
      {items.map((item, i) => {
        const label = (field.itemLabel && item && item[field.itemLabel]) || `Item ${i + 1}`;
        return (
          <div className="cms-list-item" key={i}>
            <div className="cms-list-head">
              <button type="button" className="cms-list-toggle" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}>
                <span className="cms-caret">{open === i ? '▾' : '▸'}</span> {String(label).slice(0, 70)}
              </button>
              <button type="button" className="cms-icon" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                ↑
              </button>
              <button type="button" className="cms-icon" disabled={i === items.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
                ↓
              </button>
              <button
                type="button"
                className="cms-icon"
                aria-label="Remove"
                onClick={() => {
                  const next = items.filter((_, j) => j !== i);
                  onChange(next.length ? next : undefined);
                  setOpen(null);
                }}
              >
                ×
              </button>
            </div>
            {open === i && (
              <div className="cms-list-body">
                <FieldForm fields={field.fields} value={item || {}} onChange={(v) => onChange(items.map((x, j) => (j === i ? v : x)))} />
              </div>
            )}
          </div>
        );
      })}
      <button
        type="button"
        className="cms-btn"
        onClick={() => {
          onChange([...items, {}]);
          setOpen(items.length);
        }}
      >
        + Add
      </button>
    </div>
  );
}

function Group({ field, value, onChange }: { field: FieldDef; value: any; onChange: (v: any) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="cms-group">
      <button type="button" className="cms-group-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="cms-caret">{open ? '▾' : '▸'}</span> {field.label}
      </button>
      {open && (
        <div className="cms-group-body">
          <FieldForm fields={field.fields} value={value || {}} onChange={onChange} />
        </div>
      )}
    </div>
  );
}

function Field({ field, value, onChange }: { field: FieldDef; value: any; onChange: (v: any) => void }) {
  const id = useId();
  const { index } = useCms();
  let control: React.ReactNode;
  switch (field.type) {
    case 'string':
      control = <input id={id} className="cms-input" value={value ?? ''} onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)} />;
      break;
    case 'text':
      control = (
        <textarea
          id={id}
          className="cms-input"
          rows={Math.min(8, Math.max(2, String(value ?? '').split('\n').length + Math.floor(String(value ?? '').length / 70)))}
          value={value ?? ''}
          onChange={(e) => onChange(e.target.value === '' ? undefined : e.target.value)}
        />
      );
      break;
    case 'focus':
      control = <input id={id} className="cms-input" value={value ?? ''} placeholder="50% 30%" onChange={(e) => onChange(e.target.value.trim() || undefined)} />;
      break;
    case 'link':
    case 'video':
    case 'iframe':
      control = <UrlInput id={id} kind={field.type} value={value} onChange={onChange} />;
      break;
    case 'image':
      control = <ImageField value={value} onChange={onChange} />;
      break;
    case 'select':
      control = (
        <select id={id} className="cms-input" value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
          <option value="">(default)</option>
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
        <label className="cms-check">
          <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked ? true : undefined)} /> {field.label}
        </label>
      );
    case 'number':
      control = (
        <input
          id={id}
          className="cms-input cms-input--short"
          type="number"
          value={value ?? ''}
          min={field.min}
          max={field.max}
          onChange={(e) => onChange(e.target.value === '' || Number.isNaN(Number(e.target.value)) ? undefined : Number(e.target.value))}
        />
      );
      break;
    case 'tags':
      control = <ListInput value={value} onChange={onChange} placeholder="Type and press Enter" />;
      break;
    case 'slugs':
      control = (
        <>
          <ListInput value={value} onChange={onChange} placeholder="Story file name, then Enter" />
          <span className="cms-hint">
            Stories on the site:{' '}
            {index
              .filter((d) => d.kind === 'story')
              .slice(0, 400)
              .map((d) => slugOf(d.id))
              .filter((s) => !(value || []).includes(s))
              .slice(0, 6)
              .join(', ')}
            …
          </span>
        </>
      );
      break;
    case 'object':
      return <Group field={field} value={value} onChange={onChange} />;
    case 'list':
      control = <ItemList field={field} value={value} onChange={onChange} />;
      break;
    case 'richtext':
      control = <RichText value={value} onChange={onChange} />;
      break;
    default:
      control = <span className="cms-error">This field cannot be edited here.</span>;
  }
  return (
    <div className="cms-field" data-field={field.name}>
      <label htmlFor={id} className="cms-label">
        {field.label}
        {field.required && <span className="cms-required"> (required)</span>}
      </label>
      {control}
    </div>
  );
}

export function FieldForm({ fields, value, onChange }: { fields: FieldDef[]; value: any; onChange: (v: any) => void }) {
  const set = (name: string, v: any) => {
    const next = { ...(value || {}) };
    if (v === undefined) delete next[name];
    else next[name] = v;
    onChange(next);
  };
  return (
    <>
      {fields.map((field) => (
        <Field key={field.name} field={field} value={value ? value[field.name] : undefined} onChange={(v) => set(field.name, v)} />
      ))}
    </>
  );
}
