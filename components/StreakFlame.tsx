'use client';

import { useId } from 'react';

/** Fire has its own palette: never inherits the app's selectable accent. */
export function StreakFlame({ active }: { active: boolean }) {
  const id = useId();
  return <svg viewBox="0 0 48 60" aria-hidden="true" className={`streak-flame h-14 w-14 shrink-0 ${active ? 'profile-flame streak-flame-lit' : 'streak-flame-idle'}`}>
    <defs>
      <linearGradient id={`${id}-outer`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#FFD166" />
        <stop offset="45%" stopColor="#FF8A00" />
        <stop offset="100%" stopColor="#F04416" />
      </linearGradient>
      <linearGradient id={`${id}-inner`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#FFF4B0" />
        <stop offset="100%" stopColor="#FFC52F" />
      </linearGradient>
    </defs>
    <path d="M26 2C29 14 40 18 40 30c0 2-.3 4-1 6 4-2 5-6 5-9 5 9 2 21-5 27-8 7-23 6-31-2C0 44 0 32 8 23c-1 7 2 10 5 11-1-13 3-21 13-32Z" fill={active ? `url(#${id}-outer)` : '#78828F'} />
    {active && <path d="M25 25c1 9 10 12 10 20 0 7-5 12-11 12S13 52 13 46c0-5 3-9 6-12-1 5 0 7 2 8-1-6 0-11 4-17Z" fill={`url(#${id}-inner)`} />}
  </svg>;
}
