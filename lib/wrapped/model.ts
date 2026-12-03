import type { Track } from '../metrolist/types';
import type { TasteSignal } from '../recommendation/engine';

export interface WrappedMonth { key: string; label: string; start: number; end: number }
/** Same calendar as existing monthly listening: Asia/Jakarta, not a rolling 30 days. */
export function wrappedMonth(now = new Date(), previous = false): WrappedMonth {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit' }).formatToParts(now);
  const year = Number(parts.find(p => p.type === 'year')!.value);
  const month = Number(parts.find(p => p.type === 'month')!.value) - 1 - Number(previous);
  const date = new Date(Date.UTC(year, month, 1));
  return { key: date.toISOString().slice(0, 7), label: new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date),
    start: Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) - 7 * 3600000,
    end: Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1) - 7 * 3600000 };
}
export function welcomeKey(owner: string, now = new Date()) { return `easvarafy:wrapped:welcome:v1:${owner}:${wrappedMonth(now).key}`; }
export function shouldWelcome(owner: string | null, seen: string | null, now = new Date()) {
  const day = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', day: 'numeric' }).format(now));
  return Boolean(owner && day <= 7 && seen !== 'seen');
}
export interface WrappedSong { track: Track; plays: number; seconds: number }
export interface WrappedArtist { name: string; plays: number; seconds: number; track: Track }
export interface WrappedData {
  month: WrappedMonth; plays: number; seconds: number; minutes: number; uniqueTracks: number;
  songs: WrappedSong[]; artists: WrappedArtist[]; peakHour: number; activeDays: number;
  persona: string; personaBody: string;
}
/** Only genuine playback signals; history's lifetime playCount must NEVER be
 * attributed to the month of lastPlayedAt. Signals are bounded/optional, so
 * these are explicitly recorded highlights, not a complete listening audit. */
