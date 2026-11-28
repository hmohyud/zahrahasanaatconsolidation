/**
 * The formatted-text editor. It can only produce what the site's content
 * format allows: paragraphs, headings, lists, quotes, dividers, tables, links,
 * pictures and the site's own blocks. There is no "HTML" or "code" mode, and
 * pasted content is reduced to those same things.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Node } from '@tiptap/core';
import { EditorContent, NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer, useEditor } from '@tiptap/react';
import { StarterKit } from '@tiptap/starter-kit';
import { Document } from '@tiptap/extension-document';
import { ListItem } from '@tiptap/extension-list';
import { Blockquote } from '@tiptap/extension-blockquote';
import { Link } from '@tiptap/extension-link';
import { Image } from '@tiptap/extension-image';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { BLOCKS } from '../shared/schema.mjs';
import { editorToStored, storedToEditor } from '../shared/convert.mjs';
import { isSafeUrl, urlProblem } from '../shared/urls.mjs';
import { Dialog, FieldForm, MediaPicker } from './FieldForm';
import { imageSrc } from './util';

const editorName = (block: string) => block[0].toLowerCase() + block.slice(1);
const blockName = (editor: string) => editor[0].toUpperCase() + editor.slice(1);
const CONTAINERS = ['MediaText', 'CoverCard'];

/* --------------------------------------------------------------- block UI */

const IMAGE_LIST = { type: 'list', name: 'images', label: 'Pictures', itemLabel: 'alt', fields: [
  { type: 'image', name: 'url', label: 'Picture' },
  { type: 'text', name: 'alt', label: 'Description (read aloud by screen readers; shown as the caption in a sliding gallery)' },
] };
const BUTTON_LIST = { type: 'list', name: 'buttons', label: 'Buttons', itemLabel: 'label', fields: [
  { type: 'string', name: 'label', label: 'Label' },
  { type: 'link', name: 'url', label: 'Link' },
] };

function formFields(def: any) {
  const fields = def.fields.filter((f: any) => f.type !== 'richtext');
  if (def.images) return [IMAGE_LIST, ...fields];
  if (def.buttons) return [BUTTON_LIST, ...fields];
  return fields;
}

function summary(name: string, a: any): string {
  switch (name) {
    case 'Gallery':
    case 'Carousel':
      return `${(a.images || []).length} picture${(a.images || []).length === 1 ? '' : 's'}`;
    case 'ButtonRow':
      return (a.buttons || []).map((b: any) => b.label).join('  ·  ');
    case 'Embed':
    case 'PortalEmbed':
      return a.title || a.url || 'No link yet';
    case 'VideoFile':
      return a.src || 'No video yet';
    case 'ContactCard':
      return [a.heading, a.email, a.phone].filter(Boolean).join('  ·  ');
    case 'MediaText':
      return a.caption || a.alt || '';
    default:
      return '';
  }
}

function moveNode(editor: any, getPos: any, dir: -1 | 1) {
  const pos = typeof getPos === 'function' ? getPos() : undefined;
  if (typeof pos !== 'number') return;
  const { state, view } = editor;
  const $pos = state.doc.resolve(pos);
  const parent = $pos.parent;
  const index = $pos.index();
  const target = index + dir;
  if (target < 0 || target >= parent.childCount) return;
  const node = parent.child(index);
  const rest: any[] = [];
  parent.forEach((child: any, _offset: number, i: number) => {
    if (i !== index) rest.push(child);
  });
  let offset = 0;
  for (let i = 0; i < target; i++) offset += rest[i].nodeSize;
  view.dispatch(state.tr.delete(pos, pos + node.nodeSize).insert($pos.start() + offset, node).scrollIntoView());
}

