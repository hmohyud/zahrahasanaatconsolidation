/** A story in a grid: its photo, or an ornament where there is none, then its date and title */
import React from 'react';
import { asset, link } from '../lib/url';
import type { StoryMeta } from '../lib/stories';

export default function StoryCard({ story }: { story: StoryMeta }) {
  return (
    <a className="story-card reveal" href={link(`${story.slug}.html`)} data-cats={story.tags.join('|')}>
      {story.heroImage ? (
        <div className="story-img-wrapper">
          <img className="story-img" src={asset(story.heroImage)} alt="" loading="lazy" />
        </div>
      ) : (
        <div className="story-img-wrapper is-ph" />
      )}
      <div className="story-card-body">
        {story.date && <div className="story-card-date">{story.date}</div>}
        <div className="story-card-title">{story.title}</div>
      </div>
    </a>
  );
}