export function buildWrapped(events: readonly TasteSignal[], month: WrappedMonth): WrappedData {
  const sessions = new Map<string, { track: Track; at: number; base: number; long: number; complete: number; beforeBase: number; beforeLong: number; beforeComplete: number }>();
  for (const event of events) {
    if (!event || !['listen', 'complete'].includes(event.kind) || event.at >= month.end || !Number.isFinite(event.at) || !event.track?.videoId || !Number.isFinite(event.seconds) || event.seconds <= 0) continue;
    const key = `${event.track.provider || 'youtube'}:${event.track.videoId}:${event.id.replace(/:(listen|long|complete)$/, '')}`;
    const entry = sessions.get(key) || { track: event.track, at: event.at, base: 0, long: 0, complete: 0, beforeBase: 0, beforeLong: 0, beforeComplete: 0 };
    const seconds = Math.min(86400, event.seconds);
    if (event.kind === 'complete') entry.complete = Math.max(entry.complete, seconds);
    else if (event.id.endsWith(':long')) entry.long = Math.max(entry.long, seconds);
    else entry.base = Math.max(entry.base, seconds);
    if(event.at < month.start) {
      if(event.kind==='complete') entry.beforeComplete=Math.max(entry.beforeComplete,seconds);
      else if(event.id.endsWith(':long')) entry.beforeLong=Math.max(entry.beforeLong,seconds);
      else entry.beforeBase=Math.max(entry.beforeBase,seconds);
    }
    entry.at=Math.max(entry.at,event.at);
    sessions.set(key, entry);
  }
  const songs = new Map<string, WrappedSong>();
  const artists = new Map<string, WrappedArtist>();
  const hours = Array.from({ length: 24 }, () => 0);
  const days = new Set<string>();
  let seconds = 0; let plays = 0;
  for (const entry of sessions.values()) {
    const duration = Math.max(entry.base + entry.long, entry.complete) - Math.max(entry.beforeBase + entry.beforeLong,entry.beforeComplete);
    if(duration<=0 || entry.at<month.start)continue;
    plays++;
    seconds += duration;
    const key = `${entry.track.provider || 'youtube'}:${entry.track.videoId}`;
    const song = songs.get(key) || { track: entry.track, plays: 0, seconds: 0 };
    song.plays++; song.seconds += duration; songs.set(key, song);
    const name = entry.track.artist.trim() || 'Artis tidak dikenal';
    const artist = artists.get(name.toLocaleLowerCase('id')) || { name, track: entry.track, plays: 0, seconds: 0 };
    artist.plays++; artist.seconds += duration; artists.set(name.toLocaleLowerCase('id'), artist);
    const local = new Date(entry.at + 7 * 3600000);
    hours[local.getUTCHours()]++;
    days.add(local.toISOString().slice(0, 10));
  }
  const peakHour = hours.indexOf(Math.max(...hours));
  const repeat = plays > 0 && plays / songs.size >= 3;
  const night = peakHour >= 21 || peakHour < 5;
  return { month, seconds, minutes: Math.floor(seconds / 60), plays, uniqueTracks: songs.size, activeDays: days.size, peakHour,
    songs: [...songs.values()].sort((a,b) => b.plays - a.plays || b.seconds - a.seconds || a.track.title.localeCompare(b.track.title)).slice(0,5),
    artists: [...artists.values()].sort((a,b) => b.plays - a.plays || b.seconds - a.seconds || a.name.localeCompare(b.name)).slice(0,5),
    persona: repeat ? 'Si Paling Repeat' : night ? 'Penikmat Malam' : artists.size >= 5 ? 'Penjelajah Nada' : 'Teman Setia Musik',
    personaBody: repeat ? 'Kalau sudah cocok, satu kali tak pernah cukup. Lagu favoritmu selalu punya jalan pulang.' : night ? 'Saat dunia mulai sunyi, musikmu justru bercerita. Aktivitas tercatatmu paling ramai di malam hari.' : artists.size >= 5 ? 'Dari satu suara ke suara lain. Kamu selalu punya ruang untuk menemukan sesuatu yang baru.' : 'Hari-harimu punya teman berbentuk lagu. Sedikit demi sedikit, ceritamu terus terbentuk.' };
}
export type StoryKind = 'greeting' | 'intro' | 'minutes' | 'count' | 'song' | 'songs' | 'artistIntro' | 'artist' | 'artists' | 'persona' | 'summary';
export interface WrappedStory { id: StoryKind; title: string; body: string; accent: string }
export function wrappedStories(data: WrappedData, name: string): WrappedStory[] {
  return [
    { id: 'greeting', title: `Siap-siap, ${name}`, body: `Ini cerita musikmu di ${data.month.label}.`, accent: '#b5a0ff' },
    { id: 'intro', title: 'Musik mengisi banyak waktumu bulan ini', body: 'Setiap putaran punya cerita. Ini yang tercatat.', accent: '#d5f77c' },
    { id: 'minutes', title: String(data.minutes), body: 'menit mendengarkan tercatat', accent: '#a8f5ef' },
    { id: 'count', title: `${data.uniqueTracks} lagu telah menemanimu`, body: 'Tapi, ada satu lagu yang jadi juaranya.', accent: '#ffaaa0' },
    { id: 'song', title: data.songs[0]?.track.title || '', body: data.songs[0]?.track.artist || '', accent: '#ffaaa0' },
    { id: 'songs', title: 'Lagu Teratasmu', body: 'Lima tempat. Satu soundtrack milikmu.', accent: '#ffaaa0' },
    { id: 'artistIntro', title: 'Di balik lagu favoritmu, ada suara yang selalu kamu cari.', body: 'Kenalan lagi dengan artis teratasmu.', accent: '#b5a0ff' },
    { id: 'artist', title: data.artists[0]?.name || '', body: 'Artis teratasmu bulan ini', accent: '#b5a0ff' },
    { id: 'artists', title: 'Artis Teratas Saya', body: 'Suara-suara yang paling sering kembali.', accent: '#b5a0ff' },
    { id: 'persona', title: data.persona, body: data.personaBody, accent: '#d5f77c' },
    { id: 'summary', title: 'Sebulan. Banyak cerita.', body: 'Ini Wrapped kamu.', accent: '#b5a0ff' },
  ];
}
