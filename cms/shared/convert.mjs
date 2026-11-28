/**
 * Converts page content between the two shapes it lives in:
 *
 *   the stored form    the site's own content tree (the same one the pages are
 *                      built from and the .mdx files are written from)
 *   the editing form   the document the text editor works on
 *
 * Both directions are exact: storedToEditor then editorToStored returns the
 * same content, which cms/tests/content.test.mjs proves against every page and
 * story on the site. Nothing here ever produces or reads HTML.
 */
import { BLOCKS } from './schema.mjs';

const HEADINGS = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
const emptyText = () => [{ type: 'text', text: '' }];
const editorName = (block) => block[0].toLowerCase() + block.slice(1);
const blockName = (editor) => editor[0].toUpperCase() + editor.slice(1);
const isSet = (v) => v !== undefined && v !== null && v !== '';

/* ============================================================ stored → editor */

export function storedToEditor(root) {
  const content = blocks(root && Array.isArray(root.children) ? root.children : []);
  return { type: 'doc', content: content.length ? content : [{ type: 'paragraph' }] };
}

const withContent = (node, content) => (content.length ? { ...node, content } : node);
const orEmptyParagraph = (content) => (content.length ? content : [{ type: 'paragraph' }]);

function blocks(nodes) {
  return nodes.map(block);
}

function block(n) {
  if (HEADINGS.includes(n.type)) return withContent({ type: 'heading', attrs: { level: Number(n.type[1]) } }, inline(n.children));
  switch (n.type) {
    case 'p':
      return withContent({ type: 'paragraph' }, inline(n.children));
    case 'ul':
    case 'ol':
      return { type: n.type === 'ul' ? 'bulletList' : 'orderedList', content: n.children.map(listItem) };
    case 'blockquote':
      return { type: 'blockquote', content: [withContent({ type: 'paragraph' }, inline(n.children))] };
    case 'hr':
      return { type: 'horizontalRule' };
    case 'table':
      return {
        type: 'table',
        attrs: { tableProps: n.props ?? null },
        content: n.children.map((tr) => ({
          type: 'tableRow',
          content: tr.children.map((td) => ({ type: 'tableCell', content: orEmptyParagraph(blocks(td.children)) })),
        })),
      };
    case 'mdxJsxFlowElement':
      return customBlock(n);
    default:
      throw new Error(`This content has a part the editor cannot show ("${n.type}")`);
  }
}

function listItem(li) {
  const [first, ...rest] = li.children;
  const content = [withContent({ type: 'paragraph' }, inline(first && first.type === 'lic' ? first.children : []))];
  for (const child of first && first.type === 'lic' ? rest : li.children) {
    if (child.type === 'ul' || child.type === 'ol') content.push(block(child));
  }
  return { type: 'listItem', content };
}

function inline(nodes, link) {
  const out = [];
  for (const n of nodes || []) {
    if (n.type === 'text') {
      if (n.text === '') continue;
      const marks = [];
      if (n.bold) marks.push({ type: 'bold' });
      if (n.italic) marks.push({ type: 'italic' });
      if (link) marks.push(link);
      out.push(marks.length ? { type: 'text', text: n.text, marks } : { type: 'text', text: n.text });
    } else if (n.type === 'a') {
      out.push(...inline(n.children, { type: 'link', attrs: { href: n.url, title: n.title ?? null } }));
    } else if (n.type === 'img') {
      const node = { type: 'image', attrs: { src: n.url, alt: n.alt ?? null, title: n.caption ?? null } };
      out.push(link ? { ...node, marks: [link] } : node);
    } else if (n.type === 'break') {
      out.push({ type: 'hardBreak' });
    } else {
      throw new Error(`This content has a part the editor cannot show ("${n.type}")`);
    }
  }
  return out;
}

