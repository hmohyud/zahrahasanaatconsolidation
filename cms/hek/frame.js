/**
 * Runs inside the EDITOR'S COPY of a Humrahe Khair page (never on the real
 * site). It lets an editor click a piece of text and type, and reports each
 * change to the editor as plain data. It holds no sign-in and cannot save
 * anything itself: it only talks to the editor's own address, and the editor
 * checks everything it is told before storing it.
 *
 * While something is being published the editor says the page is locked:
 * nothing can then be typed or changed here, so the page shows exactly what
 * is on its way. Whatever part of the changes cannot be shown as stored is
 * reported, so that it cannot be published unseen.
 */
(function () {
  'use strict';
  // Set on this script's own tag when the copy was made (cms/hek/export.mjs):
  // the addresses the editor may be at, and the fingerprint of the page the copy was made from.
  var me = document.currentScript;
  var ALLOWED = ((me && me.getAttribute('data-cms-editors')) || '').split(' ').filter(Boolean);
  var BASE = (me && me.getAttribute('data-cms-base')) || '';
  if (window.parent === window || !ALLOWED.length) return;

  var editor = null; // the editor's address, fixed by its first message
  var INLINE = ['b', 'strong', 'i', 'em', 'u', 'small', 'sup', 'sub'];
  var original = { text: {}, link: {}, img: {} }; // what each piece said before any change, by kind
  var media = {};
  var active = false;
  var locked = false; // something is being published: look, do not touch

  function send(msg) {
    msg.source = 'hek-frame';
    if (editor) window.parent.postMessage(msg, editor);
  }
  function find(kind, key) {
    var name = kind === 'text' ? 'data-cms' : kind === 'link' ? 'data-cms-link' : 'data-cms-img';
    return /^[tli]-[a-f0-9]{10}(-[0-9]{1,3})?$/.test(key) ? document.querySelector('[' + name + '="' + key + '"]') : null;
  }
  // What could run something, or lead somewhere else than it says, has no place here either. (The editor holds every address
  // to all of cms/shared/urls.mjs before it stores it.)
  function safeLink(href) {
    if (typeof href !== 'string' || !href || /[\s<>"`\\]/.test(href.replace(/ /g, ''))) return false;
    var scheme = /^([a-zA-Z][a-zA-Z0-9+.\-]*):/.exec(href);
    return scheme ? ['https', 'mailto', 'tel'].indexOf(scheme[1].toLowerCase()) >= 0 : href.split(/[?#]/)[0].indexOf('//') < 0;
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
    (Array.isArray(nodes) ? nodes : []).forEach(function (n) {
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
  // whether the text sits inside a link (a link is then not read as one), as when a change is reported
  function inLinkOf(el) {
    return !!(el.parentElement && el.parentElement.closest('a'));
  }

  /* ---- applying changes */
  function remember(kind, key, el) {
    if (key in original[kind]) return;
    original[kind][key] = kind === 'text' ? tidy(read(el, false), true) : kind === 'link' ? el.getAttribute('href') : { src: el.getAttribute('src'), alt: el.getAttribute('alt') || '' };
  }
  // changed pieces are marked, so that a person checking the page can see where the changes are
  function mark(el, changed) {
    if (changed) el.setAttribute('data-cms-changed', '');
    else el.removeAttribute('data-cms-changed');
  }
  /**
   * Shows one change on the page. Answers 'missing' when the page has no such
   * piece, and 'refused' when the piece is there but the page cannot show the
   * value exactly as it is stored (an address it will not use, a link where
   * there cannot be one, damaged data). The editor is told about both: what
   * cannot be seen here must not be published from here.
   */
  function apply(kind, key, value) {
    var el = find(kind, key);
    if (!el) return 'missing';
    remember(kind, key, el);
    var reset = value === null || value === undefined;
    var v = reset ? original[kind][key] : value;
    var shown = true;
    if (kind === 'text') {
      setText(el, v);
      shown = reset || (Array.isArray(v) && JSON.stringify(tidy(read(el, inLinkOf(el)), true)) === JSON.stringify(tidy(v, true)));
    } else if (kind === 'link') {
      if (safeLink(v)) el.setAttribute('href', v);
      else shown = false;
    } else if (!v || typeof v !== 'object') shown = false;
    else {
      if (v.src !== undefined && v.src !== null) {
        // Only a picture that is the site's own file (or one the editor has just handed over) is put on
        // the page. One kept at another address could be swapped after it was looked at, so it is never
        // fetched here: it counts as not shown.
        if (typeof v.src === 'string' && safeImage(v.src) && v.src.indexOf('images/') === 0) {
          el.removeAttribute('srcset');
          el.setAttribute('src', media[v.src] || v.src);
        } else shown = false;
      }
      if (v.alt !== undefined && v.alt !== null) {
        if (typeof v.alt === 'string') el.setAttribute('alt', v.alt);
        else shown = false;
      }
    }
    mark(el, !reset);
    return shown ? 'ok' : 'refused';
  }
  function applyAll(changes) {
    var result = { missing: [], refused: [] };
    ['text', 'links', 'images'].forEach(function (group) {
      var kind = group === 'text' ? 'text' : group === 'links' ? 'link' : 'img';
      var set = changes && changes[group];
      if (!set || typeof set !== 'object') return;
      Object.keys(set).forEach(function (key) {
        var how;
        try {
          how = apply(kind, key, set[key]);
        } catch (err) {
          how = 'refused'; // damaged data must never stop the rest from being shown and reported
        }
        if (how !== 'ok') result[how].push(key);
      });
    });
    return result;
  }

  /* ---- editing */
  var timers = {};
  var typed = {}; // the pieces that something was typed in since they were reported
  function report(el) {
    var key = el.getAttribute('data-cms');
    if (locked || !typed[key]) return;
    typed[key] = false;
    var nodes = tidy(read(el, inLinkOf(el)), true);
    var changed = JSON.stringify(nodes) !== JSON.stringify(original.text[key]);
    mark(el, changed);
    send({ type: 'text', key: key, nodes: nodes, changed: changed });
  }
  var listening = {}; // the pieces already listened to: after a lock a piece is opened again, but listened to only once
  function startEditing(el) {
    if (locked) return;
    var key = el.getAttribute('data-cms');
    remember('text', key, el);
    if (el.isContentEditable) return;
    el.setAttribute('contenteditable', 'true');
    el.setAttribute('spellcheck', 'true');
    if (!listening[key]) listen(el, key);
    el.focus();
  }
  function listen(el, key) {
    listening[key] = true;
    // only what a person really typed is reported: an event made up by a script is not an edit
    el.addEventListener('input', function (e) {
      if (!e.isTrusted) return;
      typed[key] = true;
      clearTimeout(timers[key]);
      timers[key] = setTimeout(function () { report(el); }, 300);
    });
    el.addEventListener('blur', function (e) {
      if (!e.isTrusted) return;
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
  }
  var selected = null;
  function select(kind, el) {
    if (selected) selected.removeAttribute('data-cms-selected');
    selected = el;
    el.setAttribute('data-cms-selected', '');
    var key = el.getAttribute(kind === 'link' ? 'data-cms-link' : 'data-cms-img');
    remember(kind, key, el);
    // only which piece was clicked: what it says and where it goes the editor takes from what is stored
    send({ type: 'select', kind: kind, key: key });
  }
  // Tells the editor, at most every few seconds, that someone is at the page (reading, scrolling or
  // typing), so that its idle sign-out does not take a person at work for an empty chair.
  var lastActive = 0;
  function stillHere(e) {
    if (!e.isTrusted || !editor) return;
    var now = Date.now();
    if (now - lastActive < 5000) return;
    lastActive = now;
    send({ type: 'active' });
  }
  var style = null;
  function restyle() {
    if (!style) {
      style = document.createElement('style');
      document.head.appendChild(style);
    }
    // a locked page shows where the changes are and nothing that invites typing
    style.textContent =
      (locked
        ? '[data-cms-link],[data-cms-img]{cursor:pointer}'
        : '[data-cms]{cursor:text;min-width:1ch}[data-cms-img]{cursor:pointer}' +
          '[data-cms]:hover{outline:2px dashed rgba(216,155,43,.95);outline-offset:3px}' +
          '[data-cms]:focus{outline:2px solid #d89b2b;outline-offset:3px}' +
          '[data-cms-img]:hover{outline:3px dashed rgba(216,155,43,.95);outline-offset:-3px}') +
      '[data-cms-changed]{outline:2px dotted #2563eb;outline-offset:2px}' +
      '[data-cms-selected]{outline:3px solid #d89b2b !important}';
  }
  function activate() {
    if (active) return;
    active = true;
    document.addEventListener(
      'click',
      function (e) {
        var t = e.target;
        if (!t || !t.closest) return;
        if (t.closest('a')) {
          // links go nowhere while editing, and the page's own code does not go there either
          e.preventDefault();
          e.stopPropagation();
        }
        if (!e.isTrusted) return; // a click made up by a script selects and edits nothing
        var img = t.closest('[data-cms-img]');
        if (img) {
          e.preventDefault();
          return select('img', img);
        }
        var link = t.closest('[data-cms-link]');
        if (link) select('link', link);
        var unit = locked ? null : t.closest('[data-cms]');
        if (unit) startEditing(unit);
        if (!link && !unit) send({ type: 'select', kind: null });
      },
      true
    );
    // Undo and redo belong to the editor, which keeps the page's history in useful steps (not a letter at a time)
    document.addEventListener(
      'keydown',
      function (e) {
        if (!e.isTrusted || !(e.ctrlKey || e.metaKey) || e.altKey) return;
        var k = String(e.key || '').toLowerCase();
        if (k !== 'z' && k !== 'y') return;
        e.preventDefault();
        e.stopPropagation();
        send({ type: k === 'y' || e.shiftKey ? 'redo' : 'undo' });
      },
      true
    );
    // a form in the editor's copy is never sent: not by the browser, and not by the page's own code either
    document.addEventListener('submit', function (e) { e.preventDefault(); e.stopPropagation(); }, true);
    ['pointerdown', 'keydown', 'scroll'].forEach(function (type) {
      window.addEventListener(type, stillHere, { capture: true, passive: true });
    });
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
      locked = m.locked === true;
      if (locked) {
        var open = document.querySelectorAll('[data-cms][contenteditable]');
        for (var i = 0; i < open.length; i++) open[i].removeAttribute('contenteditable');
      }
      restyle();
      activate();
      var result = applyAll(m.changes);
      // which copy of the page this is, and every stored change that is not on show exactly as stored
      send({ type: 'applied', base: BASE, missing: result.missing, refused: result.refused });
    } else if (m.type === 'set' && !locked) {
      if (m.media && /^images\/cms\/[a-f0-9]{40}\.(webp|jpg)$/.test(m.media.path) && /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(m.media.url)) media[m.media.path] = m.media.url;
      // the editor is told whether the page now shows the value, so it never counts on a change the page did not take
      var how;
      try {
        how = apply(m.kind, m.key, m.value);
      } catch (err) {
        how = 'refused';
      }
      send({ type: 'shown', key: m.key, how: how });
      var el = m.see === true && find(m.kind, m.key);
      var box = el && el.getBoundingClientRect();
      if (box && (box.top < 0 || box.bottom > window.innerHeight)) el.scrollIntoView({ block: 'center' });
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
