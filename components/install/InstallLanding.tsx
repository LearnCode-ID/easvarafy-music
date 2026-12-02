'use client';

import Link from 'next/link';
import { useState, useSyncExternalStore } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { ArrowDownToLine, ArrowUpRight, Headphones, ShieldCheck, Smartphone } from '@/components/icons';
import { androidOpenIntent, APK_DOWNLOAD_URL } from '@/lib/native/distribution';
import { APP_UPDATE_URL } from '@/lib/app/version';
import { useAuth } from '@/components/auth/AuthProvider';

const subscribe = () => () => {};
const isAndroid = () => /Android/i.test(navigator.userAgent);
const serverAndroid = () => false;

export function InstallLanding() {
  const pathname = usePathname();
  const query = useSearchParams();
  const android = useSyncExternalStore(subscribe, isAndroid, serverAndroid);
  const [attempted, setAttempted] = useState(false);
  const auth = useAuth();
  const content = pathname.startsWith('/playlist') ? 'playlist ini' : pathname.startsWith('/profile') ? 'profil ini' : pathname.startsWith('/blend') ? 'Blend ini' : 'musik favoritmu';
  const openHref = androidOpenIntent(pathname, query.toString());
  return (
    <main data-testid="install-landing" className="min-h-dvh bg-[var(--m3-bg)] text-[var(--m3-on-surface)] px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] flex flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-3 font-bold text-lg" aria-label="Easvarafy beranda">
          {/* Existing brand asset, not a mock application screenshot. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/favicon.svg" width="42" height="42" alt="" className="rounded-xl" />
          Easvarafy
        </Link>
        <span className="rounded-full border border-[var(--m3-outline-variant)] px-3 py-1 text-xs">Untuk Android</span>
      </header>
      <section className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-12 py-14 md:grid-cols-[1.4fr_1fr]">
        <div className="max-w-xl">
          <p className="mb-5 flex items-center gap-2 text-sm font-medium text-[var(--m3-primary)]"><Headphones size={18} aria-hidden="true" /> Musik untuk setiap suasana</p>
          <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-[1.12]">Lanjutkan di<br /><span className="text-[var(--m3-primary)]">Easvarafy.</span></h1>
          <p className="mt-6 text-base sm:text-lg leading-relaxed text-[var(--m3-on-surface-variant)]">Buka {content} di aplikasi. Belum punya Easvarafy? Unduh APK Android, lalu pasang di perangkatmu.</p>
          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            {android && <a href={openHref} onClick={() => setAttempted(true)} className="inline-flex min-h-12 justify-center items-center gap-2 rounded-full bg-[var(--m3-primary)] px-6 py-3 font-bold text-[var(--m3-on-primary)]"><Smartphone size={18} aria-hidden="true" />Buka aplikasi</a>}
            <a href={APK_DOWNLOAD_URL} className="inline-flex min-h-12 justify-center items-center gap-2 rounded-full border border-[var(--m3-outline-variant)] px-6 py-3 font-bold"><ArrowDownToLine size={18} aria-hidden="true" />Download APK</a>
          </div>
          <p className="mt-4 text-sm leading-relaxed text-[var(--m3-on-surface-variant)]">{android ? 'Jika aplikasi belum terpasang atau tidak terbuka, pilih Download APK. Instalasi tetap memerlukan persetujuanmu.' : 'Buka halaman ini di HP Android untuk memasang atau membuka aplikasi.'}</p>
          {(attempted || query.get('open_app') === '1') && <p role="status" className="mt-4 rounded-2xl border border-[var(--m3-outline-variant)] p-4 text-sm leading-relaxed">Masih di browser? Pastikan APK terbaru terpasang dan “Buka tautan yang didukung” aktif di pengaturan Easvarafy. Browser dalam aplikasi pesan mungkin perlu opsi “Buka secara eksternal”.</p>}
          <a href={APP_UPDATE_URL} className="mt-6 inline-flex items-center gap-1 text-sm underline underline-offset-4">Panduan unduh dan pemasangan<ArrowUpRight size={14} aria-hidden="true" /></a>
        </div>
        <div aria-hidden="true" className="hidden md:flex aspect-square max-w-sm items-center justify-center rounded-[3rem] border border-[var(--m3-outline-variant)] bg-[radial-gradient(ellipse_at_top,var(--m3-primary-soft),transparent_75%)]">
          <Headphones className="h-36 w-36 text-[var(--m3-primary)]" strokeWidth={1} />
        </div>
      </section>
      <footer className="mx-auto w-full max-w-5xl flex flex-wrap justify-between items-center gap-4 text-xs text-[var(--m3-on-surface-variant)]">
        <p>Easvarafy Music · Pemutaran tersedia melalui aplikasi Android.</p>
        <div className="flex flex-wrap items-center gap-4">
          {auth.userId && <button onClick={() => void auth.signOut()} className="underline underline-offset-4">Keluar akun</button>}
          <Link href="/login?redirectTo=%2F" className="inline-flex min-h-10 items-center gap-1.5 underline underline-offset-4"><ShieldCheck size={14} aria-hidden="true" />Masuk pengembang</Link>
        </div>
      </footer>
    </main>
  );
}
