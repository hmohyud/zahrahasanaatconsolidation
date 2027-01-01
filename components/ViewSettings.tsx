/** The cog in the bar. Its panel has larger letters, more contrast and the like: public/site.js fetches it (public/settings.js) */
import React from 'react';
import type { SiteSettings } from './Layout';
import { Cog } from './icons';

/** What stands there as long as the settings of the site say nothing else. One that is left empty there is not offered */
const WORDS = {
  title: 'Accessibility',
  letters: 'Text size',
  contrast: 'More contrast',
  colours: 'Colour-blind mode',
  plain: 'Plain font',
  still: 'No animations',
  reset: 'Reset',
};

export const wordsOf = (site: SiteSettings) => ({ ...WORDS, ...site.view });

export default function ViewSettings({ site }: { site: SiteSettings }) {
  const words = wordsOf(site);
  return words.title ? (
    <button type="button" className="header-view" aria-label={words.title} aria-expanded="false" data-words={JSON.stringify(words)}>
      <Cog />
    </button>
  ) : null;
}
