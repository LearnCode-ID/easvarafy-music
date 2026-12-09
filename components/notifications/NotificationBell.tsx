'use client';

import { useRouter } from 'next/navigation';
import { Bell } from '@/components/icons';
import { cn } from '@/lib/utils';
import { unreadCount, useNotifications } from '@/lib/notifications/client';

/**
 * Bell trigger that navigates to the dedicated `/notification` page
 * (Instagram-style full-page inbox — no floating panel).
 *
 * `variant`:
 *  - `sidebar` — icon-only trigger in the desktop brand row.
 *  - `dock` — full bottom-nav cell (pill + "Notifikasi" label), glass dock.
 *  - `dock-liquid` — full liquid-dock cell (icon over label), iOS-style.
 * `guard` lets the liquid dock block the click while a drag just ended.
 */
export function NotificationBell({
  variant = 'sidebar',
  guard,
}: {
  variant?: 'sidebar' | 'dock' | 'dock-liquid';
  guard?: () => boolean;
}) {
  const router = useRouter();
  const { items } = useNotifications();
  const unread = unreadCount(items);

  const label = unread > 0 ? `${unread} notifikasi baru` : 'Notifikasi';

  const open = () => {
    if (guard && !guard()) return;
    router.push('/notification');
  };

  if (variant === 'dock' || variant === 'dock-liquid') {
    const liquid = variant === 'dock-liquid';
    const badge = (className: string) =>
      unread > 0 ? (
        <span
          data-testid="notification-unread-badge"
          className={cn(
            'absolute min-w-[17px] h-[17px] px-1 rounded-full bg-[#7C5CFF] text-white text-[10px] font-bold leading-[17px] text-center ring-2 ring-[var(--m3-bg)] z-10',
            className
          )}
        >
          {unread > 9 ? '9+' : unread}
        </span>
      ) : null;

    return (
      <button
        type="button"
        data-testid={`notification-bell-${variant}`}
        onClick={open}
        aria-label={label}
        title={label}
        className={cn(
          'relative h-full flex flex-col items-center justify-center whitespace-nowrap shrink-0',
          liquid
            ? 'gap-0.5 rounded-full transition-colors'
            : 'gap-1 active:scale-95 transition-transform'
        )}
      >
        {liquid ? (
          <>
            <span className="relative z-10 w-5 h-5 text-slate-900 dark:text-white dark:drop-shadow-[0_1px_3px_rgba(0,0,0,0.8)]">
              <Bell className="w-[20px] h-[20px] stroke-[1.95]" />
              {badge('-top-1.5 -right-2.5')}
            </span>
            <span className="relative z-10 text-[10.5px] leading-none font-semibold tracking-tight text-slate-900 dark:text-white dark:drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
              Notifikasi
            </span>
          </>
        ) : (
          <>
            <span className="relative flex items-center justify-center w-14 h-8 rounded-full text-slate-600 dark:text-slate-300">
              <Bell className="w-5 h-5 stroke-[1.95]" />
              {badge('-top-1 right-1.5')}
            </span>
            <span className="text-[11px] leading-none tracking-tight font-medium text-slate-500 dark:text-slate-400">
              Notifikasi
            </span>
          </>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      data-testid={`notification-bell-${variant}`}
      onClick={open}
      aria-label={unread > 0 ? `Notifikasi, ${unread} notifikasi baru, belum dibaca` : 'Notifikasi'}
      title={unread > 0 ? `${unread} notifikasi baru (belum dibaca)` : 'Notifikasi: semua sudah dibaca'}
      className="header-icon-focus relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full transition-colors text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10"
    >
      <Bell className="w-5 h-5" />
      {unread > 0 && (
        <span
          data-testid="notification-unread-badge"
          aria-hidden="true"
          className="absolute top-1 right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#7C5CFF] text-white text-[10px] font-bold leading-[17px] text-center ring-2 ring-[var(--m3-bg)]"
        >
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </button>
  );
}
