'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Globe2, LockKeyhole, Play, Search, Share2, ListMusic } from '@/components/icons';
import { ArtworkImage } from './ArtworkImage';
import { LibrarySkeleton } from './LibrarySkeleton';
import { useMusic } from './MusicProvider';
import { playlistPath, publicPlaylistUrl } from '@/lib/social/playlistPage';
import type { PublicUserPlaylist } from '@/lib/social/community';
import { filterProfilePlaylists, type ProfilePlaylistSort } from '@/lib/social/profilePlaylists';

type Playlist = Pick<PublicUserPlaylist, 'id' | 'name' | 'description' | 'tracks' | 'cover_url' | 'is_public' | 'updated_at'>;
export function ProfilePlaylists({ playlists, own }: { playlists: Playlist[]; own: boolean }) {
  const { playTrack, setActiveTab, showToast, libraryLoading, libraryError } = useMusic();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<ProfilePlaylistSort>('recent');
  const visible = useMemo(() => filterProfilePlaylists(playlists, query, sort), [playlists, query, sort]);
  const share = async (id: string) => {
    try {
      const url = publicPlaylistUrl(id);
      if (navigator.share) await navigator.share({ url });
      else { await navigator.clipboard.writeText(url); showToast('Tautan playlist disalin'); }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') showToast('Tautan belum dapat dibagikan. Coba lagi.');
    }
  };
  if (own && libraryLoading) return <LibrarySkeleton toolbar={false} label="Memuat playlist profil" />;
  if (own && libraryError) return <p role="alert" className="m3-card p-4 text-sm">Playlist belum dapat disinkronkan. Buka Library untuk mencoba lagi.</p>;
  return <div className="profile-playlists space-y-4">
    {playlists.length > 0 && <div className="flex flex-col sm:flex-row gap-3">
      <label className="profile-playlist-search flex items-center gap-2 flex-1 min-w-0 rounded-full px-4 py-2.5 metro-surface">
        <Search size={17} aria-hidden="true" /><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Cari playlist" aria-label="Cari playlist di profil" className="min-w-0 w-full bg-transparent text-sm outline-none" />
      </label>
      <select aria-label="Urutkan playlist profil" value={sort} onChange={event => setSort(event.target.value as ProfilePlaylistSort)} className="rounded-full px-4 py-2.5 metro-surface text-sm">
        <option value="recent">Terbaru diperbarui</option><option value="name">Nama A–Z</option><option value="tracks">Jumlah lagu</option>
      </select>
    </div>}
    {!visible.length ? <div className="m3-card p-6 space-y-3 text-sm">
      <ListMusic className="text-[var(--m3-primary)]" aria-hidden="true" />
      <p>{query.trim() ? 'Tidak ada playlist yang cocok.' : own ? 'Belum ada playlist. Mulai koleksi musikmu sendiri.' : 'Belum ada playlist publik.'}</p>
      {query.trim() ? <button type="button" className="profile-button" onClick={() => setQuery('')}>Hapus pencarian</button> : own && <button type="button" className="profile-button" onClick={() => setActiveTab('library')}>Buat playlist</button>}
    </div> : <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
      {visible.map(playlist => <article key={playlist.id} className="profile-playlist-card metro-surface rounded-2xl p-2.5 sm:p-3 min-w-0 flex flex-col">
        <Link href={playlistPath(playlist.id)} className="block min-w-0 rounded-xl" aria-label={`Buka playlist ${playlist.name}`}>
          <div className="profile-playlist-art aspect-square overflow-hidden rounded-xl mb-3">
            <ArtworkImage src={playlist.cover_url || playlist.tracks[0]?.thumbnail} alt="" className="w-full h-full object-cover" sizeHint="lg" />
          </div>
          <h3 className="font-bold text-sm sm:text-base truncate">{playlist.name}</h3>
        </Link>
        <p className="text-xs opacity-65 flex items-center gap-1 mt-1">{playlist.is_public ? <Globe2 size={12} aria-hidden="true" /> : <LockKeyhole size={12} aria-hidden="true" />}{playlist.tracks.length} lagu · {playlist.is_public ? 'Publik' : 'Privat'}</p>
        {playlist.description && <p className="text-xs opacity-65 line-clamp-2 mt-2">{playlist.description}</p>}
        <div className="flex flex-wrap items-center gap-2 mt-auto pt-3">
          <button type="button" disabled={!playlist.tracks.length} aria-label={`Putar playlist ${playlist.name}`} className="profile-playlist-play inline-flex items-center justify-center gap-1.5 h-10 px-3 rounded-full text-xs font-semibold disabled:opacity-40" onClick={() => { if (playlist.tracks[0]) playTrack(playlist.tracks[0], playlist.tracks); }}><Play size={14} fill="currentColor" aria-hidden="true" />Putar</button>
          {playlist.is_public && <button type="button" aria-label={`Bagikan playlist ${playlist.name}`} className="profile-playlist-share w-10 h-10 rounded-full grid place-items-center" onClick={() => void share(playlist.id)}><Share2 size={16} aria-hidden="true" /></button>}
        </div>
      </article>)}
    </div>}
  </div>;
}
