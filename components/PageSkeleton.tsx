import { HomeShelvesSkeleton, QuickPicksSkeleton, TrackListSkeleton } from './Skeletons';

/** Content-shaped placeholders, never a second branded/splash loader. */
export function PageSkeleton({ variant = 'home', fullScreen = false }: { variant?: 'home' | 'profile' | 'list'; fullScreen?: boolean }) {
  return (
    <div role="status" aria-busy="true" aria-label="Memuat konten" className={`page-skeleton space-y-6 ${fullScreen ? 'min-h-dvh bg-[var(--m3-bg)] px-4 sm:px-8 pt-[calc(env(safe-area-inset-top,0px)+24px)] pb-24' : ''}`}>
      <span className="sr-only">Memuat konten…</span>
      <div aria-hidden="true" className="space-y-6 mx-auto max-w-6xl">
        {variant === 'profile' ? <><div className="skeleton-block h-36 sm:h-52 rounded-3xl" /><div className="flex gap-4 items-center"><div className="skeleton-block w-20 h-20 rounded-full shrink-0" /><div className="space-y-3 flex-1"><div className="skeleton-block h-7 w-1/2 rounded-lg" /><div className="skeleton-block h-4 w-1/3 rounded-lg" /></div></div></> : <div className="space-y-3"><div className="skeleton-block h-8 w-48 rounded-lg" /><div className="skeleton-block h-4 w-64 max-w-full rounded-lg" /></div>}
        {variant === 'list' ? <TrackListSkeleton rows={7} /> : <><QuickPicksSkeleton /><HomeShelvesSkeleton /></>}
      </div>
    </div>
  );
}
