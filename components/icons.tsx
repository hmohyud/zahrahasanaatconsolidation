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
