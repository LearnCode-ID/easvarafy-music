'use client';

import { Suspense } from 'react';
import { PageSkeleton } from '@/components/PageSkeleton';
import { AppDistributionGate } from '@/components/install/AppDistributionGate';

export default function UserLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<PageSkeleton fullScreen />}>
      <AppDistributionGate>{children}</AppDistributionGate>
    </Suspense>
  );
}
