/* Zahra Hasanaat — shared site behavior */
(function () {
  'use strict';

  var root = new URL('.', document.currentScript.src).href; // where the site is
  var html = document.documentElement;
  html.classList.add('js');

  /* The page brought the styles it needs; the whole sheet takes over once it is there (scripts/page-styles.mjs) */
  document.querySelectorAll('link[rel="stylesheet"][media="print"]').forEach(function (link) {
    function use() { link.media = 'all'; }
    if (link.sheet) use(); else link.addEventListener('load', use);
  });

  /* What changes the page as it was drawn. On the website that is at once; in `npm run dev` React first has to take the
     page over, for it wants to find it as it was, and then says so (pages/_app.tsx) */
  function whenDrawn(change) {
    if (document.getElementById('__NEXT_DATA__')) document.addEventListener('drawn', change, { once: true });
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
  var narrow = window.matchMedia('not all and (min-width: 60em)');

  /* The names that open a list: on a phone all that have one, on a wide screen only those in the bar */
  function opens() { return narrow.matches ? '#mainNav .has-submenu > a' : '#mainNav .menu > .has-submenu > a'; }

  function setOpen(li, open) {
    li.classList.toggle('expanded', open);
    li.firstElementChild.setAttribute('aria-expanded', open);
  }
  function closeLists(but) {
    document.querySelectorAll('#mainNav .expanded').forEach(function (li) { if (li !== but) setOpen(li, false); });
  }

  function showMenu(open) {
    if (html.classList.contains('nav-open') === open) return;
    html.classList.toggle('nav-open', open);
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
  setRoles();
  narrow.addEventListener('change', function () { closeAll(); setRoles(); });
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
  var search;
  var tries = 0;
  function fetchSearch() {
    // Firefox remembers a file that it could not get, so the next try asks for it under another address
    search = search || import(root + 'search.js' + (tries ? '?' + tries : '')).catch(function () { search = null; tries++; });
  }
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

  /* ---------- links to the contribution page ----------
     The page's own script opens them in a small window (components/blocks/links.tsx) */
  if (document.querySelector('a[data-dx-contribute]')) {
    var embed = document.createElement('script');
    embed.src = 'https://contribute.zahrahasanaat.org/embed.js';
    document.body.appendChild(embed);
  }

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

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- impact counters ---------- */
  var counters = document.querySelectorAll('[data-count]');
  if (counters.length && 'IntersectionObserver' in window && !reduceMotion) {
    var counted = false;
    var section = counters[0].closest('section') || document.body;
    var co = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting && !counted) {
          counted = true;
          counters.forEach(function (el) {
            var target = parseInt(el.getAttribute('data-count'), 10) || 0;
            var suffix = el.getAttribute('data-suffix') || '';
            var startTime = null;
            function step(ts) {
              if (!startTime) startTime = ts;
              var p = Math.min((ts - startTime) / 1800, 1);
              var eased = 1 - Math.pow(1 - p, 3);
              el.textContent = Math.floor(eased * target) + suffix;
              if (p < 1) requestAnimationFrame(step);
              else el.textContent = target + suffix;
            }
            requestAnimationFrame(step);
          });
          co.unobserve(entry.target);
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
     returns to it. The first story shown is the large one. */
  var themes = document.getElementById('storyThemes');
  if (themes) {
    var themeButtons = [].slice.call(themes.querySelectorAll('.theme'));
    var storyCards = [].slice.call(document.querySelectorAll('#storyList .story-card'));
    var chosen = themeButtons[0];
    // says how many stories are left
    var shownNote = document.createElement('p');
    shownNote.className = 'sr-only';
    shownNote.setAttribute('role', 'status');
    document.body.appendChild(shownNote);
    var showTheme = function (button) {
      var theme = button.getAttribute('data-theme');
      var shown = storyCards.filter(function (card) {
        card.hidden = theme !== 'all' && card.getAttribute('data-themes').split('|').indexOf(theme) < 0;
        card.classList.remove('story-card--lead');
        return !card.hidden;
      });
      if (shown[0]) shown[0].classList.add('story-card--lead');
      themeButtons.forEach(function (b) { b.setAttribute('aria-pressed', b === button); });
      document.getElementById('storiesEmpty').hidden = shown.length > 0;
      chosen = button;
      return shown.length;
    };
    themeButtons.forEach(function (button) {
      button.addEventListener('click', function () {
        var theme = button.getAttribute('data-theme');
        var count = showTheme(button);
        shownNote.textContent = button.firstElementChild.textContent + ': ' + count + (count === 1 ? ' story' : ' stories');
        history.replaceState(history.state, '', theme === 'all' ? location.pathname : '#theme=' + encodeURIComponent(theme));
      });
    });
    var fromAddress = function () {
      var theme = 'all';
      try { theme = decodeURIComponent((/^#theme=(.+)$/.exec(location.hash) || [])[1] || 'all'); } catch (e) { /* a broken address shows everything */ }
      var button = themeButtons.filter(function (b) { return b.getAttribute('data-theme') === theme; })[0];
      if (button && button !== chosen) showTheme(button);
    };
    fromAddress();
    window.addEventListener('hashchange', fromAddress);
  }

  /* ---------- photo viewer ----------
     Opens a photo large. The arrows, the arrow keys or a swipe go through the page's other photos;
     Escape, the Back button, a swipe down or a tap anywhere else closes it. */
  var photos = [].slice.call(document.querySelectorAll('.page-content img, .feature-media img'))
    .filter(function (img) { return !img.closest('a, .carousel'); });
  if (photos.length && window.HTMLDialogElement) {
    var icon = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="' + d + '"/></svg>'; };
    var viewer = document.createElement('dialog');
    viewer.className = 'lightbox';
    viewer.setAttribute('aria-label', 'Photo');
    viewer.innerHTML =
      '<figure><img alt=""><figcaption aria-live="polite"></figcaption></figure>' +
      '<button class="lightbox-close" aria-label="Close photo">' + icon('M5 5l14 14M19 5L5 19') + '</button>' +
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
      if (count) count.textContent = now + 1 + ' / ' + photos.length;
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
      img.tabIndex = 0;
      img.setAttribute('role', 'button');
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
  if (heroBg && !reduceMotion) {
    var ticking = false;
    window.addEventListener('scroll', function () {
      if (!ticking) {
        requestAnimationFrame(function () {
          var y = Math.min(window.scrollY, 700) * 0.28;
          heroBg.style.transform = 'scale(1.06) translateY(' + y.toFixed(1) + 'px)';
          ticking = false;
        });
        ticking = true;
      }
    }, { passive: true });
  }
})();
