/** A section's events in order (text="timeline" on its Section block; styles/looks/gather.css) */
import React from 'react';
import RichText from '../RichText';

type Block = (props: any) => React.ReactNode;

/** Not in the content: compose() makes it of paragraphs that begin with a date in bold */
export const Timeline: Block = ({ events }) => (
  <ol className="timeline">
    {events.map(({ date, words }: any, i: number) => (
      <li key={i}>
        <p className="timeline-date">
          <RichText content={date} />
        </p>
        <div>
          <RichText content={words} />
        </div>
      </li>
    ))}
  </ol>
);
