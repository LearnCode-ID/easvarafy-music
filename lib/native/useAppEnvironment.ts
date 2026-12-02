'use client';

import { useSyncExternalStore } from 'react';
import { Capacitor } from '@capacitor/core';

const subscribe = () => () => {};
const serverSnapshot = () => 'checking' as const;
const snapshot = (): 'native' | 'web' => Capacitor.isNativePlatform() ? 'native' : 'web';

/** Hydration-safe: do not paint the install page inside the APK before bridge detection. */
export function useAppEnvironment() {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
