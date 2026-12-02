'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Pause, Play, RotateCcw, Share2, SkipForward } from '@/components/icons';
import { PlaylistActionDialog } from './PlaylistActionDialog';
import { useMusic } from './MusicProvider';
import { ArtworkImage } from './ArtworkImage';
import { drawPlaylistPoster, DEFAULT_POSTER_OPTIONS, type PlaylistPosterOptions } from '@/lib/ui/playlistPoster';
import { playlistFileName, savePlaylistBlob } from '@/lib/ui/playlistPresentation';
import { PLAYLIST_COVER_PREFIX, resolvePlaylistCover } from '@/lib/social/playlistCover';
import { validateProfileFile } from '@/lib/social/profilePage';
import type { UserPlaylist } from '@/lib/metrolist/types';

async function imageForPoster(source: string): Promise<HTMLImageElement | null> {
  let url = source;
  if (source.startsWith(PLAYLIST_COVER_PREFIX)) url = await resolvePlaylistCover(source) || '';
  if (!/^(https?:|blob:)/.test(url)) return null;
  try {
    return await new Promise(resolve => {
      const image = new window.Image();
      const finish = (value: HTMLImageElement | null) => { clearTimeout(timeout); image.onload = null; image.onerror = null; resolve(value); };
      const timeout = setTimeout(() => finish(null), 8000);
      image.crossOrigin = 'anonymous';
      image.onload = () => finish(image.naturalWidth && image.naturalHeight ? image : null);
      image.onerror = () => finish(null);
      image.src = url;
    });
  } finally {
    if (url.startsWith('blob:') && source.startsWith(PLAYLIST_COVER_PREFIX)) URL.revokeObjectURL(url);
  }
}

const TABS = ['Foto', 'Kartu', 'Efek', 'Stiker', 'Latar'] as const;
const COLORS = ['#6bbdc5', '#ffe4bc', '#ffc04c', '#ff9957', '#ff7aa4', '#dce2ef'];

