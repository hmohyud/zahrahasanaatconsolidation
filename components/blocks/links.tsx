/** Links, buttons and contact details */
import React from 'react';
import RichText from '../RichText';
import { Email } from '../SiteLink';
import { EMAILS } from '../../lib/blocks.mjs';
import { link } from '../../lib/url';

type Block = (props: any) => React.ReactNode;

/**
 * Links to the contribution page (contribute.zahrahasanaat.org). Its own script, which public/site.js adds to a page
 * with such a link, opens them in a centred pop-up window (a new tab on phones, the same tab if pop-ups are blocked).
 * That page needs to know which site the visitor came from, so these links must not carry rel="noreferrer" or be
 * forced into a new tab like the other external links.
 */
const CONTRIBUTE_ORIGIN = 'https://contribute.zahrahasanaat.org';
const isContributeUrl = (url: string) =>
  url === CONTRIBUTE_ORIGIN || url.startsWith(`${CONTRIBUTE_ORIGIN}/`) || url.startsWith(`${CONTRIBUTE_ORIGIN}?`);

export const TextLink: Block = (props: any) =>
  isContributeUrl(props?.url || '') ? (
    <a href={props.url} data-dx-contribute="">
      {props.children}
    </a>
  ) : /^https?:\/\//i.test(props?.url || '') ? (
    <a href={link(props.url)} target="_blank" rel="noopener noreferrer">
      {props.children}
    </a>
  ) : (
    <a href={link(props?.url)}>{props.children}</a>
  );

export const ButtonRow: Block = (props: any) => (
  <div className={`btn-row${props?.style ? ` btn-row--${props.style}` : ''}`}>
    <RichText content={props?.children} />
  </div>
);

/** Words with the email addresses in them as links */
const withEmails = (words: string): React.ReactNode[] =>
  String(words)
    .split(EMAILS)
    .map((piece, i) => (i % 2 ? <Email to={piece} key={i} /> : piece));

/** A visiting card: the site editor draws the same one (cms/admin/RichText.tsx) */
export const ContactCard: Block = (props: any) => {
  const rows: [string, React.ReactNode][] = [];
  if (props?.email)
    rows.push(['Email', <Email to={String(props.email)} />]);
  if (props?.phone)
    rows.push([
      'Phone',
      <>
        <a href={`tel:${String(props.phone).replace(/[^\d+]/g, '')}`}>{props.phone}</a>
        {props?.hours && <span className="contact-hours">{props.hours}</span>}
      </>,
    ]);
  if (props?.address)
    rows.push([
      'Address',
      <span className="contact-address">{withEmails(props.address)}</span>,
    ]);
  if (!rows.length) return null;
  return (
    <div className="contact-card">
      {props?.heading && (
        <h3 className="contact-card-heading" aria-level={props.level === 3 ? undefined : props.level}>
          {props.heading}
        </h3>
      )}
      <dl className="contact-rows">
        {rows.map(([label, value]) => (
          <div className="contact-row" key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {props?.note && <p className="contact-note">{withEmails(props.note)}</p>}
    </div>
  );
};
