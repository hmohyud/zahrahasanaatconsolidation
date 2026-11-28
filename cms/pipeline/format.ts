/**
 * Writing a document out as the files the site is built from, and making sure
 * it reads back as the same thing.
 *
 * The check after writing matters: the site does not build from the document
 * that was approved, it builds from the file, read back by lib/content.ts. If
 * some text could change meaning on the way (MDX gives a few characters
 * special meanings), the file is refused rather than published as something
 * nobody approved.
 */
import matter from 'gray-matter';
import * as tmdx from '@tinacms/mdx';
import { bodyField } from '../../tina/templates';
import { KINDS } from '../shared/schema.mjs';
import { validateDoc } from '../shared/validate.mjs';

/** The file contents for a document: MDX with front matter for pages and stories, JSON otherwise. */
export function render(kind: string, data: any): string {
  if (kind === 'home' || kind === 'site' || kind === 'hek') return `${JSON.stringify(data, null, 2)}\n`;
  const { body, ...rest } = data;
  const front: Record<string, any> = {};
  for (const field of (KINDS as any)[kind].fields) {
    if (field.name !== 'body' && rest[field.name] !== undefined && rest[field.name] !== null) front[field.name] = rest[field.name];
  }
  const mdx = tmdx.serializeMDX(body, bodyField as any, (u: string) => u);
  return matter.stringify(`\n${String(mdx).trim()}\n`, front);
}

/** Reads a file back exactly as the site's build does (lib/content.ts). */
export function readBack(kind: string, text: string): any {
  if (kind === 'home' || kind === 'site' || kind === 'hek') return JSON.parse(text);
  const { data, content } = matter(text);
  return { ...data, body: tmdx.parseMDX(content, bodyField as any, (u: string) => u) };
}

/** The shape of a body: every part except plain text and links, in order. */
function shape(node: any, out: string[] = []): string[] {
  if (Array.isArray(node)) {
    node.forEach((n) => shape(n, out));
    return out;
  }
  if (!node || typeof node !== 'object') return out;
  // a web or email address typed as text is turned into a link when read back; that is expected
  if (node.type && node.type !== 'text' && node.type !== 'a' && node.type !== 'root') out.push(node.type === 'mdxJsxFlowElement' ? `<${node.name}>` : node.type);
  if (node.type === 'mdxJsxFlowElement' && node.props) {
    for (const key of Object.keys(node.props).sort()) {
      const v = node.props[key];
      if (v && typeof v === 'object' && v.type === 'root') {
        out.push(`${key}:`);
        shape(v.children, out);
      }
    }
  }
  if (node.children) shape(node.children, out);
  return out;
}

/** Every word a visitor can read in a body, including picture descriptions and block settings. */
function words(node: any, out: string[] = []): string[] {
  if (Array.isArray(node)) {
    node.forEach((n) => words(n, out));
    return out;
  }
  if (!node || typeof node !== 'object') return out;
  if (node.type === 'text' && typeof node.text === 'string') out.push(node.text);
  if (node.type === 'img') out.push(String(node.alt || ''), String(node.caption || ''));
  if (node.type === 'mdxJsxFlowElement' && node.props) {
    for (const key of Object.keys(node.props).sort()) {
      const v = node.props[key];
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') out.push(`${key}=${v}`);
      else if (v && typeof v === 'object' && v.type === 'root') words(v.children, out);
    }
  }
  if (node.children) words(node.children, out);
  return out;
}
const flat = (list: string[]) => list.join(' ').replace(/\s+/g, ' ').trim();

/**
 * Problems found when the written file is read back: empty when the file says
 * exactly what the approved document says.
 */
export function readBackProblems(kind: string, data: any, text: string): string[] {
  let back: any;
  try {
    back = readBack(kind, text);
  } catch (e: any) {
    return [`the file could not be read back (${String(e && e.message ? e.message : e).slice(0, 120)})`];
  }
  const problems = validateDoc(kind, back).map((p: string) => `read back: ${p}`);
  if (kind === 'home' || kind === 'site' || kind === 'hek') {
    if (JSON.stringify(back) !== JSON.stringify(data)) problems.push('the file does not read back as the same content');
    return problems;
  }
  for (const field of (KINDS as any)[kind].fields) {
    if (field.name === 'body') continue;
    if (JSON.stringify(back[field.name] ?? null) !== JSON.stringify(data[field.name] ?? null)) problems.push(`"${field.label}" does not read back the same`);
  }
  if (shape(back.body).join('|') !== shape(data.body).join('|')) problems.push('the page would be laid out differently once published');
  if (flat(words(back.body)) !== flat(words(data.body))) problems.push('some of the text would change once published');
  return problems;
}
