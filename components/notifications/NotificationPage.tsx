'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Bell, BellOff, CheckCheck, ChevronRight, Loader2, RefreshCw } from '@/components/icons';
import { cn } from '@/lib/utils';
import {
  dismissIncoming,
  markNotificationsRead,
  openNotificationTarget,
  refreshInbox,
  unreadCount,
  useNotifications,
} from '@/lib/notifications/client';
import { categoryMeta, formatRelativeTime, type InboxItem } from '@/lib/notifications/shared';
import { useBackHandler } from '@/lib/native/backButton';

/**
 * Dedicated `/notification` page (Instagram-style): back arrow top-left,
 * full inbox list below — replaces the old floating panel.
 */
export function NotificationPage() {
  const router = useRouter();
  const { items, loading, loaded, error } = useNotifications();
  const unread = unreadCount(items);

  useEffect(() => {
    // The inbox already lists the newest item; hide the arrival toast.
    dismissIncoming();
    void refreshInbox();
  }, []);

  const goBack = () => {
    if (window.history.length > 1) router.back();
    else router.push('/');
  };
  useBackHandler(true, goBack);

  const onItem = (item: InboxItem) => {
    void markNotificationsRead([item.id]);
    if (item.action_url) void openNotificationTarget(item.action_url);
  };

  return (
    <div className="max-w-2xl mx-auto" data-testid="notification-page">
      {/* pt-8 keeps the header clear of the floating Dynamic Island. */}
      <header className="flex items-center gap-2 mb-4 pt-8">
        <button
          type="button"
          onClick={goBack}
          aria-label="Kembali"
          title="Kembali"
          className="header-icon-focus w-11 h-11 shrink-0 rounded-full flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 -ml-2"
        >
          <ArrowLeft size={22} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight leading-tight">Notifikasi</h1>
          <p className="text-[13px] text-slate-500 dark:text-slate-400">
            {unread > 0 ? `${unread} belum dibaca` : 'Semua sudah dibaca'}
          </p>
        </div>
        {/* Manual refresh is a desktop nicety; mobile relies on mount + polling. */}
        <button
          type="button"
          onClick={() => void refreshInbox()}
          aria-label="Muat ulang"
          title="Muat ulang"
          className="header-icon-focus hidden sm:flex w-11 h-11 shrink-0 rounded-full items-center justify-center hover:bg-black/5 dark:hover:bg-white/10"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
        </button>
        {unread > 0 && (
          <button
            type="button"
            data-testid="notification-mark-all"
            onClick={() => void markNotificationsRead()}
            className="header-icon-focus min-h-[44px] px-3 rounded-full text-[12px] font-semibold text-[#7C5CFF] hover:bg-[#7C5CFF]/10 inline-flex items-center gap-1.5 shrink-0"
          >
            <CheckCheck className="w-4 h-4" />
            Tandai dibaca
          </button>
        )}
      </header>

      {items.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <span className="mx-auto w-12 h-12 rounded-2xl bg-[#7C5CFF]/12 text-[#7C5CFF] flex items-center justify-center">
            {loaded ? <BellOff className="w-6 h-6" /> : <Loader2 className="w-6 h-6 animate-spin" />}
          </span>
          <p className="mt-3 text-[15px] font-semibold">{loaded ? 'Belum ada notifikasi' : 'Memuat…'}</p>
          <p className="mt-1 text-[13px] text-slate-500 dark:text-slate-400">
            {error && loaded
              ? 'Tidak dapat memuat notifikasi. Periksa koneksi kamu.'
              : 'Pengumuman, story, dan rilis baru dari Easvarafy akan muncul di sini.'}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-black/5 dark:divide-white/[0.06] overflow-hidden rounded-3xl border border-black/5 dark:border-white/[0.08]">
          {items.map((item) => (
            <InboxRow key={item.id} item={item} onClick={() => onItem(item)} />
          ))}
        </ul>
      )}
    </div>
  );
}

function InboxRow({ item, onClick }: { item: InboxItem; onClick: () => void }) {
  const meta = categoryMeta(item.category);
  const unread = !item.read_at;
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        data-testid="notification-item"
        className={cn(
          'w-full text-left px-4 py-3.5 flex gap-3 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors',
          unread && 'bg-[#7C5CFF]/[0.06]'
        )}
      >
        <span className="relative mt-0.5 shrink-0">
          <span
            className="w-10 h-10 rounded-2xl flex items-center justify-center text-white"
            style={{ background: `linear-gradient(135deg, ${meta.color}, #7C5CFF)` }}
          >
            <Bell className="w-[18px] h-[18px]" />
          </span>
          {unread && (
            <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#7C5CFF] ring-2 ring-[var(--m3-bg)]" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span
              className="px-2 py-0.5 rounded-full text-[10.5px] font-bold uppercase tracking-wide"
              style={{ backgroundColor: `${meta.color}22`, color: meta.color }}
            >
              {meta.label}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">{formatRelativeTime(item.created_at)}</span>
          </span>
          <span className={cn('block mt-1 text-[14px] leading-snug', unread ? 'font-bold' : 'font-semibold')}>
            {item.title}
          </span>
          <span className="block mt-0.5 text-[13px] leading-snug text-slate-600 dark:text-slate-300 whitespace-pre-line line-clamp-4">
            {item.body}
          </span>
        </span>
        {item.action_url && <ChevronRight className="w-4 h-4 mt-1 shrink-0 text-slate-400" />}
      </button>
    </li>
  );
}
