/**
 * The languages that the site can be read in besides English. Google translates it, in the page itself, once a visitor
 * has chosen one (public/languages.js, which knows the same codes). Which of them are offered stands in the settings
 * of the site ("languages"); the site editor and its check take their choices from here.
 *
 *   name   as those call it who speak it: that is what the visitor sees
 *   label  what the site editor calls it
 *   face   the typeface of that name in the list, and of the titles of the page
 */
export const LANGUAGES = {
  hi: { name: 'हिन्दी', label: 'Hindi', face: 'Tiro Devanagari Hindi' },
  mr: { name: 'मराठी', label: 'Marathi', face: 'Tiro Devanagari Marathi' },
  gu: { name: 'ગુજરાતી', label: 'Gujarati', face: 'Noto Serif Gujarati' },
  ur: { name: 'اردو', label: 'Urdu', face: 'Noto Nastaliq Urdu' },
  ar: { name: 'العربية', label: 'Arabic', face: 'Amiri' },
};

export const LANGUAGE_CHOICES = Object.entries(LANGUAGES).map(([value, { label }]) => ({ value, label }));

/** Those that the site offers, in its order: [code, what is known of it] */
export const offeredBy = (site) => {
  const { title, offered } = site?.languages || {};
  const codes = title ? [offered || []].flat().map((one) => one?.language) : [];
  return codes.filter((code, i) => Object.hasOwn(LANGUAGES, code) && codes.indexOf(code) === i).map((code) => [code, LANGUAGES[code]]);
};

/** The address of the letters that the names in the list are written with, and no others: a few kilobytes, fetched when the list is seen */
export const lettersOf = (site) => {
  const all = offeredBy(site).map(([, language]) => language);
  const faces = [...new Set(all.map(({ face }) => `family=${face.replaceAll(' ', '+')}`))];
  return all.length ? `https://fonts.googleapis.com/css2?${faces.join('&')}&display=swap&text=${encodeURIComponent([...new Set(all.map(({ name }) => name).join(''))].join(''))}` : '';
};
