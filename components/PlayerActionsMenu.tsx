'use client';

import React, { useState } from 'react';
import { ArrowLeft, MoreHorizontal, Clock, Heart, ListPlus, MessageSquareQuote, MoonStar, PictureInPicture2, Radio, Repeat, RotateCcw, RotateCw, Share2, Shuffle, Sliders, UserRound, Disc3, Video } from '@/components/icons';
import { PlaylistActionDialog } from './PlaylistActionDialog';
import { DownloadMenuItem } from './DownloadButton';
import { useMusic } from './MusicProvider';

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2];

/** Extra player actions live in one bottom sheet, never in the transport strip. */
export function PlayerActionsMenu({ onClose, onSleep, onEqualizer, onAmbient, onShareLyrics, onSeekBackward, onSeekForward }: {
  onClose: () => void;
  onSleep: () => void;
  onEqualizer: () => void;
  onAmbient: () => void;
  onShareLyrics: () => void;
  onSeekBackward: () => void;
  onSeekForward: () => void;
}) {
  const [more, setMore] = useState(false);
  const { currentTrack: track, isLiked, toggleLike, openPlaylistPicker, startRadio, openDetail,
    setIsNowPlayingOpen, showToast, toggleShuffle, cycleRepeat, queueState, settings, updateSettings,
    sleepTimerMinutes, sleepTimerEndOfTrack, showVideoStage, setShowVideoStage, popupMode,
    toggleBackgroundPopup } = useMusic();
  if (!track) return null;
  const liked = isLiked(track.videoId);
  const artist = track.artists.find(item => item.artistId);
  const run = (action: () => void) => { onClose(); action(); };
  const share = async () => {
    // Share an existing catalogue URL; no fabricated in-app song route.
    const url = `https://music.youtube.com/watch?v=${encodeURIComponent(track.videoId)}`;
    try {
      if (navigator.share) await navigator.share({ title: track.title, url });
      else { await navigator.clipboard.writeText(url); showToast('Tautan lagu disalin.'); }
      onClose();
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) showToast('Lagu belum dapat dibagikan.');
    }
  };
  const row = (icon: React.ReactNode, label: string, action: () => void, extra?: Record<string, string>) => (
    <button type="button" className="player-action-row" onClick={() => run(action)} {...extra}>{icon}<span>{label}</span></button>
  );
  return (
    <PlaylistActionDialog title={more ? 'Pengaturan pemutar' : 'Opsi lagu'} label="Opsi lagu" closeLabel="Tutup opsi lagu" appearance="player-actions" onClose={onClose}>
      {!more ? <>
      <div className="player-action-quick">
        <button type="button" onClick={() => run(() => openPlaylistPicker(track))} aria-label="Add current track to playlist"><ListPlus /><span>Tambah</span></button>
        <button type="button" onClick={() => toggleLike(track)} aria-pressed={liked} aria-label={liked ? 'Unlike track' : 'Like track'} className={liked ? 'text-[var(--m3-primary)]' : ''}><Heart className={liked ? 'fill-current' : ''} /><span>Favorit</span></button>
        <button type="button" onClick={() => void share()}><Share2 /><span>Bagikan</span></button>
      </div>
      <div className="player-action-group">
        {row(<Radio />, 'Buat stasiun radio', () => { void startRadio(track); })}
        {artist?.artistId && row(<UserRound />, 'Buka artis', () => { openDetail({ kind: 'artist', id: artist.artistId!, title: artist.name }); setIsNowPlayingOpen(false); })}
        {track.album?.albumId && row(<Disc3 />, 'Buka album', () => { openDetail({ kind: 'album', id: track.album!.albumId!, title: track.album!.name }); setIsNowPlayingOpen(false); })}
        {row(<MessageSquareQuote />, 'Bagikan lirik', onShareLyrics, { 'data-testid': 'open-lyrics-share-btn' })}
        <DownloadMenuItem track={track} onDone={onClose} />
      </div>
      <div className="player-action-group">
        {row(<Clock />, sleepTimerEndOfTrack ? 'Timer tidur · akhir lagu' : sleepTimerMinutes !== null ? `Timer tidur · ${sleepTimerMinutes} menit` : 'Pengatur waktu tidur', onSleep, { 'data-testid': 'open-sleep-timer-btn', 'aria-label': 'Configure Sleep Timer' })}
        {row(<Sliders />, 'Equalizer', onEqualizer, { 'data-testid': 'open-equalizer-btn', 'aria-label': 'Open Audio Equalizer' })}
        <button type="button" className="player-action-row" onClick={() => setMore(true)}><MoreHorizontal /><span>Lainnya</span></button>
      </div>
      </> : <>
      <button type="button" className="player-action-row" onClick={() => setMore(false)}><ArrowLeft /><span>Kembali</span></button>
      <div className="player-action-group">
        <button type="button" className="player-action-row" onClick={toggleShuffle} aria-label="Toggle shuffle" aria-pressed={queueState.shuffle}><Shuffle /><span>Acak</span><span className="player-action-value">{queueState.shuffle ? 'Aktif' : 'Mati'}</span></button>
        <button type="button" className="player-action-row" onClick={cycleRepeat} aria-label={`Repeat mode: ${queueState.repeat}`}><Repeat /><span>Ulangi</span><span className="player-action-value">{queueState.repeat === 'one' ? 'Satu' : queueState.repeat === 'all' ? 'Semua' : 'Mati'}</span></button>
        <label className="player-action-row"><span>Kecepatan</span><select aria-label="Playback speed" value={settings.playbackRate} onChange={e => updateSettings({ playbackRate: Number(e.target.value) })}>{SPEED_OPTIONS.map(rate => <option key={rate} value={rate}>{rate}×</option>)}</select></label>
      </div>
      <div className="player-action-group">
        {row(<RotateCcw />, `Mundur ${settings.seekDurationSeconds || 10} detik`, onSeekBackward)}
        {row(<RotateCw />, `Maju ${settings.seekDurationSeconds || 10} detik`, onSeekForward)}
        {row(<Video />, showVideoStage ? 'Tampilkan cover' : 'Tampilkan video', () => setShowVideoStage(!showVideoStage))}
        {row(<PictureInPicture2 />, popupMode !== 'off' ? 'Tutup pemutar mengambang' : 'Pemutar mengambang', () => { toggleBackgroundPopup(); setIsNowPlayingOpen(false); }, { 'aria-label': 'Pop out Dynamic Island' })}
        {row(<MoonStar />, 'Ambient display', onAmbient, { 'data-testid': 'open-aod-btn', 'aria-label': 'Open Ambient Always-On Display' })}
      </div>
      </>}
    </PlaylistActionDialog>
  );
}
