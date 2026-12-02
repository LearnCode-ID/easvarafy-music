import config from '../../config/android-app-links.json';
import { nativeAppLinkPath } from './appLinks';
import { APP_UPDATE_URL } from '../app/version';

// Installation and update actions share the official download website.
export const APK_DOWNLOAD_URL = APP_UPDATE_URL;

/** UX gate only: native bridge detection is NOT device attestation or API authorization. */
export function canUseMusicShell(native: boolean, ready: boolean, role: string | null, banned: boolean): boolean {
  return native || (ready && role === 'admin' && !banned);
}

/** User-initiated Android intent. No installation probing, auto-download, or redirect loops. */
export function androidOpenIntent(pathname: string, search = ''): string {
  const candidate = new URL(`https://${config.host}`);
  candidate.pathname = pathname;
  candidate.search = search;
  const nativePath = nativeAppLinkPath(candidate.href);
  let path = '/';
  if (nativePath) {
    const route = new URL(nativePath, candidate.origin);
    const kind = route.pathname.replace(/\/$/, '');
    const id = route.searchParams.get('id');
    path = id && (kind === '/playlist' || kind === '/profile')
      ? `${kind}/${encodeURIComponent(id)}`
      : `${route.pathname}${route.search}`;
  }
  const fallback = new URL(path, candidate.origin);
  fallback.searchParams.set('open_app', '1');
  return `intent://${config.host}${path}#Intent;scheme=https;package=${config.packageName};S.browser_fallback_url=${encodeURIComponent(fallback.href)};end`;
}
