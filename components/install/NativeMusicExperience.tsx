'use client';

import { Suspense } from 'react';
import { MusicProvider } from '@/components/MusicProvider';
import { EasvarafyShell } from '@/components/EasvarafyShell';
import { AppLinksBridge } from '@/components/native/AppLinksBridge';

export default function NativeMusicExperience({ children }: { children: React.ReactNode }) {
  return (
    <MusicProvider>
      <Suspense fallback={null}>
        <AppLinksBridge />
        <EasvarafyShell />
      </Suspense>
      {children}
    </MusicProvider>
  );
}