function customBlock(n) {
  const def = BLOCKS[n.name];
  if (!def) throw new Error(`This content has a block the editor cannot show ("${n.name}")`);
  const props = n.props || {};
  const attrs = {};
  for (const field of def.fields) if (field.type !== 'richtext') attrs[field.name] = props[field.name] ?? null;
  const kids = props.children && Array.isArray(props.children.children) ? props.children.children : [];

  if (def.nest) return { type: editorName(n.name), attrs, content: orEmptyParagraph(blocks(kids)) };

  if (def.images) {
    attrs.images = [];
    for (const p of kids) {
      for (const c of p.children || []) {
        if (c.type === 'img') attrs.images.push({ url: c.url, alt: c.alt ?? '', caption: c.caption ?? '' });
      }
    }
  }
  if (def.buttons) {
    attrs.buttons = [];
    attrs.oneLine = false;
    for (const p of kids) {
      const links = (p.children || []).filter((c) => c.type === 'a');
      if (links.length > 1) attrs.oneLine = true;
      for (const a of links) {
        attrs.buttons.push({ label: (a.children || []).map((t) => (t.type === 'text' ? t.text : '')).join(''), url: a.url, title: a.title ?? '' });
      }
    }
  }
  return { type: editorName(n.name), attrs };
}

/* ============================================================ editor → stored */

export function editorToStored(doc) {
  return { type: 'root', children: fromBlocks(doc && Array.isArray(doc.content) ? doc.content : []) };
}

function fromBlocks(nodes) {
  const out = [];
  for (const n of nodes) {
    const b = fromBlock(n);
    if (b) out.push(b);
  }
  return out;
}

function fromBlock(n) {
  switch (n.type) {
    case 'paragraph': {
      const children = fromInline(n.content);
      return children.length ? { type: 'p', children } : null; // an empty line is not content
    }
    case 'heading': {
      const children = fromInline(n.content);
      const level = Math.min(6, Math.max(1, Number(n.attrs && n.attrs.level) || 2));
      return children.length ? { type: `h${level}`, children } : null;
    }
    case 'bulletList':
    case 'orderedList': {
      const items = (n.content || []).map(fromListItem).filter(Boolean);
      return items.length ? { type: n.type === 'bulletList' ? 'ul' : 'ol', children: items } : null;
    }
    case 'blockquote': {
      // the stored form of a quote is a single run of text with line breaks
      const children = [];
      for (const p of n.content || []) {
        const line = p.type === 'paragraph' ? fromInline(p.content) : [];
        if (!line.length) continue;
        if (children.length) children.push({ type: 'break', children: emptyText() });
        children.push(...line);
      }
      return children.length ? { type: 'blockquote', children } : null;
    }
    case 'horizontalRule':
      return { type: 'hr', children: emptyText() };
    case 'table': {
      const rows = (n.content || []).map((tr) => ({
        type: 'tr',
        children: (tr.content || []).map((td) => ({ type: 'td', children: fromBlocks(td.content || []).filter((b) => b.type === 'p') })),
      }));
      const table = { type: 'table', children: rows };
      const props = n.attrs && n.attrs.tableProps;
      if (props) {
        // column alignment follows the columns: trimmed or padded if any were removed or added
        const columns = Math.max(0, ...rows.map((r) => r.children.length));
        const align = Array.isArray(props.align) && props.align.length ? props.align.slice(0, columns) : null;
        if (align) while (align.length < columns) align.push(null);
        table.props = align ? { ...props, align } : props;
      }
      return rows.length ? table : null;
    }
    default:
      return fromCustomBlock(n);
  }
}

function fromListItem(li) {
  const children = [];
  let text = [];
  for (const c of li.content || []) {
    if (c.type === 'paragraph') {
      const line = fromInline(c.content);
      if (!line.length) continue;
      if (text.length) text.push({ type: 'break', children: emptyText() });
      text.push(...line);
    } else if (c.type === 'bulletList' || c.type === 'orderedList') {
      const nested = fromBlock(c);
      if (nested) children.push(nested);
    }
  }
  if (!text.length && !children.length) return null;
  if (!text.length) text = [{ type: 'text', text: '' }];
  return { type: 'li', children: [{ type: 'lic', children: text }, ...children] };
}

