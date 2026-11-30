'use client';

import dynamic from 'next/dynamic';
import { useAuth } from '@/components/auth/AuthProvider';
import { useAppEnvironment } from '@/lib/native/useAppEnvironment';
import { APK_DOWNLOAD_URL, canUseMusicShell } from '@/lib/native/distribution';
import { InstallLanding } from './InstallLanding';

// Public visitors never mount MusicProvider, YouTube, library sync or the player.
const NativeMusicExperience = dynamic(() => import('./NativeMusicExperience'), {
  loading: () => <LoadingApp />,
});
function LoadingApp() {
  return <div className="min-h-dvh grid place-items-center bg-[var(--m3-bg)]"><div><p role="status">Memuat Easvarafy…</p><noscript><p>Aktifkan JavaScript untuk membuka aplikasi, atau <a href={APK_DOWNLOAD_URL}>Download APK Easvarafy</a>.</p></noscript></div></div>;
}
export function AppDistributionGate({ children }: { children: React.ReactNode }) {
  const environment = useAppEnvironment();
  const auth = useAuth();
  if (environment === 'checking') return <LoadingApp />;
  if (canUseMusicShell(environment === 'native', auth.ready, auth.role, auth.isBanned)) {
    return <NativeMusicExperience>{children}</NativeMusicExperience>;
  }
  return <InstallLanding />;
}
