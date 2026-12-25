/* Zahra Hasanaat — shared site behavior */
(function () {
  'use strict';

  var toggle = document.getElementById('navToggle');
  var nav = document.getElementById('mainNav');
  var overlay = document.getElementById('navOverlay');

  function isMobile() { return window.innerWidth < 1024; }
  document.documentElement.classList.add('js');

  /* Everything but the open menu or photo steps out of reach of the keyboard and screen readers */
  function setBehind(selector, away) {
    document.querySelectorAll(selector).forEach(function (el) { el.inert = away; });
  }

  /* ---------- mobile drawer ---------- */
  var BEHIND_MENU = '.skip-link, .site-title, .header-search, #main, .site-footer, #backToTop';
  function openNav() {
    if (!toggle || !nav || !overlay) return;
    toggle.classList.add('active');
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', 'Close menu');
    nav.classList.add('open');
    overlay.classList.add('visible');
    document.body.classList.add('nav-open');
    setBehind(BEHIND_MENU, true);
  }

  function closeNav() {
    if (!toggle || !nav || !overlay || !nav.classList.contains('open')) return;
    toggle.classList.remove('active');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Open menu');
    nav.classList.remove('open');
    overlay.classList.remove('visible');
    document.body.classList.remove('nav-open');
    setBehind(BEHIND_MENU, false);
  }

  if (toggle) {
    toggle.addEventListener('click', function () {
      nav.classList.contains('open') ? closeNav() : openNav();
    });
  }
  if (overlay) overlay.addEventListener('click', closeNav);

  /* ---------- dropdowns ---------- */
  var submenus = Array.prototype.slice.call(document.querySelectorAll('.has-submenu'));
  var hoverTimers = new WeakMap();
  var lastInput = 'mouse'; // what the visitor used last: mouse, touch, pen or keyboard
  document.addEventListener('pointerdown', function (e) { lastInput = e.pointerType; }, true);
  document.addEventListener('keydown', function () { lastInput = 'keyboard'; }, true);

  function setOpen(li, open) {
    li.classList.toggle('expanded', open);
    li.querySelector(':scope > a').setAttribute('aria-expanded', open);
    if (open) positionFlyout(li);
  }

  /* Keep dropdown panels / flyouts inside the viewport on desktop */
  function positionFlyout(li) {
    if (isMobile()) return;
    requestAnimationFrame(function () {
      var panel = li.querySelector(':scope > .submenu, :scope > .subsubmenu');
      if (!panel) return;
      var isFlyout = panel.classList.contains('subsubmenu');
      li.classList.remove(isFlyout ? 'flip-left' : 'align-right');
      var r = panel.getBoundingClientRect();
      if (r.right > window.innerWidth - 8) {
        li.classList.add(isFlyout ? 'flip-left' : 'align-right');
      }
    });
  }

  /* Closes every dropdown, or all but one, what it sits in and what it holds */
  function closeAllDropdowns(except) {
    submenus.forEach(function (li) {
      if (except && (li.contains(except) || except.contains(li))) return;
      setOpen(li, false);
    });
  }

  submenus.forEach(function (li) {
    var link = li.querySelector(':scope > a');

    /* The parent label opens and closes its dropdown; it never leads anywhere */
    link.setAttribute('role', 'button');
    link.setAttribute('aria-expanded', 'false');
    link.addEventListener('click', function (e) {
      e.preventDefault();
      // a mouse has already opened it by pointing at it, so its click leaves it open
      var open = (!isMobile() && lastInput === 'mouse') || !li.classList.contains('expanded');
      closeAllDropdowns(li);
      setOpen(li, open);
    });
    link.addEventListener('keydown', function (e) {
      if (e.key === ' ') { e.preventDefault(); link.click(); }
    });

    /* Desktop hover-intent: open on hover, close after a short grace delay
       so the menu doesn't vanish before you can reach it. */
    li.addEventListener('pointerenter', function (e) {
      if (isMobile() || e.pointerType !== 'mouse') return;
      clearTimeout(hoverTimers.get(li));
      closeAllDropdowns(li);
      setOpen(li, true);
    });
    li.addEventListener('pointerleave', function (e) {
      if (isMobile() || e.pointerType !== 'mouse') return;
      hoverTimers.set(li, setTimeout(function () { setOpen(li, false); }, 320));
    });

    /* Tabbing out of a dropdown closes it */
    li.addEventListener('focusout', function (e) {
      if (!isMobile() && e.relatedTarget && !li.contains(e.relatedTarget)) setOpen(li, false);
    });
  });

  /* Close dropdowns when clicking outside the nav */
  document.addEventListener('click', function (e) {
    if (!e.target.closest('.has-submenu')) closeAllDropdowns(null);
  });

  /* Escape closes everything, and puts the keyboard back where it opened it */
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var from = nav && nav.classList.contains('open') ? toggle : null;
    submenus.forEach(function (li) {
      // the outermost open one comes first
      if (!from && li.classList.contains('expanded') && li.contains(document.activeElement)) from = li.querySelector(':scope > a');
    });
    closeAllDropdowns(null);
    closeNav();
    if (from) from.focus();
  });

  /* Submenu LEAF links close the mobile drawer; parent toggles do not */
  if (nav) {
    nav.querySelectorAll('.submenu a, .subsubmenu a').forEach(function (link) {
      link.addEventListener('click', function () {
        var li = link.parentElement;
        if (li && li.querySelector(':scope > ul')) return; // it's an expand toggle, not a destination
        if (isMobile()) closeNav();
      });
    });
  }

  /* Reset on resize to desktop */
  window.addEventListener('resize', function () {
    if (!isMobile()) { closeNav(); closeAllDropdowns(null); }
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

  /* ---------- justified galleries ----------
     Photos in a row share one height and the row fills the width exactly, so
     mixed portrait/landscape sets line up without cropping. Each row breaks
     where its height lands closest to the target (so nothing gets tiny on a
     phone); a short last row is capped and centred (by the CSS). */
  var galleries = document.querySelectorAll('.page-content .img-gallery');
  function layoutGallery(g) {
    var imgs = Array.prototype.slice.call(g.querySelectorAll('img'));
    // to the fraction of a pixel: rounded up, a row would be too wide and break in two
    var W = Math.floor(g.getBoundingClientRect().width * 20 - 1) / 20;
    // the page gives each photo's size; where it does not, the photo must have loaded first
    var ratio = function (i) {
      return +i.getAttribute('width') / +i.getAttribute('height') || i.naturalWidth / i.naturalHeight || 0;
    };
    if (!W || !imgs.length || !imgs.every(ratio)) return;
    var gap = parseFloat(getComputedStyle(g).columnGap) || 12;
    var target = W > 900 ? 300 : W >= 600 ? 240 : 180;
    var heightOf = function (r, n) { return (W - gap * (n - 1)) / r; };
    var row = [], sum = 0;
    var flush = function (last) {
      var h = heightOf(sum, row.length);
      if (last) h = Math.min(h, target * 1.8);
      row.forEach(function (i) {
        i.style.height = h.toFixed(2) + 'px';
        i.style.width = (ratio(i) * h).toFixed(2) + 'px';
      });
      row = []; sum = 0;
    };
    imgs.forEach(function (i) {
      var r = ratio(i);
      if (row.length) {
        var without = heightOf(sum, row.length);
        var withIt = heightOf(sum + r, row.length + 1);
        // adding this photo would push the row below target: keep whichever is closer
        if (withIt < target && Math.abs(without - target) <= Math.abs(withIt - target)) flush(false);
      }
      row.push(i);
      sum += r;
      if (heightOf(sum, row.length) <= target) flush(false);
    });
    if (row.length) flush(true);
    g.classList.add('is-justified');
  }
  galleries.forEach(function (g) {
    g.querySelectorAll('img').forEach(function (i) {
      if (i.getAttribute('width')) return;
      i.loading = 'eager';  // the layout needs every photo's shape up front
      if (!i.complete) i.addEventListener('load', function () { layoutGallery(g); });
    });
    layoutGallery(g);
  });
  // again whenever the space for it changes (its own height does not count)
  if (galleries.length && 'ResizeObserver' in window) {
    var ro = new ResizeObserver(function (entries) {
      entries.forEach(function (entry) {
        var g = entry.target;
        var width = entry.contentRect.width;
        if (width === g.laidOutFor) return;
        g.laidOutFor = width;
        requestAnimationFrame(function () { layoutGallery(g); });
      });
    });
    galleries.forEach(function (g) { ro.observe(g); });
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

  /* ---------- back to top ---------- */
  var backBtn = document.getElementById('backToTop');
  if (backBtn) {
    window.addEventListener('scroll', function () {
      backBtn.classList.toggle('visible', window.scrollY > 600);
    }, { passive: true });
    backBtn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  /* ---------- scroll progress bar ---------- */
  var bar = document.createElement('div');
  bar.className = 'scroll-progress';
  document.body.appendChild(bar);
  function updateBar() {
    var h = document.documentElement;
    var max = h.scrollHeight - h.clientHeight;
    var p = max > 0 ? (window.scrollY || h.scrollTop) / max : 0;
    bar.style.transform = 'scaleX(' + p.toFixed(4) + ')';
  }
  window.addEventListener('scroll', updateBar, { passive: true });
  window.addEventListener('resize', updateBar);
  updateBar();

  /* ---------- story category filter ---------- */
  var filterWrap = document.getElementById('storyFilter');
  if (filterWrap) {
    var grid = document.getElementById('storyGrid');
    var emptyMsg = document.getElementById('storiesEmpty');
    var storyCards = [].slice.call(grid.querySelectorAll('.story-card'));
    var chips = [].slice.call(filterWrap.querySelectorAll('.filter-chip'));
    var choose = function (btn) {
      chips.forEach(function (c) {
        c.classList.toggle('active', c === btn);
        c.setAttribute('aria-pressed', c === btn);
      });
      var f = btn.getAttribute('data-filter');
      var shown = 0;
      storyCards.forEach(function (card) {
        var cats = (card.getAttribute('data-cats') || '').split('|');
        var match = (f === 'all') || cats.indexOf(f) > -1;
        card.style.display = match ? '' : 'none';
        if (match) shown++;
      });
      if (emptyMsg) emptyMsg.hidden = shown > 0;
    };
    filterWrap.addEventListener('click', function (e) {
      var btn = e.target.closest('.filter-chip');
      if (!btn) return;
      choose(btn);
      // kept in the address, so going back from a story returns to the same theme
      var f = btn.getAttribute('data-filter');
      history.replaceState(history.state, '', f === 'all' ? location.pathname : '#theme=' + encodeURIComponent(f));
    });
    // stories.html#theme=Medical opens on that theme
    var fromAddress = function () {
      var m = /^#theme=(.+)$/.exec(location.hash);
      var want = 'all';
      try { if (m) want = decodeURIComponent(m[1]); } catch (e) { /* a broken address shows everything */ }
      var btn = chips.filter(function (c) { return c.getAttribute('data-filter') === want; })[0];
      if (btn && !btn.classList.contains('active')) {
        choose(btn);
        var row = btn.parentNode;
        row.scrollLeft = btn.offsetLeft - row.offsetLeft - (row.clientWidth - btn.offsetWidth) / 2;
      }
    };
    fromAddress();
    window.addEventListener('hashchange', fromAddress);
  }

  /* ---------- photo viewer ----------
     Opens a photo large; the arrows, the arrow keys or a swipe go through the
     page's other photos. */
  var photos = [].slice.call(document.querySelectorAll('.page-content img, .feature-media img'))
    .filter(function (img) { return !img.closest('a') && !img.closest('.carousel'); });
  if (photos.length) {
    var arrow = function (d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="' + d + '"/></svg>'; };
    var viewer = document.createElement('div');
    viewer.className = 'lightbox';
    viewer.setAttribute('role', 'dialog');
    viewer.setAttribute('aria-modal', 'true');
    viewer.setAttribute('aria-label', 'Photo');
    viewer.innerHTML =
      '<button class="lightbox-close" aria-label="Close photo">&times;</button>' +
      '<figure><img alt=""><figcaption></figcaption></figure>' +
      (photos.length > 1
        ? '<button class="lightbox-nav lightbox-prev" aria-label="Previous photo">' + arrow('M15 5l-7 7 7 7') + '</button>' +
          '<button class="lightbox-nav lightbox-next" aria-label="Next photo">' + arrow('M9 5l7 7-7 7') + '</button>' +
          '<p class="lightbox-count" aria-live="polite"></p>'
        : '');
    document.body.appendChild(viewer);
    var big = viewer.querySelector('img');
    var caption = viewer.querySelector('figcaption');
    var count = viewer.querySelector('.lightbox-count');
    var close = viewer.querySelector('.lightbox-close');
    var BEHIND_PHOTO = '.skip-link, .site-header, #main, .site-footer, #backToTop';
    var now = 0;
    var openedAt = 0;

    var show = function (i) {
      now = (i + photos.length) % photos.length;
      var img = photos[now];
      var fig = img.closest('figure');
      var words = fig && fig.querySelectorAll('img').length === 1 && fig.querySelector('figcaption');
      var text = words ? words.textContent : img.alt;
      big.src = img.src;  // the widest copy, not the one chosen for the page
      big.alt = img.alt;
      caption.textContent = text;
      caption.hidden = !text;
      if (count) count.textContent = now + 1 + ' / ' + photos.length;
    };
    var openPhoto = function (i) {
      show(i);
      openedAt = now;
      viewer.classList.add('open');
      document.body.classList.add('nav-open');
      setBehind(BEHIND_PHOTO, true);
      close.focus();
    };
    var closePhoto = function () {
      if (!viewer.classList.contains('open')) return;
      viewer.classList.remove('open');
      document.body.classList.remove('nav-open');
      setBehind(BEHIND_PHOTO, false);
      photos[now].focus({ preventScroll: now === openedAt });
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
    viewer.addEventListener('click', function (e) {
      var step = e.target.closest('.lightbox-nav');
      if (step) show(now + (step.classList.contains('lightbox-next') ? 1 : -1));
      else closePhoto();
    });
    document.addEventListener('keydown', function (e) {
      if (!viewer.classList.contains('open')) return;
      if (e.key === 'Escape') closePhoto();
      else if (e.key === 'ArrowRight') show(now + 1);
      else if (e.key === 'ArrowLeft') show(now - 1);
    });
    var touchX = null;
    viewer.addEventListener('touchstart', function (e) { touchX = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    viewer.addEventListener('touchend', function (e) {
      if (touchX === null) return;
      var dx = e.changedTouches[0].clientX - touchX;
      touchX = null;
      if (Math.abs(dx) < 50) return;
      e.preventDefault(); // a swipe is not a tap, which would close it
      show(now + (dx < 0 ? 1 : -1));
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
