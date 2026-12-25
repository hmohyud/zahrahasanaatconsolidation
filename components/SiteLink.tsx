/**
 * A link of the menu, the footer, the search or the site index. One that leads to another site opens beside
 * this one, and an arrow says so.
 */
import React from 'react';
import { Outward } from './icons';
import { link } from '../lib/url';

export default function SiteLink({ href, children, ...rest }: React.ComponentProps<'a'>) {
  const away = /^https?:\/\//i.test(href || '');
  return (
    <a href={link(href)} {...(away ? { target: '_blank', rel: 'noopener noreferrer' } : {})} {...rest}>
      {children}
      {away && <Outward />}
    </a>
  );
}

/** An email address. One too long for its line goes on after the @ */
export function Email({ to }: { to: string }) {
  const domain = to.indexOf('@') + 1;
  return (
    <a href={`mailto:${to}`}>
      <span>
        {to.slice(0, domain)}
        <wbr />
        {to.slice(domain)}
      </span>
    </a>
  );
}
