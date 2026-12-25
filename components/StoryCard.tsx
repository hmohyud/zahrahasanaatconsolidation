/**
 * A story on a card: its photo, or where it has none the gold vine, with its date, title, first words
 * and themes (styles/stories.css). The title is the link, and is spread over the whole card there.
 * `listed`: in the list of all stories, as cards or in rows, which is what its page is for and so does not wait to fade in.
 */
import React from 'react';
import { endsTogether, said } from '../lib/words';
import { filling, pictureProps, sizes, type Place } from '../lib/picture';
import { link } from '../lib/url';
import { inPieces, StoryMeta } from '../lib/stories';

/** How wide its photo is: the first in the list, a card in the list, one of a few in a row, and the small one of a row */
const PLACES: Record<string, Place> = {
  lead: [[[959, 90]], { page: 0.61 }],
  cards: [[[639, 90], [959, 45], [1199, 90]], { page: 0.66 }],
  grid: [[[719, 90], [959, 43]], { page: 0.43 }],
  rows: [[[639, 45], [959, 30]], { page: 0.2 }],
};

export default function StoryCard({ story, lead, listed }: { story: StoryMeta; lead?: boolean; listed?: 'cards' | 'rows' }) {
  const { heroImage, heroPicture, heroFocus, date, opening, tags } = story;
  const Title = listed ? 'h2' : 'h3';
  return (
    <article
      className={`story-card story-card--${heroImage ? 'photo' : 'vine'}${story.long ? ' story-card--long' : ''}${lead ? ' story-card--lead' : ''}${listed ? '' : ' reveal'}`}
      data-themes={tags.join('|')}
    >
      <div className="story-sheet">
        <div className="story-picture">
          {heroImage && (
            <img
              {...pictureProps(heroImage, heroPicture, sizes(PLACES[lead ? 'lead' : listed || 'grid'], filling(heroPicture, 1, 0.6)))}
              style={{ objectPosition: heroFocus || undefined }}
              alt=""
              loading={lead ? 'eager' : 'lazy'}
            />
          )}
        </div>
        <div className="story-words">
          {date && <p className="story-date">{date}</p>}
          <Title className="story-title">
            <a href={link(`${story.slug}.html`)}>{said(endsTogether(story.title, 11))}</a>
          </Title>
          {opening && (
            <p className="story-opening">
              {inPieces(opening).map((words, i, all) => (
                <span key={i} className={i + 1 < all.length && !/[.!?]["”’)]*$/.test(words) ? 'goes-on' : undefined}>
                  {said(words)}
                </span>
              ))}
            </p>
          )}
          {tags.length > 0 && <p className="story-themes">{tags.map((tag) => tag.replace(/ /g, '\u00a0')).join('\u00a0· ')}</p>}
        </div>
      </div>
    </article>
  );
}
