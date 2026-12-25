import React from 'react';
import Head from 'next/head';
import { asset, cssUrl } from '../lib/url';
import type { Picture } from '../lib/picture';
import type { Ornament } from '../lib/ornament';

/** Short hyphenated names, such as Raudat-un-Noor, stay on one line */
const unbroken = (title: string) => (title || '').split(/(\S+-\S+)/).map((part, i) => (i % 2 && part.length < 18 ? <span key={i}>{part}</span> : part));

export default function PageHero({
  eyebrow,
  title,
  subtitle,
  heroImage,
  heroPicture,
  heroFocus,
  vivid,
  ornament,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  heroImage?: string | null;
  /** its lighter copies: the lightest is for phones, the widest for wide screens */
  heroPicture?: Picture | null;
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
  const copies = heroPicture?.copies || [];
  const [phone, wide] = [copies[0]?.[0] || heroImage, copies[copies.length - 1]?.[0] || heroImage];
  const style = heroImage
    ? ({
        // cssUrl keeps the address inside its own url("..."): it can never add CSS to the page
        ['--hero-img' as any]: cssUrl(wide),
        ...(phone !== wide ? { ['--hero-img-phone' as any]: cssUrl(phone) } : {}),
        ...(heroFocus ? { ['--hero-pos' as any]: heroFocus } : {}),
      } as React.CSSProperties)
    : undefined;
  return (
    <section className={cls} style={style}>
      {/* the largest thing on the first screen, so the browser fetches it before it has read the styles */}
      {copies.length > 0 && (
        <Head>
          <link key="hero-phone" rel="preload" as="image" href={asset(phone)} media="(max-width: 700px)" />
          <link key="hero-wide" rel="preload" as="image" href={asset(wide)} media="(min-width: 700.02px)" />
        </Head>
      )}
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
