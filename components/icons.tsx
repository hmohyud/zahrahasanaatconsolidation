/** The few signs in the bar, the search and the footer. They stand beside words or a label, so they are never read out */
import React from 'react';

const Icon = ({ className, children }: { className?: string; children: React.ReactNode }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
    {children}
  </svg>
);

export const Lens = () => (
  <Icon>
    <circle cx="10.5" cy="10.5" r="6.75" />
    <path d="M15.4 15.4 21 21" />
  </Icon>
);

export const Globe = () => (
  <Icon>
    <circle cx="12" cy="12" r="9" />
    <ellipse cx="12" cy="12" rx="3.9" ry="9" />
    <path d="M3.6 8.8h16.8M3.6 15.2h16.8" />
  </Icon>
);

export const Cog = () => (
  <Icon>
    <path d="M10.43 5.18L10.58 2.51A9.6 9.6 0 0 1 13.42 2.51L13.57 5.18A7 7 0 0 1 15.71 6.06L17.71 4.28A9.6 9.6 0 0 1 19.72 6.29L17.94 8.29A7 7 0 0 1 18.82 10.43L21.49 10.58A9.6 9.6 0 0 1 21.49 13.42L18.82 13.57A7 7 0 0 1 17.94 15.71L19.72 17.71A9.6 9.6 0 0 1 17.71 19.72L15.71 17.94A7 7 0 0 1 13.57 18.82L13.42 21.49A9.6 9.6 0 0 1 10.58 21.49L10.43 18.82A7 7 0 0 1 8.29 17.94L6.29 19.72A9.6 9.6 0 0 1 4.28 17.71L6.06 15.71A7 7 0 0 1 5.18 13.57L2.51 13.42A9.6 9.6 0 0 1 2.51 10.58L5.18 10.43A7 7 0 0 1 6.06 8.29L4.28 6.29A9.6 9.6 0 0 1 6.29 4.28L8.29 6.06A7 7 0 0 1 10.43 5.18Z" strokeLinejoin="round" />
    <circle cx="12" cy="12" r="2.9" />
  </Icon>
);

/** Beside a link that leads to another site */
export const Outward = () => (
  <Icon className="outward">
    <path d="M7 17 17 7M9 7h8v8" />
  </Icon>
);

export const Instagram = () => (
  <Icon>
    <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
    <circle cx="12" cy="12" r="3.9" />
    <circle cx="16.9" cy="7.1" r="0.5" fill="currentColor" />
  </Icon>
);
