/* Zahra Hasanaat — shared site behavior */
(function () {
  'use strict';

  var own = new URL(document.currentScript.src); // the page asks for it with a mark of its version (scripts/finish-build.mjs)
  var root = new URL('.', own).href; // where the site is
  var html = document.documentElement;
  html.classList.add('js');

  /* What the visitor chose under the cog in the bar (public/view.js). The site editor's preview has none of it */
  var view = window.zhView || { ask: String, has: function () { return false; }, any: function () { return false; }, apply: function () {} };
  var lessMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var calm = { get matches() { return lessMotion.matches || view.has('still'); } };
  view.apply(); // to what has come since the page began

  /* Numbers that are written in here have the figures of the language that the page is in (public/languages.js) */
  function numbered(words) { return window.zhNumbered ? window.zhNumbered(words) : words; }

  /* Two words that end a paragraph together (lib/words.tsx) may be too long for one line of larger letters */
  function untie() {
    if (view.has('larger') || view.has('largest')) document.querySelectorAll('#main p').forEach(function (p) {
      var end = p.lastChild;
      if (end && end.nodeType === 3) end.data = end.data.replace(/(\S+)\u00a0(\S+)$/, function (both, one, two) { return both.length > 18 ? one + ' ' + two : both; });
    });
  }
  untie();
  document.addEventListener('view', untie);

  /* A file that only some visitors need. Firefox remembers one that it could not get, so the next try asks for it under another address */
  function onDemand(name) {
    var file;
    var tries = 0;
    return function () {
      file = file || import(root + name + own.search + (tries ? '#' + tries : '')).catch(function () { file = null; tries++; });
      return file;
    };
  }

  /* The page brought the styles it needs; the whole sheet takes over once it is there (scripts/page-styles.mjs) */
  var dressed = Promise.all([].map.call(document.querySelectorAll('link[rel="stylesheet"][media="print"]'), function (link) {
    return new Promise(function (done) {
      function use() {
        view.apply();
        // Safari reads it anew when the link changes, and until then would show it as it was written: to whoever chose something under the cog it is the sheet that changes
        if (link.sheet && view.any()) link.sheet.media.mediaText = 'all';
        else if (link.media !== 'all') link.media = 'all';
        done();
      }
      link.addEventListener('load', use);
      link.addEventListener('error', done);
      if (link.sheet) use();
    });
  }));

  /* What changes the page as it was drawn. On the website that is at once. In `npm run dev` and in the site editor's preview
     React draws the page, which it wants to find as it was: there it is every time that it has done so ("drawn" comes from
     pages/_app.tsx and cms/frame/SiteFrame.tsx) */
  function whenDrawn(change) {
    if (document.getElementById('__NEXT_DATA__')) document.addEventListener('drawn', change);
    else change();
  }

  /* What covers the page reaches over the place of the scroll bar; the page keeps its width under it (styles/shell.css) */
  function cover(on) {
    if (on && !html.classList.contains('covered')) html.style.setProperty('--bar', window.innerWidth - html.clientWidth + 'px');
    html.classList.toggle('covered', on);
  }

  /* While the menu covers the page, the page stands still, out of reach of the keyboard and screen readers */
  function setBehind(selector, away) {
    cover(away);
    document.querySelectorAll(selector).forEach(function (el) { el.inert = away; });
  }

  /* ---------- the menu ----------
     On a wide screen a row of names, some with a panel that hangs down from them. On a narrow one it covers the
     page, and lists open in place. It listens on the document, so that it also works in the site editor,
     which draws the bar after this has run. */
  var narrow;

  /* The names that open a list: on a phone all that have one, on a wide screen only those in the bar */
  function opens() { return narrow.matches ? '#mainNav .has-submenu > a' : '#mainNav .menu > .has-submenu > a'; }

  function setOpen(li, open) {
    li.classList.toggle('expanded', open);
    li.firstElementChild.setAttribute('aria-expanded', open);
  }
  function closeLists(but) {
    document.querySelectorAll('#mainNav .expanded').forEach(function (li) { if (li !== but) setOpen(li, false); });
  }

  /* On the way from the open menu to another page the one that lies behind the menu would shine through for a moment: it stays unseen,
     until someone comes back to it, for a browser may have kept the page just as it was left */
  window.addEventListener('pageswap', function (e) { if (e.viewTransition && html.classList.contains('nav-open')) html.classList.add('leaves-by-menu'); });
  window.addEventListener('pageshow', function () { html.classList.remove('leaves-by-menu'); });

  var watcher; // while the menu covers the page, the Back button of an Android phone closes it, instead of leaving the page
  function showMenu(open) {
    if (html.classList.contains('nav-open') === open) return;
    html.classList.toggle('nav-open', open);
    if (watcher) { watcher.destroy(); watcher = null; }
    if (open && window.CloseWatcher) {
      watcher = new CloseWatcher();
      watcher.onclose = function () { watcher = null; showMenu(false); };
    }
    var toggle = document.getElementById('navToggle');
    toggle.setAttribute('aria-expanded', open);
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    // the section that this page belongs to is open
    if (open) document.querySelectorAll('#mainNav .has-submenu > [aria-current]').forEach(function (name) { setOpen(name.parentElement, true); });
    // once the menu is on the screen, for on a long page this takes a slow phone a moment
    requestAnimationFrame(function () {
      setTimeout(function () { setBehind('.skip-link, #main, .site-footer', html.classList.contains('nav-open')); });
    });
  }

  /* A link that opens something is a button to screen readers */
  function setRoles() {
    document.querySelectorAll('#navToggle, #mainNav .has-submenu > a').forEach(function (link) {
      if (link.matches('#navToggle, ' + opens())) {
        link.setAttribute('role', 'button');
        link.setAttribute('aria-expanded', 'false');
      } else {
        link.removeAttribute('role');
        link.removeAttribute('aria-expanded');
      }
    });
  }
  function closeAll() { showMenu(false); closeLists(); }
  function refold() { closeAll(); setRoles(); }
  /* asked anew when someone has chosen larger letters, for which there is less room */
  function askWidth() {
    var was = narrow && narrow.matches;
    if (narrow) narrow.removeEventListener('change', refold);
    narrow = window.matchMedia(view.ask('not all and (min-width: 60em)'));
    narrow.addEventListener('change', refold);
    if (narrow.matches !== was) refold();
  }
  askWidth();
  document.addEventListener('view', askWidth);
  window.addEventListener('hashchange', closeAll); // a link to a place on this very page
  window.addEventListener('pageshow', function (e) { if (e.persisted) closeAll(); }); // back from another page
  if (location.hash === '#mainNav') showMenu(true); // it was tapped before this had loaded

  var byMouse = false; // what the visitor used last
  document.addEventListener('pointerdown', function (e) {
    byMouse = e.pointerType === 'mouse';
    if (!narrow.matches && !e.target.closest('#mainNav')) closeLists();
  }, true);

  document.addEventListener('click', function (e) {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return; // to a new tab
    if (e.target.closest('#navToggle')) {
      e.preventDefault();
      showMenu(!html.classList.contains('nav-open'));
      return;
    }
    if (e.target.closest('.header-search')) showMenu(false);
    var name = e.target.closest(opens());
    if (name) {
      e.preventDefault();
      var li = name.parentElement;
      // the mouse has already opened the panel by pointing at the name, so its click leaves it open
      setOpen(li, (byMouse && !narrow.matches) || !li.classList.contains('expanded'));
      if (!narrow.matches) closeLists(li);
    }
  }, true);

  /* The panel follows the mouse, a moment later: crossing the bar opens nothing, and a slip closes nothing */
  var soon;
  function follow(li) {
    clearTimeout(soon);
    if (!li && !document.querySelector('#mainNav .expanded')) return;
    soon = setTimeout(function () {
      closeLists(li);
      if (li && li.classList.contains('has-submenu')) setOpen(li, true);
    }, li ? 90 : 300);
  }
  document.addEventListener('pointerover', function (e) {
    if (e.pointerType === 'mouse' && !narrow.matches) follow(e.target.closest('#mainNav .menu > li'));
  });
  html.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && !narrow.matches) follow(null); });

  /* The keyboard closes a panel by leaving it, and everything with Escape, which leads back to where it was opened */
  document.addEventListener('focusin', function (e) {
    if (!narrow.matches && !e.target.closest('#mainNav .expanded')) closeLists();
  });
  document.addEventListener('keydown', function (e) {
    byMouse = false;
    if (e.key === ' ' && e.target.closest('#navToggle, ' + opens())) {
      e.preventDefault(); // buttons answer to the space bar
      e.target.click();
    }
    if (e.key !== 'Escape') return;
    var open = document.querySelector('#mainNav .menu > .expanded');
    if (html.classList.contains('nav-open')) {
      showMenu(false);
      document.getElementById('navToggle').focus();
    } else if (open) {
      if (open.contains(document.activeElement)) open.firstElementChild.focus();
      closeLists();
    }
  }, true);

  /* ---------- the search ----------
     The lens opens a sheet to search from right here. public/search.js looks for what is typed there; it is fetched when
     a finger, the mouse or the keyboard comes to the lens. Until it is there, and without it, the field leads to the
     search page. (The site editor draws the bar after this has run: there the lens is a plain link.) */
  var lens = document.querySelector('.header-search');
  var sheet = document.querySelector('.search-sheet');
  var fetchSearch = onDemand('search.js');
  document.querySelectorAll('.search').forEach(function (form) { form.addEventListener('input', fetchSearch); });
  whenDrawn(function () { if (document.querySelector('main .search, [data-closest]')) fetchSearch(); });

  if (sheet && sheet.showModal) {
    ['pointerover', 'focus', 'click'].forEach(function (type) { lens.addEventListener(type, fetchSearch); });
    lens.addEventListener('click', function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return; // to a new tab
      e.preventDefault();
      var field = document.querySelector('main .search input'); // the search page has its own
      if (!field) {
        cover(true);
        sheet.showModal();
        field = sheet.querySelector('input');
      }
      field.focus();
    });
    // the cross closes it, and so do a click beside it and a result that is on this very page
    sheet.addEventListener('click', function (e) {
      var link = e.target.closest('a');
      if (e.target === sheet || e.target.closest('.search-close') || (link && link.host === location.host && link.pathname === location.pathname)) sheet.close();
    });
    sheet.addEventListener('close', function () { cover(false); });
  }

  /* A panel that hangs from a sign in the bar. It closes when one goes on elsewhere, with a finger, the mouse or the keyboard */
  function hang(sign, panel) {
    function leave(e) {
      if (e.type === 'keydown') {
        if (e.key !== 'Escape') return;
        open(false);
        sign.focus();
      } else if (!panel.contains(e.target) && !sign.contains(e.target)) open(false);
    }
    function open(on) {
      panel.hidden = !on;
      sign.setAttribute('aria-expanded', on);
      ['pointerdown', 'focusin', 'keydown'].forEach(function (type) { document[on ? 'addEventListener' : 'removeEventListener'](type, leave, true); });
    }
    return open;
  }

  /* ---------- the languages ----------
     Where the menu is a row, a globe beside it opens the list of them; a folded menu ends with it. Google translates the page:
     public/languages.js has it do that, and is only fetched for whoever chooses a language. (In the site editor a press on
     the globe leads to its words) */
  if (/\.translate\.goog$/.test(location.hostname)) { // Google's own copy of the page has Google's own list
    [].forEach.call(document.querySelectorAll('.header-globe, .languages'), function (el) {
      var bar = el.matches('.header-globe') && el.closest('.site-header');
      if (bar) bar.className = bar.className.replace(/signs--\d/, function (sign) { return 'signs--' + (sign.slice(-1) - 1); }); // the others move up
      el.remove();
    });
  }
  var globe = document.querySelector('.header-globe');
  if (!globe && view.language && view.language()) { // it was chosen while there was a globe
    try { localStorage.removeItem('zahra-hasanaat:language'); } catch (e) { /* then nothing was kept either */ }
    html.classList.remove('words-turn');
  }
  if (globe && window.zhView) {
    var fetchLanguages = onDemand('languages.js');
    var names = document.getElementById('languages');
    var openNames = hang(globe, names);
    var spoken = view.language();
    var speak = function (now) {
      fetchLanguages().then(function (got) {
        if (got) return got.default(spoken, now);
        html.classList.remove('words-turn');
        return '';
      }).then(function (code) { spoken = code; }); // it may have come to nothing
    };
    globe.addEventListener('click', function () { openNames(names.hidden); });
    document.addEventListener('click', function (e) {
      var name = e.target.closest('[data-language]');
      if (!name) return;
      // the list is gone with this, and the keyboard goes on from what opened it
      if (name === document.activeElement) (names.contains(name) ? globe : document.getElementById('navToggle')).focus();
      openNames(false);
      showMenu(false);
      if (name.dataset.language === spoken && spoken === view.language()) return; // (one that failed on this page is tried again on the next)
      spoken = name.dataset.language;
      speak(true);
    });
    if (spoken) speak();
    // back to a page that was left in another language
    window.addEventListener('pageshow', function (e) { if (e.persisted && view.language() !== spoken) location.reload(); });
  }

  /* ---------- the cog ----------
     It opens a small panel: larger letters, more contrast and the like. public/settings.js has it; that too is only fetched when
     someone comes to the cog. (In the site editor a press on it leads to its words) */
  var cog = document.querySelector('.header-view');
  var fetchSettings = onDemand('settings.js');
  if (cog && window.zhView) {
    ['pointerover', 'focus'].forEach(function (type) { cog.addEventListener(type, fetchSettings); });
    var waits;
    cog.addEventListener('click', function () {
      showMenu(false);
      if (waits) return; // on a slow line a second press would close it at once
      waits = true;
      Promise.all([fetchSettings(), dressed]).then(function (got) { waits = false; if (got[0]) got[0].default(cog, hang); });
    });
  }

  /* ---------- links to the contribution page ----------
     The page's own script opens them in a small window (components/blocks/links.tsx) */
  if (document.querySelector('a[data-dx-contribute]')) {
    var embed = document.createElement('script');
    embed.src = 'https://contribute.zahrahasanaat.org/embed.js';
    document.body.appendChild(embed);
  }

  /* ---------- what moves in the pages themselves ----------
     The components only draw it. An element that is to move says how in data-moves, and here is what that means. */
  function start(film) { film.play().catch(function () { /* where a film may not start on its own, its button does it */ }); }
  var moves = {
    /* The cover of a film, a link to it. Nothing is asked of the place where the film is until the cover is pressed;
       then the player takes its place */
    film: function (cover) {
      function play(e) {
        if (e.defaultPrevented) return; // in the site editor a press opens its settings
        if (e.ctrlKey || e.metaKey || e.shiftKey) return; // to a new tab
        e.preventDefault();
        var youtube = /^https:[/][/]www[.]youtube[.]com[/]watch[?]v=([\w-]+)$/.exec(cover.href);
        var player = document.createElement(youtube ? 'iframe' : 'video');
        if (youtube) {
          player.src = 'https://www.youtube-nocookie.com/embed/' + youtube[1] + '?autoplay=1&playsinline=1&rel=0';
          player.title = cover.getAttribute('aria-label').replace(/^Play video(: )?/, '') || 'Video';
          player.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
          player.referrerPolicy = 'strict-origin-when-cross-origin';
        } else {
          var photo = cover.querySelector('img');
          if (photo) player.poster = photo.currentSrc || photo.src;
          player.src = cover.href;
          player.controls = true;
          player.setAttribute('playsinline', '');
        }
        var place = document.createElement('div');
        place.className = 'video-player';
        place.append(player);
        cover.replaceWith(place);
        player.focus();
        if (!youtube) start(player);
      }
      // one without a title is called after the heading it stands under
      if (cover.getAttribute('aria-label') === 'Play video') {
        var part = cover.closest('.part');
        var heading = part && part.querySelector('h2, h3');
        if (!heading || heading.textContent.length > 80) heading = document.querySelector('h1');
        if (heading) cover.setAttribute('aria-label', 'Play video: ' + heading.textContent.trim());
      }
      cover.setAttribute('role', 'button');
      cover.addEventListener('click', play);
      cover.addEventListener('keydown', function (e) { if (e.key === ' ') play(e); });
    },

    /* Photos to page through. The bar under them goes on by as many as are in view and says which ones they are; there is
       none where all of them fit */
    carousel: function (carousel) {
      var track = carousel.firstElementChild;
      var bar = track.nextElementSibling;
      var slides = [].slice.call(track.children);
      var numbers = bar.querySelector('p').firstChild;
      var slider = bar.querySelector('input');
      var back = bar.querySelector('button');
      var on = back.nextElementSibling;
      var first, last, end; // the first and the last one in view, and the last that can stand first
      var said; // about them

      function startOf(slide) { return slide.offsetLeft - slides[0].offsetLeft; }
      function look() {
        var before = parseFloat(getComputedStyle(track).paddingLeft);
        var room = track.scrollWidth - track.clientWidth;
        var firstAt = function (scrolled) {
          var i = slides.findIndex(function (slide) { return startOf(slide) >= scrolled - before - 2; });
          return i < 0 ? slides.length - 1 : i;
        };
        var until = track.scrollLeft - before + track.clientWidth + 2;
        first = firstAt(track.scrollLeft);
        last = Math.max(first, slides.filter(function (slide) { return startOf(slide) + slide.offsetWidth <= until; }).length - 1);
        end = firstAt(room);

        var inView = (last > first ? first + 1 + '\u2013' : '') + (last + 1);
        var now = [inView, end, room > 2].join();
        if (now === said) return;
        said = now;
        bar.hidden = room <= 2;
        numbers.data = numbered(inView + ' ');
        slider.max = end;
        slider.value = Math.min(first, end);
        slider.setAttribute('aria-valuetext', numbered(inView + ' / ' + slides.length));
        back.setAttribute('aria-disabled', first === 0);
        on.setAttribute('aria-disabled', last === slides.length - 1);
      }
      function goTo(i, behavior) {
        track.scrollTo({ left: startOf(slides[Math.max(0, Math.min(i, end))]), behavior: calm.matches ? 'auto' : behavior });
      }
      function goBack() { goTo(first - (last - first + 1), 'smooth'); }
      function goOn() { goTo(last + 1, 'smooth'); }
      function enlarge() { slides[first].querySelector('img').click(); } // the photo viewer below opens it

      back.addEventListener('click', goBack);
      on.addEventListener('click', goOn);
      slider.addEventListener('input', function () { goTo(+slider.value, 'auto'); });
      track.addEventListener('keydown', function (e) {
        var does = { ArrowLeft: goBack, ArrowRight: goOn, Enter: enlarge }[e.key];
        if (!does || e.defaultPrevented) return;
        e.preventDefault();
        does();
      });
      track.addEventListener('scroll', look, { passive: true });
      if (window.ResizeObserver) {
        var resized = new ResizeObserver(look); // also when a photo has loaded and shows its shape
        [track].concat(slides).forEach(function (el) { resized.observe(el); });
      } else look();
    },

    /* The form of another site, in its iframe. All that can be known of it here is that it has opened, and that somebody goes
       into it: then it gets more room, unless its height was chosen */
    form: function (form) {
      function opened() { form.previousElementSibling.hidden = true; }
      function look() {
        setTimeout(function () {
          if (document.activeElement === form && !form.style.height) form.closest('section').classList.add('portal--used');
        });
      }
      form.addEventListener('load', opened);
      if (form.contentDocument === null) opened(); // it was here before this script, and its page cannot be looked into
      window.addEventListener('blur', look); // this window loses the focus to it
      look();
    },

    /* The silent film behind the title, and the button that stops it. Some phones never start a film on their own (low
       battery, data saver) and say nothing about it */
    backdrop: function (film) {
      var button = film.parentElement.querySelector('button');
      function show() {
        button.setAttribute('aria-label', (film.paused ? 'Play' : 'Pause') + ' the background film');
        button.querySelector('path').setAttribute('d', film.paused ? 'M3 1.2v9.6L10.6 6z' : 'M2.6 1.5h2.2v9H2.6zM7.2 1.5h2.2v9H7.2z');
      }
      film.addEventListener('play', show);
      film.addEventListener('pause', show);
      afterLoad(function () { setTimeout(show, 2500); });
      button.addEventListener('click', function () { if (film.paused) start(film); else film.pause(); });
    }
  };
  var awake = new WeakSet();
  whenDrawn(function () {
    document.querySelectorAll('[data-moves]').forEach(function (el) {
      if (awake.has(el)) return;
      awake.add(el);
      moves[el.dataset.moves](el);
    });
  });

  /* The film at the top of the homepage waits for the rest of the page, which it would only slow
     down: until then its address stands in data-src */
  function afterLoad(then) {
    if (document.readyState === 'complete') then(); else window.addEventListener('load', then);
  }
  function fetchFilms() {
    if (view.has('still')) return;
    document.querySelectorAll('[data-src]').forEach(function (source) {
      if (source.getAttribute('src') === source.dataset.src) return;
      source.src = source.dataset.src;
      source.parentElement.load();
    });
  }
  whenDrawn(function () { afterLoad(fetchFilms); });
  /* it stands still as long as the visitor wants that */
  var stands = view.has('still');
  document.addEventListener('view', function () {
    if (view.has('still') === stands) return;
    stands = !stands;
    fetchFilms();
    document.querySelectorAll('video[autoplay]').forEach(function (film) { if (stands) film.pause(); else start(film); });
  });

  /* ---------- scroll reveal ---------- */
  var reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && reveals.length) {
    var ro = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          ro.unobserve(entry.target);
        }
      });
    // threshold 0 = reveal on first sight. A fractional threshold can never be
    // reached by an element taller than the viewport divided by it (at 0.08,
    // ~10,000px — a long article on a phone), which then stays invisible.
    }, { threshold: 0, rootMargin: '0px 0px -40px 0px' });
    reveals.forEach(function (el) { ro.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add('visible'); });
  }

  /* ---------- a moment in a drawing ----------
     Once, when somebody arrives at it: the lamps are lit in the doors of a lane, steam rises from the pot … What happens is
     said in styles/looks/moments.css. By itself a drawing shows how it is afterwards; only one that is still out of sight
     waits for its moment. They all stand on the foot of their section, so it begins when that has come into view. What
     moves or lights up is the section's ::after: where that has none, there is no moment (on a phone some have none).
     And there is none where React draws the page, which wants to find it as it was */
  var moments = document.querySelectorAll('[data-moment]');
  if (moments.length && 'IntersectionObserver' in window && 'CSSPropertyRule' in window && !calm.matches && !document.getElementById('__NEXT_DATA__')) {
    var arrival = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry, i) {
        var section = entry.target;
        if (entries.slice(i + 1).some(function (later) { return later.target === section; })) return; // passed so quickly that several are told at once: where it is now counts
        var box = entry.boundingClientRect;
        if (!section.classList.contains('waits')) {
          var tall = parseFloat(getComputedStyle(section, '::after').height); // of the drawing
          if (!(tall > 0) || (box.bottom - Math.min(tall, box.height) < window.innerHeight && box.bottom > 0)) arrival.unobserve(section); // seen already
          else section.classList.add('waits');
        } else if (entry.isIntersecting && box.bottom < window.innerHeight * 1.1) {
          arrival.unobserve(section);
          section.classList.replace('waits', 'arrives');
          if (getComputedStyle(section, '::after').animationName === 'none') section.classList.remove('arrives'); // none at this width
          // (or it is broken off, by a tablet that is turned, or by printing: then it is whole, and does not begin again)
          ['animationend', 'animationcancel'].forEach(function (name) {
            section.addEventListener(name, function (e) { if (e.target === section) section.classList.remove('arrives'); });
          });
        }
      });
    }, { threshold: Array.from({ length: 21 }, function (_, i) { return i / 20; }) });
    moments.forEach(function (section) { arrival.observe(section); });
  }

  /* ---------- drawings that are drawn ----------
     public/draw.js lays the gold of two of the homepage's drawings when they come into view. Without it they are simply whole */
  if (!calm.matches && 'IntersectionObserver' in window && !document.getElementById('__NEXT_DATA__') && document.querySelector('[data-draws]')) {
    import(root + 'draw.js' + own.search).catch(function () { /* they stay as they are */ });
  }

  /* ---------- impact counters ---------- */
  var counters = document.querySelectorAll('[data-count]');
  if (counters.length && 'IntersectionObserver' in window && !calm.matches) {
    var counted = false;
    var section = counters[0].closest('section') || document.body;
    var co = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting && !counted) {
          counted = true;
          co.unobserve(entry.target);
          if (calm.matches) return; // chosen since the page began: the numbers stand there
          counters.forEach(function (el) {
            var target = parseInt(el.getAttribute('data-count'), 10) || 0;
            var suffix = el.getAttribute('data-suffix') || '';
            var startTime = null;
            function step(ts) {
              if (!startTime) startTime = ts;
              var p = calm.matches ? 1 : Math.min((ts - startTime) / 1800, 1);
              var eased = 1 - Math.pow(1 - p, 3);
              el.textContent = numbered(Math.floor(eased * target) + suffix);
              if (p < 1) requestAnimationFrame(step);
              else el.textContent = numbered(target + suffix);
            }
            requestAnimationFrame(step);
          });
        }
      });
    }, { threshold: 0.3 });
    co.observe(section);
  }

  /* ---------- back to top ----------
     A plain link would change the address, which on the stories page holds the theme chosen */
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.to-top a')) return;
    e.preventDefault();
    window.scrollTo({ top: 0 });
    document.getElementById('main').focus({ preventScroll: true });
  });

  /* ---------- the stories page: one theme at a time ----------
     The theme is kept in the address (stories.html#theme=Medical), so that going back from a story
     returns to it. The first story shown is the large one. Like the menu it looks for its page each time. */
  function themeButtons() { return [].slice.call(document.querySelectorAll('#storyThemes .theme')); }
  function showTheme(button) {
    var theme = button.getAttribute('data-theme');
    var shown = [].slice.call(document.querySelectorAll('#storyList .story-card')).filter(function (card) {
      card.hidden = theme !== 'all' && card.getAttribute('data-themes').split('|').indexOf(theme) < 0;
      card.classList.remove('story-card--lead');
      return !card.hidden;
    });
    if (shown[0]) shown[0].classList.add('story-card--lead');
    themeButtons().forEach(function (b) { b.setAttribute('aria-pressed', b === button); });
    document.getElementById('storiesEmpty').hidden = shown.length > 0;
    return shown.length;
  }
  function themeFromAddress() {
    var theme = 'all';
    try { theme = decodeURIComponent((/^#theme=(.+)$/.exec(location.hash) || [])[1] || 'all'); } catch (e) { /* a broken address shows everything */ }
    var button = themeButtons().filter(function (b) { return b.getAttribute('data-theme') === theme; })[0];
    if (button && button.getAttribute('aria-pressed') !== 'true') showTheme(button);
  }
  // says how many stories are left
  var shownNote = document.createElement('p');
  shownNote.className = 'sr-only';
  shownNote.setAttribute('role', 'status');
  if (themeButtons().length) document.getElementById('storyList').insertAdjacentElement('beforebegin', shownNote); // (Google only translates what is near the window)
  document.addEventListener('click', function (e) {
    var button = e.target.closest('#storyThemes .theme');
    if (!button) return;
    var theme = button.getAttribute('data-theme');
    var count = showTheme(button);
    // (the name of the theme is a piece of its own: in another language it is translated already, and the number is not: languages.js)
    shownNote.textContent = count + (count === 1 ? ' story' : ' stories');
    var name = shownNote.appendChild(document.createElement('span'));
    name.setAttribute('translate', 'no');
    name.textContent = ': ' + button.firstElementChild.textContent;
    history.replaceState(history.state, '', theme === 'all' ? location.pathname : '#theme=' + encodeURIComponent(theme));
  });
  themeFromAddress();
  window.addEventListener('hashchange', themeFromAddress);

  /* ---------- photo viewer ----------
     Opens a photo large. The arrows, the arrow keys or a swipe go through the page's other photos;
     Escape, the Back button, a swipe down or a tap anywhere else closes it. (Cards with quotations are no photos.) */
  var photos = [].slice.call(document.querySelectorAll('.page-content img, .feature-media img'))
    .filter(function (img) { return !img.closest('a, .carousel--quotes'); });
  if (photos.length && window.HTMLDialogElement) {
    var icon = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="' + d + '"/></svg>'; };
    var viewer = document.createElement('dialog');
    viewer.className = 'lightbox';
    viewer.setAttribute('aria-label', 'Photo');
    viewer.innerHTML =
      '<figure><img alt=""><figcaption aria-live="polite"></figcaption></figure>' +
      '<button class="lightbox-close" aria-label="Close photo" autofocus>' + icon('M5 5l14 14M19 5L5 19') + '</button>' +
      (photos.length > 1
        ? '<button class="lightbox-prev" aria-label="Previous photo">' + icon('M15 4l-8 8 8 8') + '</button>' +
          '<button class="lightbox-next" aria-label="Next photo">' + icon('M9 4l8 8-8 8') + '</button>' +
          '<p class="lightbox-count" aria-live="polite"></p>'
        : '');
    document.body.appendChild(viewer);
    var caption = viewer.querySelector('figcaption');
    var count = viewer.querySelector('.lightbox-count');
    var now = 0;

    /* The same photo as large as the window allows. Until it arrives, the copy from the page stands in its place */
    var large = function (img) {
      var copy = new Image();
      var width = +img.getAttribute('width') || img.naturalWidth;
      var height = +img.getAttribute('height') || img.naturalHeight;
      if (width && height) {
        copy.style.setProperty('--w', width + 'px');
        copy.style.setProperty('--r', width / height);
      }
      if (img.currentSrc) copy.style.background = 'url("' + img.currentSrc + '") center / contain no-repeat';
      copy.sizes = '100vw';
      copy.srcset = img.srcset;
      copy.src = img.src;
      return copy;
    };
    var show = function (i) {
      now = (i + photos.length) % photos.length;
      var img = photos[now];
      var figure = img.closest('figure');
      var words = figure && figure.querySelectorAll('img').length === 1 && figure.querySelector('figcaption');
      var text = words ? words.textContent : img.alt;
      var copy = large(img);
      copy.alt = text === img.alt ? '' : img.alt;  // or it would be read out twice
      viewer.querySelector('img').replaceWith(copy);
      caption.textContent = text;
      caption.hidden = !text;
      if (count) count.textContent = numbered(now + 1 + ' / ' + photos.length);
      if (photos.length > 1) large(photos[(now + 1) % photos.length]);  // so that the next one is there at once
    };
    var openPhoto = function (i) {
      show(i);
      cover(true);
      viewer.showModal();
      history.pushState({ photo: true }, '');  // for the Back button to close
    };

    photos.forEach(function (img, i) {
      img.classList.add('zoomable');
      img.tabIndex = img.closest('[data-moves=carousel]') ? -1 : 0; // the row they stand in has the focus for all of them
      img.setAttribute('role', 'button');
      img.setAttribute('aria-haspopup', 'dialog');
      if (!img.alt) img.setAttribute('aria-label', 'Enlarge photo');
      img.addEventListener('click', function () { openPhoto(i); });
      img.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPhoto(i); }
      });
    });
    window.addEventListener('popstate', function () {
      if (viewer.open) viewer.close();
    });
    viewer.addEventListener('close', function () {
      if (history.state && history.state.photo) history.back();
      cover(false);
    });
    var press = function (e) {
      if (e.target.closest('.lightbox-prev')) show(now - 1);
      else if (e.target.closest('.lightbox-next')) show(now + 1);
      else viewer.close();
    };
    viewer.addEventListener('click', press);
    viewer.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') show(now + 1);
      else if (e.key === 'ArrowLeft') show(now - 1);
    });
    /* One finger turns the photos over. Once two have brought the photo closer, one moves it about */
    var from = null;
    var closer = function () { return window.visualViewport && window.visualViewport.scale > 1.05; };
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', function () { viewer.style.touchAction = closer() ? 'auto' : ''; });
    }
    viewer.addEventListener('touchstart', function (e) {
      from = e.touches.length > 1 || closer() ? null : e.touches[0];
    }, { passive: true });
    viewer.addEventListener('touchend', function (e) {
      if (!from) return;
      var x = e.changedTouches[0].clientX - from.clientX;
      var y = e.changedTouches[0].clientY - from.clientY;
      var far = Math.max(Math.abs(x), Math.abs(y));
      from = null;
      if (far > 10 && far < 50) return;
      e.preventDefault();  // a swipe is no click; and a tap soon after one gets none from the browser, so it counts here
      if (far <= 10) press(e);
      else if (Math.abs(x) > Math.abs(y)) show(now + (x < 0 ? 1 : -1));
      else if (y > 0) viewer.close();
    });
  }

  /* ---------- subtle hero parallax ---------- */
  var heroBg = document.querySelector('.hero--photo .hero-bg');
  if (heroBg) {
    var ticking = false;
    window.addEventListener('scroll', function () {
      if (!ticking && !calm.matches) {
        requestAnimationFrame(function () {
          var y = Math.min(window.scrollY, 700) * 0.28;
          heroBg.style.transform = 'scale(1.06) translateY(' + y.toFixed(1) + 'px)';
          ticking = false;
        });
        ticking = true;
      }
    }, { passive: true });
  }

  /* ---------- passing a story on ----------
     Under a finger the phone's own sheet opens, with WhatsApp and whatever else is there; under a mouse the story's address is
     copied, and the button says so for a moment. A browser that can do neither doesn't show it. */
  var passes = new WeakSet();
  whenDrawn(function () {
    var place = document.querySelector('[data-pass-on]');
    var sheet = navigator.share && window.matchMedia('(pointer: coarse)').matches;
    if (!place || passes.has(place) || (!sheet && !(navigator.clipboard && place.dataset.passOn))) return;
    passes.add(place);
    var button = place.firstElementChild;
    var words = button.lastElementChild; // they belong to React in the site editor: what the button says has a place of its own
    var says = button.appendChild(words.cloneNode(false));
    var back;
    function tell(isCopied) {
      says.textContent = place.lastElementChild.textContent = isCopied ? place.dataset.passOn : '';
      words.hidden = isCopied;
    }
    place.hidden = false;
    button.addEventListener('click', function (e) {
      if (e.defaultPrevented) return; // (in the site editor)
      var address = window.location.origin + window.location.pathname; // without what a newsletter or Facebook has put behind it
      if (sheet) {
        navigator.share({ title: document.querySelector('h1').textContent, url: address }).catch(function () {}); // closed again: nothing to do
        return;
      }
      navigator.clipboard.writeText(address).then(function () {
        clearTimeout(back);
        tell(true);
        back = setTimeout(tell, 2500, false);
      }, function () { window.prompt(words.textContent, address); });
    });
  });
})();
