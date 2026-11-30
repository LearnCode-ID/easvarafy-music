export const DEVICE_STORAGE_KEY = 'easvarafy.security-device.v1';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Approximate browser/platform only. No IP, fingerprint or raw user agent stored. */
export function deviceLabel(ua: string): string {
  const platform = /Android/i.test(ua) ? 'Android' : /iPhone|iPad|iPod/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Macintosh/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Perangkat';
  const browser = /; wv\)|\bwv\b/i.test(ua) ? 'Easvarafy WebView' : /Edg\//i.test(ua) ? 'Edge' : /OPR\//i.test(ua) ? 'Opera' : /Firefox\//i.test(ua) ? 'Firefox' : /Chrome|CriOS/i.test(ua) ? 'Chrome' : /Safari/i.test(ua) ? 'Safari' : 'Browser';
  return `${platform} · ${browser}`;
}

export function boundedInteger(value: string | undefined, fallback: number, max: number): number {
  if (value === undefined) return fallback;
  if (!/^\d+$/.test(value)) return 0;
  return Math.min(Number(value), max);
}

export interface LoginHistoryItem {
  id: string;
  device_label: string;
  logged_in_at: string;
  recorded_at: string;
  is_new_device: boolean;
  read_at: string | null;
}
