'use client';

import type { Session } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { apiUrl } from '@/lib/api/base';
import { DEVICE_STORAGE_KEY, UUID, type LoginHistoryItem } from './shared';

const inFlight = new Set<string>();
const recorded = new Set<string>();
function deviceId(): string | null {
  try {
    const previous = localStorage.getItem(DEVICE_STORAGE_KEY);
    if (previous && UUID.test(previous)) return previous;
    const id = crypto.randomUUID();
    localStorage.setItem(DEVICE_STORAGE_KEY, id);
    return id;
  } catch { return null; } // Unavailable storage must not create a new device on every launch.
}

/** Server deduplicates session_id across app opens, refreshes, tabs and retries. */
export async function registerLogin(session: Session): Promise<void> {
  // This decode is only a client-side optimization, never server authorization.
  let key: string;
  try {
    const claims = JSON.parse(atob(session.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    if (!UUID.test(claims.session_id)) return;
    key = `${session.user.id}:${claims.session_id}`;
  } catch { return; }
  if (recorded.has(key) || inFlight.has(key)) return;
  const id = deviceId();
  if (!id) return;
  inFlight.add(key);
  try {
    const response = await fetch(apiUrl('/api/security/login'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ deviceId: id }),
      signal: AbortSignal.timeout(20000),
    });
    if (response.ok) {
      recorded.add(key);
      window.dispatchEvent(new Event('easvarafy:security-updated'));
    }
  } catch { /* Best effort: security service must never interrupt login or playback. */ }
  finally { inFlight.delete(key); }
}

export async function fetchLoginHistory(): Promise<LoginHistoryItem[]> {
  const { data, error } = await supabase.from('security_login_events')
    .select('id,device_label,logged_in_at,recorded_at,is_new_device,read_at')
    .order('recorded_at', { ascending: false }).limit(30);
  if (error) throw new Error('Riwayat keamanan belum dapat dimuat. Coba lagi.');
  return data ?? [];
}

export async function markSecurityRead(): Promise<void> {
  const { error } = await supabase.rpc('read_security_login_alerts');
  if (error) throw new Error('Peringatan belum dapat ditandai dibaca.');
  window.dispatchEvent(new Event('easvarafy:security-updated'));
}
