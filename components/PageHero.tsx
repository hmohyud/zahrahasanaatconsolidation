import React from 'react';
import { cssUrl } from '../lib/url';
import type { Ornament } from '../lib/ornament';

/** Short hyphenated names, such as Raudat-un-Noor, stay on one line */
const unbroken = (title: string) => (title || '').split(/(\S+-\S+)/).map((part, i) => (i % 2 && part.length < 18 ? <span key={i}>{part}</span> : part));

export default function PageHero({
  eyebrow,
  title,
  subtitle,
  heroImage,
  heroFocus,
  vivid,
  ornament,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  heroImage?: string | null;
  /** background-position for the photo, e.g. "50% 10%" to keep its top in view */
  heroFocus?: string | null;
  /** show the photo (lighter wash, taller band) instead of using it as dark texture */
  vivid?: boolean;
  /** the gold motif behind the title when there is no photo */
  ornament?: Ornament | null;
}) {
  const cls = heroImage
    ? `page-hero page-hero--image${vivid ? ' page-hero--vivid' : ''}`
    : `page-hero${ornament ? ` page-hero--orn page-hero--${ornament}` : ''}`;
  const style = heroImage
    ? ({
        // cssUrl keeps the address inside its own url("..."): it can never add CSS to the page
        ['--hero-img' as any]: cssUrl(heroImage),
        ...(heroFocus ? { ['--hero-pos' as any]: heroFocus } : {}),
      } as React.CSSProperties)
    : undefined;
  return (
    <section className={cls} style={style}>
      <div className="page-hero-bg"></div>
      <div className="container">
        <div className="page-hero-inner">
          {eyebrow && <div className="eyebrow">{eyebrow}</div>}
          <div className="hero-divider"></div>
          <h1>{unbroken(title)}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
    </section>
  );
}