export function PlaylistPosterEditor({ playlist, onClose }: { playlist: UserPlaylist; onClose: () => void }) {
  const { currentTrack, isPlaying, togglePlayPause, nextTrack, showToast } = useMusic();
  const canvas = useRef<HTMLCanvasElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [options, setOptions] = useState<PlaylistPosterOptions>({ ...DEFAULT_POSTER_OPTIONS });
  const [tab, setTab] = useState<typeof TABS[number]>('Foto');
  const [images, setImages] = useState<Map<string, HTMLImageElement>>(new Map());
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [renderError, setRenderError] = useState('');
  const [rendered, setRendered] = useState(false);
  const sources = useMemo(() => [...new Set([...playlist.tracks.slice(0, 4).map(track => track.thumbnail), playlist.coverUrl || ''].filter(Boolean))], [playlist.tracks, playlist.coverUrl]);
  useEffect(() => {
    let active = true;
    void Promise.all(sources.map(async source => [source, await imageForPoster(source)] as const)).then(entries => {
      if (!active) return;
      setImages(new Map(entries.filter((entry): entry is readonly [string, HTMLImageElement] => entry[1] !== null)));
      if (entries.some(([, image]) => !image)) setNotice('Sebagian cover tidak dapat dimuat. Poster memakai inisial untuk cover tersebut.');
      setLoading(false);
    }).catch(() => { if (active) { setLoading(false); setNotice('Cover belum dapat dimuat. Kamu tetap bisa membuat poster dengan inisial.'); } });
    return () => { active = false; };
  }, [sources]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (!canvas.current) return;
      try { drawPlaylistPoster(canvas.current, playlist, options, images, photo, getComputedStyle(document.body).fontFamily); setRendered(true); setRenderError(''); }
      catch (error) { setRendered(false); setRenderError(error instanceof Error ? error.message : 'Poster belum dapat digambar.'); }
    });
    return () => cancelAnimationFrame(frame);
  }, [playlist, options, images, photo]);
  const update = <K extends keyof PlaylistPosterOptions>(key: K, value: PlaylistPosterOptions[K]) => setOptions(previous => ({ ...previous, [key]: value }));
  const upload = async (file?: File) => {
    if (!file) return;
    try {
      validateProfileFile(file);
      const url = URL.createObjectURL(file);
      try {
        const image = await imageForPoster(url);
        if (!image) throw new Error('Foto tidak dapat dibaca. Pilih JPG, PNG, atau WebP lain.');
        if (image.naturalWidth * image.naturalHeight > 60_000_000) throw new Error('Resolusi foto terlalu besar. Pilih foto di bawah 60 megapiksel.');
        setPhoto(image); setNotice('Foto hanya dipakai di poster ini, tidak diunggah atau mengubah cover playlist.');
      } finally { URL.revokeObjectURL(url); }
    } catch (error) { setNotice(error instanceof Error ? error.message : 'Foto belum dapat dipakai.'); }
  };
  const exportImage = async (share: boolean) => {
    if (!canvas.current || busy || !rendered) return;
    setBusy(true);
    try {
      const blob = await new Promise<Blob>((resolve, reject) => canvas.current!.toBlob(result => result ? resolve(result) : reject(new Error('Gagal menyiapkan PNG.')), 'image/png'));
      const filename = playlistFileName(playlist.name, 'png');
      const file = new File([blob], filename, { type: 'image/png' });
      if (share && navigator.canShare?.({ files: [file] }) && navigator.share) await navigator.share({ files: [file] });
      else {
        const destination = await savePlaylistBlob(blob, filename);
        showToast(destination === 'native-documents' ? 'Poster tersimpan di Dokumen/Easvarafy.' : share ? 'Berbagi gambar belum didukung. Unduhan PNG dimulai.' : 'Unduhan poster PNG dimulai.');
      }
    } catch (error) {
      if (!(error instanceof Error && error.name === 'AbortError')) setNotice(error instanceof Error ? error.message : 'Poster belum dapat diekspor.');
    } finally { setBusy(false); }
  };
  const slider = (key: 'darkness' | 'blur' | 'glow' | 'tilt', label: string, max = 100) => <label className="poster-slider" key={key}><span>{label}<output>{options[key]}{key === 'tilt' ? '°' : '%'}</output></span><input aria-label={label} type="range" disabled={key === 'blur' && !photo} min="0" max={max} value={options[key]} onChange={event => update(key, Number(event.target.value))} /></label>;
  return <PlaylistActionDialog title="Poster playlist" closeLabel="Tutup editor poster" appearance="poster-editor" onClose={onClose} headerActions={<div className="poster-header-actions"><button className="playlist-icon" aria-label="Reset poster" onClick={() => { setOptions({ ...DEFAULT_POSTER_OPTIONS }); setPhoto(null); setNotice(''); }}><RotateCcw /></button><button className="playlist-icon" aria-label="Bagikan poster" disabled={loading || busy || !rendered} onClick={() => void exportImage(true)}><Share2 /></button><button className="poster-save" disabled={loading || busy || !rendered} onClick={() => void exportImage(false)}>{busy ? <Loader2 className="animate-spin" size={18} /> : 'Simpan'}</button></div>}>
    <div className="poster-preview"><canvas ref={canvas} data-testid="playlist-poster-canvas" aria-label={`Pratinjau poster ${playlist.name}`} role="img" />{loading && <span role="status">Menyiapkan cover…</span>}</div>
    <div role="tablist" aria-label="Pengaturan poster" className="poster-tabs">{TABS.map(item => <button type="button" role="tab" aria-selected={tab === item} key={item} onClick={() => setTab(item)}>{item}</button>)}</div>
    <div className="poster-controls">
      {renderError && <p role="alert">{renderError}</p>}
      {notice && <p role="status" className="text-xs opacity-70">{notice}</p>}
      {tab === 'Foto' && <><input ref={input} type="file" accept="image/jpeg,image/png,image/webp" aria-label="Foto latar poster" className="sr-only" onChange={event => { void upload(event.target.files?.[0]); event.target.value = ''; }} /><div className="flex gap-2"><button className="profile-button" onClick={() => input.current?.click()}><ImageIcon size={16} />Pilih foto</button>{photo && <button className="profile-button" onClick={() => setPhoto(null)}>Hapus foto</button>}</div>{slider('darkness', 'Gelap')}{slider('blur', 'Kabur')}{slider('glow', 'Cahaya kartu')}<p className="text-xs opacity-60">Foto diproses di perangkat, tidak diunggah.</p></>}
      {tab === 'Kartu' && <><div className="poster-choice"><button aria-pressed={options.layout === 'grid'} onClick={() => update('layout', 'grid')}>Kolase</button><button aria-pressed={options.layout === 'stack'} onClick={() => update('layout', 'stack')}>Satu kartu</button></div>{slider('tilt', 'Kemiringan kartu', 20)}<label className="flex items-center gap-3 text-sm"><input type="checkbox" checked={options.rounded} onChange={event => update('rounded', event.target.checked)} />Sudut membulat</label></>}
      {tab === 'Efek' && <>{slider('glow', 'Cahaya kartu')}{slider('blur', 'Kabur')}{slider('darkness', 'Gelap')}<div className="poster-colors" role="group" aria-label="Warna cahaya">{COLORS.map(color => <button key={color} aria-label={`Warna ${color}`} aria-pressed={options.accent === color} style={{ background: color }} onClick={() => update('accent', color)} />)}</div></>}
      {tab === 'Stiker' && <div className="poster-choice">{(['', 'ON REPEAT', 'FAVORITES', 'LATE NIGHT'] as const).map(sticker => <button key={sticker} aria-pressed={options.sticker === sticker} onClick={() => update('sticker', sticker)}>{sticker || 'Tanpa stiker'}</button>)}</div>}
      {tab === 'Latar' && <div className="poster-choice">{([['dark', 'Gelap'], ['light', 'Terang'], ['accent', 'Warna cahaya']] as const).map(([key, label]) => <button key={key} aria-pressed={options.background === key} onClick={() => update('background', key)}>{label}</button>)}</div>}
    </div>
    {currentTrack && <div className="poster-mini-player"><ArtworkImage src={currentTrack.thumbnail} alt="" className="h-10 w-10 shrink-0" rounded="rounded-lg" /><span className="min-w-0 flex-1"><strong className="block text-xs truncate">{currentTrack.title}</strong><span className="block text-xs opacity-60 truncate">{currentTrack.artist}</span></span><button className="playlist-icon" aria-label={isPlaying ? 'Jeda musik' : 'Putar musik'} onClick={togglePlayPause}>{isPlaying ? <Pause className="fill-current" /> : <Play className="fill-current" />}</button><button className="playlist-icon" aria-label="Lagu berikutnya" onClick={() => nextTrack(true)}><SkipForward className="fill-current" /></button></div>}
  </PlaylistActionDialog>;
}