/** What a block looks like while editing: the same markup and styles the website uses. */
function BlockBody({ name, attrs, onOpen }: { name: string; attrs: any; onOpen: () => void }) {
  const images: any[] = attrs.images || [];
  const empty = (text: string) => (
    <button type="button" className="cms-placeholder" contentEditable={false} onClick={onOpen}>
      {text}
    </button>
  );
  switch (name) {
    case 'Gallery':
      return images.length ? (
        <div contentEditable={false} onClick={onOpen}>
          <div className="img-gallery">
            {images.map((im, i) => (
              <p key={i}>
                <img src={imageSrc(im.url)} alt={im.alt || ''} />
              </p>
            ))}
          </div>
          {attrs.caption && <p className="gallery-caption">{attrs.caption}</p>}
        </div>
      ) : (
        empty('Photo gallery: click to add pictures')
      );
    case 'Carousel':
      return images.length ? (
        <div className="cms-strip" contentEditable={false} onClick={onOpen}>
          {images.map((im, i) => (
            <figure key={i}>
              <img src={imageSrc(im.url)} alt="" />
              {im.alt && <figcaption>{im.alt}</figcaption>}
            </figure>
          ))}
        </div>
      ) : (
        empty('Sliding gallery: click to add pictures')
      );
    case 'ButtonRow':
      return (attrs.buttons || []).length ? (
        <div className="btn-row" contentEditable={false} onClick={onOpen}>
          {(attrs.buttons || []).map((b: any, i: number) => (
            <p key={i}>
              <a href={b.url} onClick={(e) => e.preventDefault()}>
                {b.label}
              </a>
            </p>
          ))}
        </div>
      ) : (
        empty('Buttons: click to add one')
      );
    case 'ContactCard': {
      const rows: [string, string][] = [];
      if (attrs.email) rows.push(['Email', attrs.email]);
      if (attrs.phone) rows.push(['Phone', attrs.hours ? `${attrs.phone} (${attrs.hours})` : attrs.phone]);
      if (attrs.address) rows.push(['Address', attrs.address]);
      return rows.length ? (
        <div className="contact-card" contentEditable={false} onClick={onOpen}>
          {attrs.heading && <h3 className="contact-card-heading">{attrs.heading}</h3>}
          <dl className="contact-rows">
            {rows.map(([label, value]) => (
              <div className="contact-row" key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          {attrs.note && <p className="contact-note">{attrs.note}</p>}
        </div>
      ) : (
        empty('Contact details: click to fill in')
      );
    }
    case 'Embed':
    case 'PortalEmbed':
    case 'VideoFile': {
      const what = name === 'VideoFile' ? 'Video' : name === 'Embed' ? 'Video or embedded page' : 'Embedded portal';
      const where = attrs.url || attrs.src;
      // the real thing is another site's content, so here it is shown as a labelled box, not loaded
      return empty(where ? `${what}: ${attrs.title || where}` : `${what}: click to add the link`);
    }
    default:
      return null;
  }
}

function BlockView(props: any) {
  const { node, updateAttributes, deleteNode, editor, getPos } = props;
  const name = blockName(node.type.name);
  const def = (BLOCKS as any)[name];
  const container = CONTAINERS.includes(name);
  const fields = useMemo(() => formFields(def), [def]);
  const attrs = node.attrs;
  const incomplete =
    ((name === 'Embed' || name === 'PortalEmbed') && !attrs.url) ||
    (name === 'VideoFile' && !attrs.src) ||
    (name === 'MediaText' && !attrs.image) ||
    (def.images && !(attrs.images || []).length) ||
    (def.buttons && !(attrs.buttons || []).length);
  const [open, setOpen] = useState(!!incomplete);

  const value: any = {};
  for (const f of fields) if (attrs[f.name] !== null && attrs[f.name] !== undefined) value[f.name] = attrs[f.name];
  const layout = ['wide', 'inset'].includes(attrs.layout) ? attrs.layout : 'split';

  return (
    <NodeViewWrapper className={`cms-blk${open ? ' is-open' : ''}`}>
      <div className="cms-blk-bar" contentEditable={false}>
        <span className="cms-block-name">{def.label}</span>
        <button type="button" className="cms-icon" onClick={() => moveNode(editor, getPos, -1)} aria-label="Move up" title="Move up">
          ↑
        </button>
        <button type="button" className="cms-icon" onClick={() => moveNode(editor, getPos, 1)} aria-label="Move down" title="Move down">
          ↓
        </button>
        {fields.length > 0 && (
          <button type="button" className="cms-btn cms-btn--small" onClick={() => setOpen(!open)}>
            {open ? 'Done' : 'Settings'}
          </button>
        )}
        <button type="button" className="cms-btn cms-btn--small cms-btn--quiet" onClick={() => deleteNode()}>
          Remove
        </button>
      </div>
      {open && (
        <div className="cms-block-form" contentEditable={false}>
          <FieldForm
            fields={fields}
            value={value}
            onChange={(next) => {
              const patch: any = {};
              for (const f of fields) patch[f.name] = next[f.name] === undefined ? null : next[f.name];
              updateAttributes(patch);
            }}
          />
          <button type="button" className="cms-btn cms-btn--small" onClick={() => setOpen(false)}>
            Done
          </button>
        </div>
      )}
      {name === 'MediaText' && (
        <div className={`media-row media-row--${layout}${attrs.mediaRight ? ' media-row--right' : ''}${attrs.illustration ? ' media-row--art' : ''}`}>
          <figure className="media-row-media" contentEditable={false}>
            {attrs.image ? (
              <img
                src={imageSrc(attrs.image)}
                alt=""
                className={attrs.ratio ? 'is-cropped' : undefined}
                style={{ ...(attrs.ratio ? { ['--ratio' as any]: attrs.ratio } : {}), ...(attrs.focus ? { ['--focus' as any]: attrs.focus } : {}) } as React.CSSProperties}
                onClick={() => setOpen(true)}
              />
            ) : (
              <button type="button" className="cms-placeholder" onClick={() => setOpen(true)}>
                Click to choose a picture
              </button>
            )}
            {attrs.caption && <figcaption>{attrs.caption}</figcaption>}
          </figure>
          <NodeViewContent className="media-row-body" />
        </div>
      )}
      {name === 'CoverCard' && <NodeViewContent className="highlight-card" />}
      {!container && <BlockBody name={name} attrs={attrs} onOpen={() => setOpen(true)} />}
    </NodeViewWrapper>
  );
}

function blockNode(name: string) {
  const def = (BLOCKS as any)[name];
  const container = CONTAINERS.includes(name);
  const editor = editorName(name);
  const attrNames: string[] = def.fields.filter((f: any) => f.type !== 'richtext').map((f: any) => f.name);
  if (def.images) attrNames.push('images');
  if (def.buttons) attrNames.push('buttons', 'oneLine');
  return Node.create({
    name: editor,
    group: container ? 'container' : 'block',
    content: container ? 'block+' : undefined,
    atom: !container,
    defining: true,
    isolating: true,
    selectable: true,
    addAttributes() {
      return Object.fromEntries(attrNames.map((n) => [n, { default: null, rendered: false }]));
    },
    parseHTML() {
      return [
        {
          tag: `div[data-cms-block="${editor}"]`,
          getAttrs: (el: any) => {
            try {
              const parsed = JSON.parse(el.getAttribute('data-cms-attrs') || '{}');
              return Object.fromEntries(attrNames.map((n) => [n, parsed[n] ?? null]));
            } catch {
              return {};
            }
          },
        },
      ];
    },
    renderHTML({ node }) {
      const a = { 'data-cms-block': editor, 'data-cms-attrs': JSON.stringify(node.attrs) };
      return container ? ['div', a, 0] : ['div', a];
    },
    addNodeView() {
      return ReactNodeViewRenderer(BlockView);
    },
  });
}

/* --------------------------------------------------------------- pictures */

function ImageView(props: any) {
  const { node, updateAttributes, deleteNode } = props;
  const [open, setOpen] = useState(false);
  const [picking, setPicking] = useState(false);
  return (
    <NodeViewWrapper as="span" className="cms-img">
      <img src={imageSrc(node.attrs.src)} alt={node.attrs.alt || ''} onClick={() => setOpen(!open)} data-drag-handle />
      {open && (
        <span className="cms-img-panel" contentEditable={false}>
          <input className="cms-input" placeholder="Description (for screen readers)" value={node.attrs.alt || ''} onChange={(e) => updateAttributes({ alt: e.target.value || null })} />
          <input className="cms-input" placeholder="Caption (optional)" value={node.attrs.title || ''} onChange={(e) => updateAttributes({ title: e.target.value || null })} />
          <span className="cms-row">
            <button type="button" className="cms-btn cms-btn--small" onClick={() => setPicking(true)}>
              Change picture
            </button>
            <button type="button" className="cms-btn cms-btn--small cms-btn--quiet" onClick={() => deleteNode()}>
              Remove
            </button>
            <button type="button" className="cms-btn cms-btn--small" onClick={() => setOpen(false)}>
              Done
            </button>
          </span>
        </span>
      )}
      {picking && (
        <MediaPicker
          onClose={() => setPicking(false)}
          onPick={(path) => {
            updateAttributes({ src: path });
            setPicking(false);
          }}
        />
      )}
    </NodeViewWrapper>
  );
}

/* ------------------------------------------------------------- extensions */

const extensions = [
  StarterKit.configure({
    document: false,
    listItem: false,
    blockquote: false,
    link: false,
    code: false,
    codeBlock: false,
    strike: false,
    underline: false,
    heading: { levels: [1, 2, 3, 4, 5, 6] },
  }),
  Document.extend({ content: '(block | container)+' }),
  ListItem.extend({ content: 'paragraph (bulletList | orderedList)*' }),
  Blockquote.extend({ content: 'paragraph+' }),
  Link.extend({
    inclusive: false,
    addAttributes() {
      return { href: { default: null }, title: { default: null } };
    },
  }).configure({
    openOnClick: false,
    autolink: false,
    linkOnPaste: false,
    HTMLAttributes: { rel: null, target: null, class: null },
    isAllowedUri: (url: string) => isSafeUrl(url, 'link'),
  }),
  Image.extend({
    addAttributes() {
      return { src: { default: null }, alt: { default: null }, title: { default: null } };
    },
    addNodeView() {
      return ReactNodeViewRenderer(ImageView);
    },
  }).configure({ inline: true, allowBase64: false }),
  Table.extend({
    addAttributes() {
      return { tableProps: { default: null, rendered: false } };
    },
  }).configure({ resizable: false }),
  TableRow,
  TableCell.extend({ content: 'paragraph+' }),
  TableHeader.extend({ content: 'paragraph+' }),
  ...Object.keys(BLOCKS).map(blockName_ => blockNode(blockName_)),
];

/* ---------------------------------------------------------------- toolbar */

function LinkDialog({ editor, onClose }: { editor: any; onClose: () => void }) {
  const current = editor.getAttributes('link').href || '';
  const [href, setHref] = useState<string>(current);
  const problem = href ? urlProblem(href, 'link') : null;
  return (
    <Dialog title="Link" onClose={onClose}>
      <FieldForm fields={[{ type: 'link', name: 'href', label: 'Where the link goes' }]} value={{ href }} onChange={(v) => setHref(v.href || '')} />
      <div className="cms-row">
        <button
          type="button"
          className="cms-btn cms-btn--primary"
          disabled={!href || !!problem}
          onClick={() => {
            editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
            onClose();
          }}
        >
          Apply
        </button>
        {current && (
          <button
            type="button"
            className="cms-btn"
            onClick={() => {
              editor.chain().focus().extendMarkRange('link').unsetLink().run();
              onClose();
            }}
          >
            Remove link
          </button>
        )}
      </div>
    </Dialog>
  );
}

function insertBlock(editor: any, name: string) {
  const type = editorName(name);
  const container = CONTAINERS.includes(name);
  const node: any = container ? { type, content: [{ type: 'paragraph' }] } : { type };
  const { $from } = editor.state.selection;
  // a row or card goes after the current top-level part; a leaf block may also sit inside a row or card
  const insideContainer = $from.depth >= 2 && $from.node(1).type.spec.group === 'container';
  const depth = !container && insideContainer ? 2 : 1;
  const pos = $from.depth >= depth ? $from.after(depth) : editor.state.doc.content.size;
  editor.chain().focus().insertContentAt(pos, node).run();
}

function Toolbar({ editor, history = true }: { editor: any; history?: boolean }) {
  const [linking, setLinking] = useState(false);
  const [picking, setPicking] = useState(false);
  const B = ({ on, active, label, title, disabled }: { on: () => void; active?: boolean; label: React.ReactNode; title: string; disabled?: boolean }) => (
    <button type="button" className={`cms-tool${active ? ' is-active' : ''}`} title={title} aria-label={title} aria-pressed={!!active} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={on}>
      {label}
    </button>
  );
  const level = [2, 3, 4].find((l) => editor.isActive('heading', { level: l }));
  const inTable = editor.isActive('table');
  return (
    <div className="cms-toolbar">
      <select
        className="cms-tool cms-tool--select"
        aria-label="Text style"
        value={level ? String(level) : 'p'}
        onChange={(e) => {
          const v = e.target.value;
          if (v === 'p') editor.chain().focus().setParagraph().run();
          else editor.chain().focus().setHeading({ level: Number(v) }).run();
        }}
      >
        <option value="p">Normal text</option>
        <option value="2">Heading</option>
        <option value="3">Subheading</option>
        <option value="4">Small heading</option>
      </select>
      <B title="Bold" label={<b>B</b>} active={editor.isActive('bold')} on={() => editor.chain().focus().toggleBold().run()} />
      <B title="Italic" label={<i>I</i>} active={editor.isActive('italic')} on={() => editor.chain().focus().toggleItalic().run()} />
      <B title="Link" label="Link" active={editor.isActive('link')} on={() => setLinking(true)} />
      <span className="cms-tool-sep" />
      <B title="Bulleted list" label="• List" active={editor.isActive('bulletList')} on={() => editor.chain().focus().toggleBulletList().run()} />
      <B title="Numbered list" label="1. List" active={editor.isActive('orderedList')} on={() => editor.chain().focus().toggleOrderedList().run()} />
      <B title="Quote" label="Quote" active={editor.isActive('blockquote')} on={() => editor.chain().focus().toggleBlockquote().run()} />
      <B title="Divider line" label="Divider" on={() => editor.chain().focus().setHorizontalRule().run()} />
      <span className="cms-tool-sep" />
      <B title="Insert a picture" label="Picture" on={() => setPicking(true)} />
      <B title="Insert a table" label="Table" disabled={inTable} on={() => editor.chain().focus().insertTable({ rows: 3, cols: 2, withHeaderRow: false }).run()} />
      <select
        className="cms-tool cms-tool--select"
        aria-label="Add a block"
        value=""
        onChange={(e) => {
          if (e.target.value) insertBlock(editor, e.target.value);
        }}
      >
        <option value="">Add a block…</option>
        {Object.entries(BLOCKS).map(([name, def]: any) => (
          <option key={name} value={name}>
            {def.label}
          </option>
        ))}
      </select>
      <span className="cms-tool-sep" />
      {history && (
        <>
          <B title="Undo" label="Undo" disabled={!editor.can().undo()} on={() => editor.chain().focus().undo().run()} />
          <B title="Redo" label="Redo" disabled={!editor.can().redo()} on={() => editor.chain().focus().redo().run()} />
        </>
      )}
      {inTable && (
        <div className="cms-toolbar-row">
          <span className="cms-hint">Table:</span>
          <B title="Add a row below" label="+ Row" on={() => editor.chain().focus().addRowAfter().run()} />
          <B title="Delete this row" label="− Row" on={() => editor.chain().focus().deleteRow().run()} />
          <B title="Add a column to the right" label="+ Column" on={() => editor.chain().focus().addColumnAfter().run()} />
          <B title="Delete this column" label="− Column" on={() => editor.chain().focus().deleteColumn().run()} />
          <B title="Delete the whole table" label="Delete table" on={() => editor.chain().focus().deleteTable().run()} />
        </div>
      )}
      {linking && <LinkDialog editor={editor} onClose={() => setLinking(false)} />}
      {picking && (
        <MediaPicker
          onClose={() => setPicking(false)}
          onPick={(path) => {
            editor.chain().focus().insertContent({ type: 'image', attrs: { src: path } }).run();
            setPicking(false);
          }}
        />
      )}
    </div>
  );
}

/* ----------------------------------------------------------------- editor */

export default function RichText({ value, onChange, variant, readOnly }: { value: any; onChange: (v: any) => void; variant?: 'page'; readOnly?: boolean }) {
  // the stored content is converted once, when this editor opens
  const initial = useMemo(() => {
    try {
      return { doc: storedToEditor(value), error: '' };
    } catch (e: any) {
      return { doc: null, error: e?.message || 'This content cannot be shown in the editor.' };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const editor = useEditor({
    extensions,
    content: initial.doc || undefined,
    immediatelyRender: false,
    shouldRerenderOnTransaction: true,
    editable: !initial.error && !readOnly,
    editorProps: { attributes: { class: 'page-content cms-rich-content', spellcheck: 'true' } },
    onUpdate: ({ editor: ed }) => onChange(editorToStored(ed.getJSON())),
  });

  useEffect(() => {
    // false: making the text editable is not a change to it (by default the editor reports it as one,
    // and every page opened looked as if it had been changed)
    if (editor && !initial.error) editor.setEditable(!readOnly, false);
  }, [editor, readOnly, initial.error]);

  if (initial.error) {
    return <p className="cms-error">{initial.error} It has been left exactly as it is; nothing here will be changed when you save.</p>;
  }
  if (!editor) return <div className="cms-rich cms-rich--loading">Loading…</div>;
  return (
    <div className={`cms-rich${variant === 'page' ? ' cms-rich--page' : ''}`}>
      {/* on a page, undo and redo are the editor's own (its steps cover the whole page, not just this text) */}
      {!readOnly && <Toolbar editor={editor} history={variant !== 'page'} />}
      <EditorContent editor={editor} />
    </div>
  );
}
