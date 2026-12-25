/** The sections of a long page, to go straight to one of them */
import React from 'react';
import { said } from '../lib/words';

export default function Contents({ sections }: { sections: { id: string; title: string }[] }) {
  return (
    // not a <nav>: the stylesheet lays every nav out as the main menu
    <div className="contents" role="navigation" aria-label="On this page">
      <div className="contents-title">On this page</div>
      <ol>
        {sections.map((s) => (
          <li key={s.id}>
            <a href={`#${s.id}`}>
              <span>{said(s.title)}</span>
            </a>
          </li>
        ))}
      </ol>
    </div>
  );
}
