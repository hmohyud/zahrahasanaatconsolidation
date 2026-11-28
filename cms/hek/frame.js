/**
 * Runs inside the EDITOR'S COPY of a Humrahe Khair page (never on the real
 * site). It lets an editor click a piece of text and type, and reports each
 * change to the editor as plain data. It holds no sign-in and cannot save
 * anything itself: it only talks to the editor's own address, and the editor
 * checks everything it is told before storing it.
 */
(function () {
  'use strict';
  var ALLOWED = window.__CMS_EDITOR_ORIGINS || [];
  if (window.parent === window || !ALLOWED.length) return;

  var editor = null; // the editor's address, fixed by its first message
  var INLINE = ['b', 'strong', 'i', 'em', 'u', 'small', 'sup', 'sub'];
  var original = { text: {}, link: {}, img: {} }; // what each piece said before any change, by kind
  var media = {};
  var active = false;

  function send(msg) {
    msg.source = 'hek-frame';
    if (editor) window.parent.postMessage(msg, editor);
  }
  function find(kind, key) {
    var name = kind === 'text' ? 'data-cms' : kind === 'link' ? 'data-cms-link' : 'data-cms-img';
    return /^[tli]-[a-f0-9]{10}(-[0-9]{1,3})?$/.test(key) ? document.querySelector('[' + name + '="' + key + '"]') : null;
  }
  function safeLink(href) {
    if (typeof href !== 'string' || !href || /[\s<>"`\\]/.test(href.replace(/ /g, ''))) return false;
    if (href.indexOf('//') === 0) return false;
    var scheme = /^([a-zA-Z][a-zA-Z0-9+.\-]*):/.exec(href);
    return !scheme || ['http', 'https', 'mailto', 'tel'].indexOf(scheme[1].toLowerCase()) >= 0;
  }
  function safeImage(src) {
    return typeof src === 'string' && (/^images\/[A-Za-z0-9._~()+,@% \/-]+\.(jpe?g|png|webp|gif|avif)$/i.test(src) || /^https:\/\//i.test(src)) && src.indexOf('..') < 0;
  }

  /* ---- text as data: read it from the page, and build it back with DOM calls only (never innerHTML) */
  function read(el, inLink) {
    var out = [];
    for (var i = 0; i < el.childNodes.length; i++) {
      var c = el.childNodes[i];
      if (c.nodeType === 3) {
        if (c.nodeValue) out.push({ t: 'text', v: c.nodeValue });
      } else if (c.nodeType === 1) {
        var tag = c.tagName.toLowerCase();
        if (tag === 'br') out.push({ t: 'br' });
        else if (tag === 'a' && !inLink && safeLink(c.getAttribute('href'))) out.push({ t: 'a', href: c.getAttribute('href'), c: read(c, true) });
        else if (INLINE.indexOf(tag) >= 0) out.push({ t: tag, c: read(c, inLink) });
        else {
          if ((tag === 'div' || tag === 'p') && out.length) out.push({ t: 'br' });
          out = out.concat(read(c, inLink));
        }
      }
    }
    return out;
  }
  function tidy(nodes, top) {
    var out = [];
    nodes.forEach(function (n) {
      if (n.t === 'text') {
        var v = n.v.replace(/\s+/g, ' ');
        var last = out[out.length - 1];
        if (last && last.t === 'text') last.v = (last.v + v).replace(/\s+/g, ' ');
        else if (v) out.push({ t: 'text', v: v });
      } else if (n.t === 'br') out.push({ t: 'br' });
      else {
        var c = tidy(n.c || [], false);
        if (c.length) out.push(n.t === 'a' ? { t: 'a', href: n.href, c: c } : { t: n.t, c: c });
      }
    });
    if (top) {
      if (out.length && out[0].t === 'text') out[0].v = out[0].v.replace(/^\s+/, '');
      if (out.length && out[out.length - 1].t === 'text') out[out.length - 1].v = out[out.length - 1].v.replace(/\s+$/, '');
      out = out.filter(function (n) { return n.t !== 'text' || n.v !== ''; });
      while (out.length && out[out.length - 1].t === 'br') out.pop();
    }
    return out;
  }
  function build(nodes, parent, inLink) {
    (nodes || []).forEach(function (n) {
      if (!n || typeof n.t !== 'string') return;
      if (n.t === 'text') parent.appendChild(document.createTextNode(String(n.v)));
      else if (n.t === 'br') parent.appendChild(document.createElement('br'));
      else if (n.t === 'a') {
        if (inLink || !safeLink(n.href)) return build(n.c, parent, inLink);
        var a = document.createElement('a');
        a.setAttribute('href', n.href);
        build(n.c, a, true);
        parent.appendChild(a);
      } else if (INLINE.indexOf(n.t) >= 0) {
        var el = document.createElement(n.t);
        build(n.c, el, inLink);
        parent.appendChild(el);
      }
    });
  }
  function setText(el, nodes) {
    while (el.firstChild) el.removeChild(el.firstChild);
    build(nodes, el, !!(el.closest && el.closest('a')));
  }

  /* ---- applying changes */
  function remember(kind, key, el) {
    if (key in original[kind]) return;
    original[kind][key] = kind === 'text' ? tidy(read(el, false), true) : kind === 'link' ? el.getAttribute('href') : { src: el.getAttribute('src'), alt: el.getAttribute('alt') || '' };
  }
  function apply(kind, key, value) {
    var el = find(kind, key);
    if (!el) return false;
    remember(kind, key, el);
    var v = value === null || value === undefined ? original[kind][key] : value;
    if (kind === 'text') setText(el, v);
    else if (kind === 'link') {
      if (safeLink(v)) el.setAttribute('href', v);
    } else {
      if (typeof v.src === 'string' && safeImage(v.src)) {
        el.removeAttribute('srcset');
        el.setAttribute('src', media[v.src] || v.src);
      }
      if (typeof v.alt === 'string') el.setAttribute('alt', v.alt);
    }
    return true;
  }
  function applyAll(changes) {
    var missing = [];
    ['text', 'links', 'images'].forEach(function (group) {
      var kind = group === 'text' ? 'text' : group === 'links' ? 'link' : 'img';
      Object.keys((changes && changes[group]) || {}).forEach(function (key) {
        if (!apply(kind, key, changes[group][key])) missing.push(key);
      });
    });
    return missing;
  }

  /* ---- editing */
  var timers = {};
  function report(el) {
    var key = el.getAttribute('data-cms');
    var nodes = tidy(read(el, !!el.parentElement.closest('a')), true);
    send({ type: 'text', key: key, nodes: nodes, changed: JSON.stringify(nodes) !== JSON.stringify(original.text[key]) });
  }
  function startEditing(el) {
    var key = el.getAttribute('data-cms');
    remember('text', key, el);
    if (el.isContentEditable) return;
    el.setAttribute('contenteditable', 'true');
    el.setAttribute('spellcheck', 'true');
    el.addEventListener('input', function () {
      clearTimeout(timers[key]);
      timers[key] = setTimeout(function () { report(el); }, 300);
    });
    el.addEventListener('blur', function () {
      clearTimeout(timers[key]);
      report(el);
    });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.execCommand('insertLineBreak');
      }
    });
    el.addEventListener('paste', function (e) {
      e.preventDefault();
      var text = (e.clipboardData || window.clipboardData).getData('text/plain');
      document.execCommand('insertText', false, text.replace(/\s+/g, ' '));
    });
    el.addEventListener('drop', function (e) { e.preventDefault(); });
    el.focus();
  }
  var selected = null;
  function select(kind, el) {
    if (selected) selected.removeAttribute('data-cms-selected');
    selected = el;
    el.setAttribute('data-cms-selected', '');
    var key = el.getAttribute(kind === 'link' ? 'data-cms-link' : 'data-cms-img');
    remember(kind, key, el);
    if (kind === 'link') send({ type: 'select', kind: 'link', key: key, href: el.getAttribute('href'), label: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80) });
    else {
      var src = el.getAttribute('src') || '';
      var known = Object.keys(media).filter(function (k) { return media[k] === src; })[0];
      send({ type: 'select', kind: 'img', key: key, src: known || src, alt: el.getAttribute('alt') || '' });
    }
  }
  function activate() {
    if (active) return;
    active = true;
    var style = document.createElement('style');
    style.textContent =
      '[data-cms]{outline:1px dashed rgba(31,92,74,.4);outline-offset:2px;cursor:text;min-width:1ch}' +
      '[data-cms]:hover,[data-cms]:focus{outline:2px solid #1f5c4a}' +
      '[data-cms-img]{outline:2px dashed rgba(31,92,74,.5);outline-offset:-2px;cursor:pointer}' +
      '[data-cms-selected]{outline:3px solid #d89b2b !important}';
    document.head.appendChild(style);
    document.addEventListener(
      'click',
      function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        if (t.closest('a')) e.preventDefault(); // links go nowhere while editing
        var img = t.closest('[data-cms-img]');
        if (img) {
          e.preventDefault();
          return select('img', img);
        }
        var link = t.closest('[data-cms-link]');
        if (link) select('link', link);
        var unit = t.closest('[data-cms]');
        if (unit) startEditing(unit);
        if (!link && !unit) send({ type: 'select', kind: null });
      },
      true
    );
    document.addEventListener('submit', function (e) { e.preventDefault(); }, true);
  }

  window.addEventListener('message', function (e) {
    if (e.source !== window.parent || ALLOWED.indexOf(e.origin) < 0) return;
    var m = e.data;
    if (!m || m.source !== 'hek-editor') return;
    editor = e.origin;
    if (m.type === 'init') {
      media = {};
      Object.keys(m.media || {}).forEach(function (k) {
        if (/^images\/cms\/[a-f0-9]{40}\.(webp|jpg)$/.test(k) && /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(m.media[k])) media[k] = m.media[k];
      });
      activate();
      send({ type: 'applied', missing: applyAll(m.changes) });
    } else if (m.type === 'set') {
      if (m.media && /^images\/cms\/[a-f0-9]{40}\.(webp|jpg)$/.test(m.media.path) && /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(m.media.url)) media[m.media.path] = m.media.url;
      apply(m.kind, m.key, m.value);
    }
  });

  // say hello to each address the editor may be at; only the real one receives it
  function hello() {
    ALLOWED.forEach(function (o) {
      try {
        window.parent.postMessage({ source: 'hek-frame', type: 'ready' }, o);
      } catch (err) {
        /* not this one */
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hello);
  else hello();
})();
