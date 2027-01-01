/* What a visitor chose under the cog in the bar (public/settings.js) is on every page from the first moment on: the build
   writes this file into the pages, where the body begins (scripts/finish-build.mjs), and it runs before anything is seen.

   Larger letters, more contrast and no motion need no styles of their own. The styles of the site already ask how wide the
   window is, and whether its owner wants more contrast or less motion. For whoever chose something here the question is
   another one: with letters half as large again "is it 960 wide?" becomes "is it 1440 wide?", and the page is laid out as if
   one had come closer to it. (A width written in rem is not changed.)

   Nothing leaves the browser, and what it remembers is only ever compared with the words below. */
(function () {
  'use strict';

  var KEY = 'zahra-hasanaat:view'; // it remembers for a whole address, and on github.io that is shared with other sites
  var LANGUAGE = 'zahra-hasanaat:language';
  var WORDS = /^(large|larger|largest|contrast|colours|plain|still)$/;
  var LETTERS = { large: 1.15, larger: 1.3, largest: 1.5 };
  var LOOKS = { colours: 'colours--indigo', plain: 'titles--inter' }; // blue beside gold is told apart by every eye
  var WISHES = { contrast: ['prefers-contrast', 'more'], still: ['prefers-reduced-motion', 'reduce'] };

  var html = document.documentElement;
  var own = [].slice.call(html.classList); // the look that the site has by itself
  var chosen = [];
  var read = []; // the sheets that were looked through, and every condition in them: [the rule, as it was written, as it was asked last]
  var conditions = [];
  var plain; // the typeface of the text, cut to the size of that of the titles

  /* The language that was chosen under the globe. Google translates the page (public/languages.js), and until its words are
     there the English ones are not seen, but never for long */
  function language() {
    try { return (/^[a-z]{2,3}$/.exec(localStorage.getItem(LANGUAGE)) || [''])[0]; } catch (e) { return ''; }
  }
  if (language()) {
    html.classList.add('words-turn');
    setTimeout(function () { html.classList.remove('words-turn'); }, 4000);
  }

  function has(word) { return chosen.indexOf(word) >= 0; }
  function larger() { return LETTERS[chosen.filter(function (word) { return LETTERS[word]; })[0]] || 1; }

  /* A question to the window, as it has to be asked for this visitor */
  function ask(query) {
    var by = larger();
    if (by > 1) {
      query = query.replace(/(max-(?:width|height):\s*)?(\d*\.?\d+)(px|em)/g, function (all, most, n, unit) {
        // (up to 959, from 960 on: nothing may lie between them. For Chrome a window of 960 is also one of 959.99)
        return (most || '') + (most && unit === 'px' && n % 1 === 0 ? +n + 0.98 : n) * by + unit;
      });
    }
    Object.keys(WISHES).forEach(function (word) {
      if (has(word)) query = query.replace(new RegExp(WISHES[word][0] + ':\\s*([\\w-]+)', 'g'), function (all, wish) { return wish === WISHES[word][1] ? 'min-width: 0' : 'max-width: 0'; });
    });
    return query;
  }

  /* Every rule of the page's sheets that has not been looked through */
  function look(rules, each) {
    for (var i = 0; i < rules.length; i++) {
      each(rules[i]);
      if (!rules[i].selectorText && rules[i].cssRules) look(rules[i].cssRules, each);
    }
  }
  var faces = '';
  function collect(rule) {
    if (rule.media && rule.cssRules) conditions.push([rule, rule.media.mediaText, rule.media.mediaText]);
    // the small letters of this one are taller than those of the titles
    else if (rule.type === 5 && /^\W*Inter\W*$/.test(rule.style.getPropertyValue('font-family'))) faces += rule.cssText.replace(/font-family:[^;]*/, 'font-family: Plain; size-adjust: 83%');
  }

  /* Puts it on the page; again when there is more of the page, or another sheet */
  function apply() {
    if (!chosen.length && !read.length) return;
    [].forEach.call(document.styleSheets, function (sheet) {
      if (read.indexOf(sheet) >= 0) return;
      try { look(sheet.cssRules, collect); read.push(sheet); } catch (e) { /* not one of ours */ }
    });
    conditions.forEach(function (one) {
      var now = ask(one[1]);
      if (one[2] !== now) one[0].media.mediaText = one[2] = now;
    });
    // which copy of a photo is large enough
    document.querySelectorAll('img[sizes]').forEach(function (photo) {
      photo.written = photo.written || photo.sizes;
      photo.sizes = ask(photo.written);
    });
    html.style.setProperty('--larger', larger());
    Object.keys(LOOKS).forEach(function (word) {
      var name = LOOKS[word];
      own.forEach(function (one) { if (one.split('--')[0] === name.split('--')[0]) html.classList.toggle(one, !has(word)); });
      if (own.indexOf(name) < 0) html.classList.toggle(name, has(word)); else html.classList.add(name);
    });
    if (has('plain') && !plain && faces) {
      plain = document.createElement('style');
      plain.textContent = faces;
      document.head.appendChild(plain);
    }
    html.classList.toggle('letters--plain', has('plain'));
  }

  function choose(words) {
    chosen = words.filter(function (word) { return WORDS.test(word); });
    apply();
    document.dispatchEvent(new Event('view'));
  }
  function remember() {
    var words = '';
    try { words = localStorage.getItem(KEY) || ''; } catch (e) { /* it may not */ }
    if (words !== chosen.join(' ')) choose(words.split(' '));
  }

  window.zhView = {
    ask: ask,
    has: has,
    any: function () { return chosen.length > 0; },
    apply: apply,
    language: language,
    set: function (words) {
      choose(words);
      try { if (chosen.length) localStorage.setItem(KEY, chosen.join(' ')); else localStorage.removeItem(KEY); } catch (e) { /* then it is for this page only */ }
    }
  };
  remember();
  window.addEventListener('storage', function (e) { if (e.key === KEY) remember(); }); // chosen in another tab
  window.addEventListener('pageshow', function (e) { if (e.persisted) remember(); }); // or on a page after this one
})();
