'use client';

import { Suspense } from 'react';
import { AppDistributionGate } from '@/components/install/AppDistributionGate';

export default function UserLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<p role="status">Memuat Easvarafy…</p>}>
      <AppDistributionGate>{children}</AppDistributionGate>
    </Suspense>
  );
}
