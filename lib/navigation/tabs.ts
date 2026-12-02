import type { NavTab } from '../metrolist/types';

/** Shared canonical routes; Explore keeps the internal charts tab ID. */
const TAB_PATHS: Partial<Record<NavTab, string>> = {
  home: '/',
  search: '/search',
  charts: '/explore',
  library: '/library',
  listeners: '/top-listening',
};

export function tabPath(tab: NavTab): string | null {
  return TAB_PATHS[tab] ?? null;
}

export function tabForPath(pathname: string): NavTab | null {
  const path = pathname.replace(/\/$/, '') || '/';
  return (Object.entries(TAB_PATHS).find(([, value]) => value === path)?.[0] as NavTab | undefined) ?? null;
}
