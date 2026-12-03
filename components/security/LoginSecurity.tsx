'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldCheck, ShieldAlert } from '@/components/icons';
import { useAuth } from '@/components/auth/AuthProvider';
import { PlaylistActionDialog } from '@/components/PlaylistActionDialog';
import { supabase } from '@/lib/supabase';
import { fetchLoginHistory, markSecurityRead, registerLogin } from '@/lib/security/client';
import type { LoginHistoryItem } from '@/lib/security/shared';

function HistoryDialog({ onClose }: { onClose: () => void }) {
  const { userId } = useAuth();
  const [items, setItems] = useState<LoginHistoryItem[] | null>(null);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);
  const readButton = useRef<HTMLButtonElement>(null);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    void fetchLoginHistory().then(data => { if (active) { setItems(data); setError(''); } }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [userId, version]);
  const markRead = async () => {
    setReading(true);
    try {
      await markSecurityRead();
      // The read action disappears after persistence; keep keyboard focus in the dialog.
      readButton.current?.closest('[role="dialog"]')?.querySelector<HTMLButtonElement>('button')?.focus();
      setItems(previous => previous?.map(item => ({ ...item, read_at: item.read_at ?? new Date().toISOString() })) ?? null);
      setError('');
    } catch (e) { setError((e as Error).message); }
    finally { setReading(false); }
  };
  return (
    <PlaylistActionDialog title="Keamanan login" closeLabel="Tutup riwayat login" onClose={onClose}>
      <p className="text-sm opacity-70 mb-4">30 sesi terakhir yang tercatat. Perangkat/browser adalah perkiraan; instalasi ulang atau penyimpanan yang dihapus dapat dianggap perangkat baru. Ini bukan daftar sesi aktif.</p>
      {error && <div role="alert" className="text-sm text-rose-500 mb-3">{error} <button type="button" onClick={() => setVersion(v => v + 1)} className="underline">Coba lagi</button></div>}
      {!items && !error && <p role="status" className="text-sm opacity-70">Memuat riwayat…</p>}
      {items?.length === 0 && <p className="text-sm opacity-70">Belum ada sesi login yang tercatat.</p>}
      {items?.some(item => item.is_new_device && !item.read_at) && <button ref={readButton} type="button" disabled={reading} onClick={() => void markRead()} className="rounded-full px-4 py-2 mb-4 text-sm font-semibold bg-[var(--m3-primary)]/15 text-[var(--m3-primary)] disabled:opacity-50">{reading ? 'Menyimpan…' : 'Tandai peringatan dibaca'}</button>}
      <ul className="space-y-3">
        {items?.map(item => <li key={item.id} className="rounded-2xl bg-black/[0.04] dark:bg-white/[0.05] p-3">
          <p className="font-semibold text-sm">{item.device_label}</p>
          <time dateTime={item.logged_in_at} className="text-xs opacity-70">{new Date(item.logged_in_at).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZoneName: undefined })}</time>
          {item.is_new_device && <p className="text-xs mt-1 text-[var(--m3-primary)]">Perangkat baru terdeteksi{!item.read_at ? ' · Belum dibaca' : ''}</p>}
        </li>)}
      </ul>
      <p className="text-xs opacity-60 mt-4">Waktu mengikuti zona waktu perangkat. Tidak mengenali login ini? Ubah kata sandi melalui pengaturan akun. Email keamanan dapat dibatasi, tetapi riwayat tetap tersimpan.</p>
    </PlaylistActionDialog>
  );
}

export function AccountLoginSecurity() {
  const { userId } = useAuth();
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" onClick={() => setOpen(true)} className="w-full flex items-center gap-3.5 px-4 py-3.5 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04]">
      <span className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-[var(--m3-primary)]/15 text-[var(--m3-primary)]"><ShieldCheck size={18} /></span>
      <span><span className="block text-[14.5px] font-semibold">Keamanan login</span><span className="block text-[12.5px] opacity-60 mt-0.5">Riwayat login dan peringatan perangkat baru</span></span>
    </button>
    {open && <HistoryDialog key={userId} onClose={() => setOpen(false)} />}
  </>;
}

/** History/in-app alerts do not depend on Resend, push permissions or email quota. */
export function LoginSecurityBootstrap() {
  const { userId, ready, isBanned } = useAuth();
  const [unread, setUnread] = useState(false);
  const [open, setOpen] = useState(false);
  const refresh = useCallback(async () => {
    try {
      const items = await fetchLoginHistory();
      return items.some(item => item.is_new_device && !item.read_at);
    } catch { return false; }
  }, []);
  useEffect(() => {
    if (!ready || !userId || isBanned) return;
    let active = true;
    const update = () => { void refresh().then(value => { if (active) setUnread(value); }); };
    const register = () => {
      void supabase.auth.getSession().then(({ data }) => {
        if (active && data.session?.user.id === userId) void registerLogin(data.session).then(update);
      });
    };
    register(); update();
    const retry = setTimeout(register, 15000);
    // Never await Supabase calls inside its auth-state callback (auth lock).
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN') {
        const timer = setTimeout(() => { timers.delete(timer); if (active) register(); }, 0);
        timers.add(timer);
      }
    });
    const onFocus = () => { register(); update(); };
    const interval = setInterval(() => { if (document.visibilityState === 'visible') update(); }, 60000);
    window.addEventListener('focus', onFocus);
    window.addEventListener('easvarafy:security-updated', update);
    return () => {
      active = false; listener.subscription.unsubscribe(); clearTimeout(retry); clearInterval(interval); timers.forEach(clearTimeout);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('easvarafy:security-updated', update);
    };
  }, [ready, userId, isBanned, refresh]);
  // Remount keyed by user in layout, so account changes cannot display old alerts.
  if (!ready || !userId || isBanned) return null;
  return <>
    {unread && !open && <div className="fixed left-4 right-4 z-[85] mx-auto max-w-md" style={{ top: 'calc(env(safe-area-inset-top, 0px) + 12px)' }} role="status">
      <button type="button" onClick={() => setOpen(true)} className="w-full rounded-2xl border border-[var(--m3-primary)]/30 bg-[var(--m3-surface)] text-[var(--m3-on-surface)] shadow-lg p-4 flex items-center gap-3 text-left">
        <ShieldAlert className="shrink-0 text-[var(--m3-primary)]" size={23} />
        <span><span className="block text-sm font-semibold">Login dari perangkat baru</span><span className="block text-xs opacity-70 mt-1">Ketuk untuk meninjau keamanan akun.</span></span>
      </button>
    </div>}
    {open && <HistoryDialog key={userId} onClose={() => setOpen(false)} />}
  </>;
}

export function LoginSecurityRoot() {
  const { userId } = useAuth();
  return <LoginSecurityBootstrap key={userId ?? 'guest'} />;
}