const linkOf = (n) => (n.marks || []).find((m) => m.type === 'link') || null;
const sameLink = (a, b) => (!a && !b) || (a && b && a.attrs.href === b.attrs.href && (a.attrs.title ?? null) === (b.attrs.title ?? null));

function fromInline(nodes) {
  const out = [];
  let run = null; // the link currently being collected
  const push = (node, link) => {
    if (link) {
      if (!run || !sameLink(run.link, link)) {
        run = { link, node: { type: 'a', url: link.attrs.href, title: link.attrs.title ?? null, children: [] } };
        out.push(run.node);
      }
      run.node.children.push(node);
    } else {
      run = null;
      out.push(node);
    }
  };
  for (const n of nodes || []) {
    const link = linkOf(n);
    if (n.type === 'text') {
      if (!n.text) continue;
      const text = { type: 'text', text: n.text };
      if ((n.marks || []).some((m) => m.type === 'bold')) text.bold = true;
      if ((n.marks || []).some((m) => m.type === 'italic')) text.italic = true;
      push(text, link);
    } else if (n.type === 'image') {
      if (!n.attrs || !isSet(n.attrs.src)) continue;
      const img = { type: 'img', url: n.attrs.src };
      if (isSet(n.attrs.alt)) img.alt = n.attrs.alt;
      img.caption = isSet(n.attrs.title) ? n.attrs.title : null;
      img.children = emptyText();
      push(img, link);
    } else if (n.type === 'hardBreak') {
      push({ type: 'break', children: emptyText() }, null);
    }
  }
  return out;
}

function fromCustomBlock(n) {
  const name = typeof n.type === 'string' && n.type ? blockName(n.type) : '';
  const def = Object.prototype.hasOwnProperty.call(BLOCKS, name) ? BLOCKS[name] : null;
  if (!def) return null;
  const attrs = n.attrs || {};
  const props = {};
  for (const field of def.fields) {
    if (field.type === 'richtext') {
      if (def.nest) props.children = { type: 'root', children: fromBlocks(n.content || []) };
      else if (def.images) {
        props.children = {
          type: 'root',
          children: (attrs.images || [])
            .filter((im) => im && isSet(im.url))
            .map((im) => {
              const img = { type: 'img', url: im.url };
              if (isSet(im.alt)) img.alt = im.alt;
              img.caption = isSet(im.caption) ? im.caption : null;
              img.children = emptyText();
              return { type: 'p', children: [img] };
            }),
        };
      } else if (def.buttons) {
        const links = (attrs.buttons || [])
          .filter((b) => b && isSet(b.url) && isSet(b.label))
          .map((b) => ({ type: 'a', url: b.url, title: isSet(b.title) ? b.title : null, children: [{ type: 'text', text: b.label }] }));
        if (attrs.oneLine && links.length > 1) {
          const line = [];
          links.forEach((a, i) => {
            if (i) line.push({ type: 'text', text: ' ' });
            line.push(a);
          });
          props.children = { type: 'root', children: [{ type: 'p', children: line }] };
        } else {
          props.children = { type: 'root', children: links.map((a) => ({ type: 'p', children: [a] })) };
        }
      }
      continue;
    }
    const v = attrs[field.name];
    if (field.type === 'boolean') {
      if (v === true) props[field.name] = true;
    } else if (field.type === 'number') {
      if (typeof v === 'number' && Number.isFinite(v)) props[field.name] = v;
    } else if (v !== undefined && v !== null) {
      // an empty value is kept as it was stored; the block form clears a field by removing it
      props[field.name] = v;
    }
  }
  return { type: 'mdxJsxFlowElement', name, children: emptyText(), props };
}
