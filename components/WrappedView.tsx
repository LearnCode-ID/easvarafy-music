'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { WrappedArchives } from './WrappedArchives';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, ArrowDown, ArrowUp, Pause, Play, Share2, Download, Volume2, VolumeX } from '@/components/icons';
import { useMusic } from './MusicProvider';
import { useAuth } from './auth/AuthProvider';
import { ArtworkImage } from './ArtworkImage';
import { PageSkeleton } from './PageSkeleton';
import { WrappedIntro, WrappedRibbons } from './WrappedWelcome';
import { buildWrapped, wrappedMonth, wrappedStories, type WrappedData, type WrappedStory } from '@/lib/wrapped/model';
import { useBackHandler } from '@/lib/native/backButton';
import type { Track } from '@/lib/metrolist/types';

const number = (value: number) => value.toLocaleString('id-ID');
function TrackArtwork({ track, className = '' }: { track?: Track; className?: string }) {
  return <div className={`wrapped-artwork ${className}`}>{track?.thumbnail ? <ArtworkImage src={track.thumbnail} alt={`Sampul ${track.title}`} className="w-full h-full object-cover" /> : <span aria-hidden="true">♫</span>}</div>;
}
function StoryContent({ story, data, play }: { story: WrappedStory; data: WrappedData; play: (track: Track) => void }) {
  const top = data.songs[0]; const artist = data.artists[0];
  if (story.id==='song') return <><p className="wrapped-eyebrow">LAGU NOMOR SATUMU</p><TrackArtwork track={top?.track} className="wrapped-feature-art" /><h2>{story.title}</h2><p>{story.body}</p><span className="wrapped-stat-note">{number(top?.plays||0)} pemutaran tercatat</span><button className="wrapped-inline-play" onClick={()=>top&&play(top.track)} aria-label="Putar lagu teratas"><Play size={18} /> Putar lagu</button></>;
  if (story.id==='artist') return <><h2 className="wrapped-small-heading">Artis Teratas Saya</h2><div className="wrapped-ticket"><div className="wrapped-ticket-main"><TrackArtwork track={artist?.track} /><h3>{story.title}</h3><div className="wrapped-ticket-stats"><span>{number(artist?.plays||0)}<small>pemutaran tercatat</small></span><span>{Math.floor((artist?.seconds||0)/60)}<small>menit tercatat</small></span></div><small className="wrapped-ticket-caption">Sampul lagu teratas artis</small></div><div className="wrapped-ticket-stub">EASVARAFY / WRAPPED <span>ARTIS TERATAS KE–1</span></div></div></>;
  if (story.id==='artists') return <><h2 className="wrapped-small-heading">{story.title}</h2><div className="wrapped-artist-collection">{data.artists.map((item,i)=><button key={item.name} className="wrapped-mini-ticket" onClick={()=>play(item.track)} aria-label={`Putar ${item.track.title}`}><div><TrackArtwork track={item.track}/><strong>{item.name}</strong><small>{item.plays} putaran tercatat</small></div><span>WRAPPED / {data.month.key}<small>ARTIS KE–{i+1}</small></span></button>)}</div><ol className="wrapped-artist-names">{data.artists.map((item,i)=><li key={item.name}><span>{i+1}</span> {item.name}</li>)}</ol></>;
  if (story.id==='songs') {
    const rows = data.songs.map(s=>({name:s.track.title,detail:`${s.track.artist} · ${s.plays} putaran`,track:s.track}));
    return <><h2>{story.title}</h2><div className="wrapped-ranking">{rows.map((row,i)=><button key={row.name+row.track.videoId} onClick={()=>play(row.track)} aria-label={`Putar ${row.track.title}`}><span>{i+1}</span><TrackArtwork track={row.track} /><span><strong>{row.name}</strong><small>{row.detail}</small></span><Play size={17} /></button>)}</div></>;
  }
  if (story.id==='summary') return <><div className="wrapped-summary-collage">{data.songs.slice(0,3).map(s=><TrackArtwork key={s.track.videoId} track={s.track} />)}</div><h2>{story.title}</h2><div className="wrapped-summary-stats"><div><small>Artis Teratas</small><strong>{artist?.name}</strong></div><div><small>Lagu Teratas</small><strong>{top?.track.title}</strong></div><div><small>Menit tercatat</small><strong>{number(data.minutes)}</strong></div><div><small>Lagu berbeda</small><strong>{number(data.uniqueTracks)}</strong></div></div></>;
  return <>{story.id==='minutes' ? <><p className="wrapped-overline">Waktu yang punya soundtrack.</p><h2 className="wrapped-huge-number">{number(data.minutes)}</h2><h3>menit mendengarkan</h3><p className="wrapped-stat-note">Dari sesi yang tercatat bulan ini.</p></> : <><h2>{story.title}</h2><p>{story.body}</p>{story.id==='persona'&&<span className="wrapped-persona-detail">{data.activeDays} hari aktif tercatat · jam favorit {String(data.peakHour).padStart(2,'0')}.00 WIB</span>}</>}</>;
}
function WrappedExperience({ data, name, startStory, archived=false }: { data: WrappedData; name: string; startStory: boolean; archived?:boolean }) {
  const router = useRouter();
  const { currentTrack, isPlaying, togglePlayPause, playTrack, volume, setVolume, showToast } = useMusic();
  const [started, setStarted] = useState(startStory);
  const [index, setIndex] = useState(0);
  const [busy,setBusy] = useState(false);
  const [prepared,setPrepared] = useState<{id:string;file:File}|null>(null);
  const [exportError,setExportError] = useState('');
  const [notice,setNotice] = useState('');
  const container = useRef<HTMLDivElement>(null);
  const previousVolume = useRef(85);
  const stories = useMemo(()=>wrappedStories(data,name),[data,name]);
  const story = stories[index];
  const exit = () => router.push(archived?'/wrapped?archive=1':'/');
  useBackHandler(true,exit);
  useEffect(()=>{
    const key=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!document.querySelector('[aria-modal="true"]'))router.push(archived?'/wrapped?archive=1':'/');};
    window.addEventListener('keydown',key);
    return()=>window.removeEventListener('keydown',key);
  },[router,archived]);
  useEffect(()=>{
    const overflow=document.body.style.overflow;document.body.style.overflow='hidden';
    return ()=>{document.body.style.overflow=overflow;};
  },[]);
  useEffect(()=>{
    if (!started || !data.plays) return;
    const root=container.current;if(!root)return;
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries) if(entry.isIntersecting&&entry.intersectionRatio>=.6) setIndex(Number((entry.target as HTMLElement).dataset.index));
    },{root,threshold:.6});
    root.querySelectorAll('[data-index]').forEach(el=>observer.observe(el));
    return ()=>observer.disconnect();
  },[started,data.plays]);
  // Prepare outside the share click so native Web Share retains user activation.
  useEffect(()=>{
    if(!started||!data.plays)return;
    let cancelled=false;
    const prepare=async()=>{
      try {
        const {drawWrappedStory,loadWrappedArtwork,canvasPng}=await import('@/lib/wrapped/share');
        const image=await loadWrappedArtwork(story.id==='song'?data.songs[0]?.track.thumbnail:story.id==='artist'?data.artists[0]?.track.thumbnail:undefined);
        if(cancelled)return;
        const artwork=new Map<string,HTMLImageElement>();
        const sources=story.id==='songs'||story.id==='summary'?data.songs.map(s=>s.track.thumbnail):story.id==='artists'?data.artists.map(a=>a.track.thumbnail):[];
        await Promise.all([...new Set(sources)].map(async source=>{const image=await loadWrappedArtwork(source);if(image)artwork.set(source,image);}));
        if(cancelled)return;
        await document.fonts.ready;
        const canvas=document.createElement('canvas');drawWrappedStory(canvas,data,story,name,image,artwork);
        const blob=await canvasPng(canvas);
        if(!cancelled){setPrepared({id:story.id,file:new File([blob],`easvarafy-wrapped-${data.month.key}-${story.id}.png`,{type:'image/png'})});setExportError('');}
      } catch { if(!cancelled)setExportError('Story belum dapat disiapkan. Coba pindah halaman lalu kembali.'); }
    };
    const timer=setTimeout(()=>void prepare(),160);
    return()=>{cancelled=true;clearTimeout(timer);};
  },[started,story,data,name]);
  const go=(next:number)=>{
    const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    container.current?.querySelectorAll<HTMLElement>('[data-index]')[next]?.scrollIntoView({block:'start',behavior:reduce?'instant':'smooth'});
  };
  const download=async()=>{
    if(prepared?.id!==story.id||busy)return;
    setBusy(true);
    try { const {savePlaylistBlob}=await import('@/lib/ui/playlistPresentation'); const result=await savePlaylistBlob(prepared.file,prepared.file.name);setNotice(result==='native-documents'?'Gambar tersimpan di Dokumen/Easvarafy. Buka WhatsApp → Status untuk memilihnya.':'Unduhan gambar dimulai. Pilih gambar di WhatsApp → Status.'); }
    catch(error){setNotice(error instanceof Error?error.message:'Gambar belum dapat disimpan.');}finally{setBusy(false);}
  };
  const share=async()=>{
    if(prepared?.id!==story.id||busy)return;
    if(!navigator.canShare?.({files:[prepared.file]}) || !navigator.share){setNotice('Perangkat ini belum mendukung berbagi gambar langsung. Simpan gambar, lalu pilih di WhatsApp → Status.');return;}
    setBusy(true);
    try { await navigator.share({files:[prepared.file]}); }
    catch(error){if(!(error instanceof Error&&error.name==='AbortError'))setNotice('Menu berbagi belum dapat dibuka. Simpan gambar untuk dipilih di WhatsApp → Status.');}finally{setBusy(false);}
  };
  const play=(track:Track)=>{playTrack(track,data.songs.map(s=>s.track));showToast(`Memutar ${track.title}`);};
  const mute=()=>{if(volume>0){previousVolume.current=volume;setVolume(0);}else setVolume(previousVolume.current||85);};
  if(!started) return <div className="wrapped-experience"><nav className="wrapped-period-picker" aria-label="Periode Wrapped"><button onClick={()=>router.push('/wrapped?archive=1')}>Arsip</button>{archived?<span>Snapshot tersimpan · {data.month.label}</span>:<><button aria-pressed={data.month.key!==wrappedMonth().key} onClick={()=>router.push('/wrapped')}>Bulan lalu</button><button aria-pressed={data.month.key===wrappedMonth().key} onClick={()=>router.push('/wrapped?period=current')}>Bulan ini</button></>}</nav><WrappedIntro month={data.month.label} artwork={data.songs[0]?.track.thumbnail} onStart={()=>setStarted(true)} onClose={exit} /></div>;
  if(!data.plays)return <div className="wrapped-experience wrapped-empty"><WrappedRibbons /><p className="wrapped-eyebrow">EASVARAFY WRAPPED · {data.month.label}</p><h1>Ceritamu belum<br />tercatat di sini.</h1><p>Belum ada sesi dengar yang tercatat untuk bulan ini. Putar musik dan aktifkan personalisasi agar sorotan berikutnya bisa terbentuk.</p><button className="wrapped-pill" onClick={exit}>Jelajahi musik</button>{data.month.key!==wrappedMonth().key&&<button className="wrapped-text-button" onClick={()=>router.push('/wrapped?period=current')}>Lihat bulan ini</button>}<p className="wrapped-disclosure">Wrapped memakai aktivitas personalisasi yang masih tersimpan, bukan jumlah putaran sepanjang waktu.</p></div>;
  return <div className="wrapped-experience" data-testid="wrapped-experience" style={{'--wrapped-accent':story.accent} as React.CSSProperties}>
    <header className="wrapped-header"><button onClick={exit} aria-label="Tutup Wrapped"><ArrowLeft /></button><span className="wrapped-brand">easvarafy<span>{archived?'ARSIP':'WRAPPED'} / {data.month.key}</span></span><button onClick={mute} aria-label={volume>0?'Bisukan musik':'Aktifkan suara'}>{volume>0?<Volume2 />:<VolumeX />}</button></header>
    <div className="wrapped-progress" aria-label={`Story ${index+1} dari ${stories.length}`}>{stories.map((s,i)=><span key={s.id} data-active={i<=index} />)}</div>
    {currentTrack&&<button className="wrapped-playing" onClick={togglePlayPause} aria-label={isPlaying?'Jeda musik Wrapped':'Lanjutkan musik Wrapped'}>{isPlaying?<Pause size={12}/>:<Play size={12}/>}<span>{currentTrack.title} · {currentTrack.artist}</span></button>}
    <div className="wrapped-scroll" ref={container} tabIndex={0} aria-label="Cerita Wrapped, gulir ke bawah" onKeyDown={event=>{
      if(event.target!==event.currentTarget)return;
      if(['ArrowDown','PageDown',' '].includes(event.key)){event.preventDefault();go(Math.min(stories.length-1,index+1));}
      if(['ArrowUp','PageUp'].includes(event.key)){event.preventDefault();go(Math.max(0,index-1));}
      if(event.key==='Escape')exit();
    }}>
      {stories.map((item,i)=><section data-index={i} key={item.id} data-story={item.id} className={`wrapped-story wrapped-story-${item.id}`} aria-label={item.id==='greeting'?'Sambutan':item.id==='minutes'?'Menit mendengarkan':item.id} style={{'--wrapped-accent':item.accent} as React.CSSProperties}>
        <WrappedRibbons /><div className="wrapped-story-content"><StoryContent story={item} data={data} play={play}/></div>
      </section>)}
    </div>
    <footer className="wrapped-footer">
      <div className="wrapped-footer-actions"><button className="wrapped-step" onClick={()=>go(index?index-1:0)} disabled={!index} aria-label="Story sebelumnya"><ArrowUp/></button>
      <button className="wrapped-share" disabled={prepared?.id!==story.id||busy} onClick={()=>void share()}><Share2 size={17}/>{busy?'Mohon tunggu…':prepared?.id===story.id?'Bagikan story ini':'Menyiapkan…'}</button>
      <button className="wrapped-step" disabled={prepared?.id!==story.id||busy} onClick={()=>void download()} aria-label="Simpan story PNG"><Download/></button>
      <button className="wrapped-step" onClick={()=>index===stories.length-1?exit():go(index+1)} aria-label={index===stories.length-1?'Selesai':'Story berikutnya'}><ArrowDown/></button></div>
      <p className="wrapped-share-hint">Pilih WhatsApp → Status di menu berbagi.</p>
      <details className="wrapped-data-note"><summary>Tentang data Wrapped</summary><p>Sorotan aktivitas personalisasi yang masih tersimpan untuk {data.month.label} (WIB). Menit adalah waktu dengar yang terverifikasi pada checkpoint, bukan durasi penuh lagu. Sebagian sesi mungkin tidak tersimpan. Tidak ada estimasi usia, genre, peringkat global, atau persentil penggemar tanpa data yang sah.</p></details>
      {(notice||exportError)&&<div className="wrapped-notice" role="status"><span>{notice||exportError}</span><button aria-label="Tutup informasi berbagi" onClick={()=>{setNotice('');setExportError('');}}>×</button></div>}
    </footer>
  </div>;
}
export function WrappedView() {
  const auth=useAuth();const {personalization}=useMusic();const query=useSearchParams();const router=useRouter();
  // Default to the completed month, with explicit access to current-month preview.
  const previous=query.get('period')!=='current';
  const month=useMemo(()=>wrappedMonth(new Date(),previous),[previous]);
  const data=useMemo(()=>buildWrapped(personalization.state.events,month),[personalization.state.events,month]);
  if(query.get('archive')==='1')return <WrappedArchives key={`${auth.userId}:${query.get("month")}`} render={saved=><WrappedLoaded archived key={saved.month.key} data={saved} name={auth.profile?.name?.trim()||"teman musik"} startStory={false}/>}/>;
  if(!auth.ready||!personalization.ready)return <PageSkeleton fullScreen/>;
  if(personalization.error&&auth.userId)return <div className="wrapped-experience wrapped-empty"><WrappedRibbons/><h1>Wrapped belum bisa dimuat.</h1><p>Sinkronisasi aktivitas belum berhasil. Periksa koneksi dan coba lagi; data yang belum termuat tidak dianggap nol.</p><button className="wrapped-pill" onClick={()=>void personalization.store.load()}>Coba lagi</button><button className="wrapped-text-button" onClick={()=>router.push('/')}>Kembali</button></div>;
  if(!auth.userId)return <div className="wrapped-experience wrapped-empty"><WrappedRibbons/><h1>Cerita musikmu, khusus untukmu.</h1><p>Masuk untuk membuka Wrapped pribadi.</p><button className="wrapped-pill" onClick={()=>auth.openLoginPrompt('Masuk untuk membuka Wrapped kamu.')}>Masuk</button><button onClick={()=>router.push('/')} className="wrapped-text-button">Kembali</button></div>;
  return <WrappedLoaded key={`${auth.userId}:${month.key}`} data={data} name={auth.profile?.name?.trim()||'teman musik'} startStory={query.get('story')==='1'}/>;
}
/** Freeze one bounded snapshot while viewing; no per-second state or reshuffle. */
function WrappedLoaded(props:{data:WrappedData;name:string;startStory:boolean;archived?:boolean}) {
  const [snapshot]=useState(props.data);
  return <WrappedExperience archived={props.archived} data={snapshot} name={props.name} startStory={props.startStory}/>;
}
