'use client';

import dynamic from 'next/dynamic';
import { PageSkeleton } from '../PageSkeleton';
import { useAuth } from '@/components/auth/AuthProvider';
import { useAppEnvironment } from '@/lib/native/useAppEnvironment';
import { canUseMusicShell } from '@/lib/native/distribution';
import { InstallLanding } from './InstallLanding';

// Public visitors never mount MusicProvider, YouTube, library sync or the player.
const NativeMusicExperience = dynamic(() => import('./NativeMusicExperience'), {
  loading: () => <LoadingApp />,
});
function LoadingApp() {
  return <PageSkeleton fullScreen />;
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
