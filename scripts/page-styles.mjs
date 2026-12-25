/**
 * The part of the stylesheet that one page needs.
 *
 * One stylesheet holds every look the site can have; a page uses about a third of it. finish-build.mjs writes
 * that third into the page itself, so that a phone can draw the page as soon as it has arrived, and has the whole
 * sheet follow (public/site.js puts it to use). What is left out names a class, an id or an element that the page
 * doesn't have, or is a variable that nothing on the page asks for. When in doubt a rule stays.
 */
import postcss from 'postcss';

/** Where the bracket that opens before `from` closes */
function closing(text, from) {
  for (let i = from, open = 1; i < text.length; i++) {
    if (text[i] === '(') open++;
    else if (text[i] === ')' && !--open) return i;
  }
  return text.length;
}

/** "a, :is(b, c) d" is "a" and ":is(b, c) d" */
function alternatives(selector) {
  const out = [''];
  let open = 0;
  for (const sign of selector) {
    if (sign === '(') open++;
    if (sign === ')') open--;
    if (sign === ',' && !open) out.push('');
    else out[out.length - 1] += sign;
  }
  return out;
}

/** A selector as a question to a page: could it match anything there? `has` holds ".class", "#id" and "element" */
function asked(selector) {
  const each = alternatives(selector).map((one) => {
    const inner = [];
    let rest = one;
    for (let at; (at = /::?([a-z-]+)\(/i.exec(rest)); ) {
      const from = at.index + at[0].length;
      const to = closing(rest, from);
      // of these one must be there; what stands in :not() or :nth-child() says nothing
      if (/^(is|where|has|matches)$/i.test(at[1])) inner.push(asked(rest.slice(from, to)));
      rest = `${rest.slice(0, at.index)}${rest.slice(to + 1)}`;
    }
    const names = rest.includes('\\') ? [] : rest.replace(/\[[^\]]*\]|::?[a-z-]+/gi, '').match(/[.#]?[a-z_-][\w-]*/gi) || [];
    return (has) => names.every((name) => has.has(/^[.#]/.test(name) ? name : name.toLowerCase())) && inner.every((ask) => ask(has));
  });
  return (has) => each.some((ask) => ask(has));
}

/** Whatever the site's own script could add to a page is named in quotes there; its comments and the names of its parts say nothing */
const quoted = (script) => (script.replace(/\/\*[^]*?\*\/|(^|\s)\/\/.*$/gm, ' ').match(/'(\\.|[^'\\\n])*'|"(\\.|[^"\\\n])*"|`(\\.|[^`\\])*`/g) || []).join(' ');

/** What a page has: its classes, ids and elements, and everything the script could add to it */
function thingsOn(html, script) {
  const has = new Set();
  for (const [, names] of html.matchAll(/\sclass="([^"]*)"/g)) for (const name of names.split(/\s+/)) has.add(`.${name}`);
  for (const [, id] of html.matchAll(/\sid="([^"]*)"/g)) has.add(`#${id}`);
  for (const [, element] of html.matchAll(/<([a-z][a-z0-9]*)/gi)) has.add(element.toLowerCase());
  for (const [word] of quoted(script).matchAll(/[a-z_][\w-]*/gi)) has.add(`.${word}`).add(`#${word}`).add(word.toLowerCase());
  return has;
}

const GROUPS = /^(media|supports|container|layer)$/;

/** pageStyles(css, script) gives a function: the HTML of a page in, the styles it needs out */
export default function pageStyles(css, script = '') {
  const sheet = postcss.parse(css);
  const asks = new Map();
  sheet.walkRules((rule) => { if (rule.parent.name !== 'keyframes') asks.set(rule, asked(rule.selector)); });

  return (html) => {
    const has = thingsOn(html, script);
    const stays = (rule) => asks.get(rule)(has);

    // the variables that something on the page asks for, and those that these ask for in turn
    const values = new Map();
    const wanted = new Set();
    const queue = [html, script];
    sheet.walkDecls((d) => {
      if (d.parent.type === 'rule' && asks.has(d.parent) && !stays(d.parent)) return;
      if (d.prop.startsWith('--')) values.set(d.prop, [...(values.get(d.prop) || []), d.value]);
      else queue.push(d.value);
    });
    while (queue.length) {
      for (const [name] of queue.pop().matchAll(/--[a-z][\w-]*/gi)) {
        if (!wanted.has(name)) queue.push(...(values.get(wanted.add(name) && name) || []));
      }
    }

    let motion = '';
    const draw = (node) => {
      if (node.type === 'comment') return '';
      if (node.type === 'rule') {
        if (!stays(node)) return '';
        const lines = node.nodes.filter((d) => d.type === 'decl' && (!d.prop.startsWith('--') || wanted.has(d.prop))).map(String).join(';');
        if (/animation/.test(lines)) motion += lines;
        return lines && `${node.selector}{${lines}}`;
      }
      if (node.type === 'atrule' && GROUPS.test(node.name) && node.nodes) {
        const inside = node.nodes.map(draw).join('');
        return inside && `@${node.name}${node.raws.afterName || ' '}${node.params}{${inside}}`;
      }
      return node;
    };
    const drawn = sheet.nodes.map(draw);
    const out = drawn.map((part) => (typeof part === 'string' ? part : part.name === 'keyframes' && !motion.includes(part.params) ? '' : `${part}${part.nodes ? '' : ';'}`)).join('');
    if (/<\/?(style|script)/i.test(out)) throw new Error('a stylesheet cannot hold a tag');
    return out;
  };
}
