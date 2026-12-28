import React from 'react';
import Head from 'next/head';
import { asset, cssUrl } from '../lib/url';
import { longestOf, said, unsigned } from '../lib/words';
import { copyOf, type Picture } from '../lib/picture';
import type { Ornament } from '../lib/ornament';


export default function PageHero({
  eyebrow,
  title,
  subtitle,
  heroImage,
  heroPicture,
  heroFocus,
  heroFocusPhone,
  photo = 'dark',
  ornament,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  heroImage?: string | null;
  /** its lighter copies: one for phones, and the widest for all others */
  heroPicture?: Picture | null;
  /** background-position for the photo, e.g. "50% 10%" to keep its top in view */
  heroFocus?: string | null;
  /** the same for phones and tablets, where the photo has a window of its own above the words; as on wide screens unless given */
  heroFocusPhone?: string | null;
  /** how the photo is shown: one of HEADER_PHOTOS in lib/looks.mjs */
  photo?: string;
  /** the gold motif behind the title when there is no photo */
  ornament?: Ornament | null;
}) {
  const vine = ornament?.startsWith('story-') ? ' page-hero--vine' : ''; // whatever it grows out of, it is the vine
  const look = heroImage ? `page-hero--image page-hero--${photo}` : ornament ? `page-hero--orn${vine} page-hero--${ornament}` : '';
  const letters = unsigned(title).length;
  const size = letters > 50 ? 'page-hero--long' : letters > 28 ? 'page-hero--mid' : letters < 18 ? 'page-hero--short' : '';
  const cls = ['page-hero', look, size].filter(Boolean).join(' ');
  const [phone, wide] = [860, Infinity].map((width) => heroImage && copyOf(heroImage, heroPicture, width));
  const style = heroImage
    ? ({
        // cssUrl keeps the address inside its own url("..."): it can never add CSS to the page
        ['--hero-img' as any]: cssUrl(wide),
        ...(phone !== wide ? { ['--hero-img-phone' as any]: cssUrl(phone) } : {}),
        ...(heroFocus ? { ['--hero-pos' as any]: heroFocus } : {}),
        ...(heroFocusPhone ? { ['--hero-pos-phone' as any]: heroFocusPhone } : {}),
        // its shape, and the letters of the title's longest word, or of two that stay together, which have to fit beside it
        ...(photo === 'whole' && heroPicture ? { ['--shape' as any]: +(heroPicture.w / heroPicture.h).toFixed(4) } : {}),
        ...(photo === 'whole' ? { ['--longest' as any]: longestOf(title) } : {}),
      } as React.CSSProperties)
    : undefined;
  return (
    <section className={cls} style={style}>
      {/* the largest thing on the first screen, so the browser fetches it before it has read the styles */}
      {heroPicture && (
        <Head>
          <link key="hero-phone" rel="preload" as="image" href={asset(phone)} media="(max-width: 700px)" />
          <link key="hero-wide" rel="preload" as="image" href={asset(wide)} media="(min-width: 700.02px)" />
        </Head>
      )}
      <div className="page-hero-bg"></div>
      <div className="container">
        <div className="page-hero-inner">
          {eyebrow && <div className="eyebrow">{eyebrow}</div>}
          <h1>{said(title, 18)}</h1>
          <div className="hero-divider"></div>
          {subtitle && <p>{said(subtitle)}</p>}
        </div>
      </div>
    </section>
  );
}
