/**
 * A link of the menu, the footer, the search or the site index. One that leads to another site opens beside
 * this one, and an arrow says so.
 */
import React from 'react';
import { Outward } from './icons';
import { link } from '../lib/url';

export default function SiteLink({ href, children, ...rest }: React.ComponentProps<'a'>) {
  const isGiving = isGivingPage(href);
  const away = !isGiving && /^https?:\/\//i.test(href || '');
  return (
    <a href={link(href)} {...(isGiving ? { 'data-dx-contribute': '' } : away ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...rest}>
      {children}
      {away && <Outward />}
    </a>
  );
}

/**
 * Links to the contribution page (contribute.zahrahasanaat.org). Its own script, which public/site.js adds to a page
 * with such a link, opens them in a centred pop-up window (a new tab on phones, the same tab if pop-ups are blocked).
 * That page needs to know which site the visitor came from, so these links must not carry rel="noreferrer" or be
 * forced into a new tab like the other external links.
 */
export const isGivingPage = (href?: string) => /^https:\/\/contribute\.zahrahasanaat\.org(?=[/?#]|$)/i.test(href || '');

/** An email address. One too long for its line goes on after the @ */
export function Email({ to }: { to: string }) {
  const domain = to.indexOf('@') + 1;
  return (
    <a href={`mailto:${to}`} translate="no">
      <span>
        {to.slice(0, domain)}
        <wbr />
        {to.slice(domain)}
      </span>
    </a>
  );
}
