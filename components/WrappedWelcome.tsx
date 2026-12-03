'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { Sparkles, ArrowDown } from '@/components/icons';
import { useAuth } from './auth/AuthProvider';
import { useMusic } from './MusicProvider';
import { PlaylistActionDialog } from './PlaylistActionDialog';
import { shouldWelcome, welcomeKey, wrappedMonth } from '@/lib/wrapped/model';
import { ArtworkImage } from './ArtworkImage';

export function WrappedRibbons() { return <div className="wrapped-ribbons" aria-hidden="true"><i /><i /><i /></div>; }
export function WrappedEntry() {
  return <Link href="/wrapped" className="wrapped-entry"><Sparkles /><span><strong>Wrapped bulananmu</strong><small>Lagu, artis, dan cerita yang jadi milikmu.</small></span><ArrowDown /></Link>;
}
export function WrappedIntro({ artwork, month, onStart, onClose, first = false }: { artwork?: string; month: string; first?: boolean; onStart: () => void; onClose: () => void }) {
  const [preview, setPreview] = useState(0);
  const cards = [
    ['Artis Teratasmu', 'Siapa saja suara yang paling menemanimu?'],
    ['Lagu Teratasmu', 'Mana yang jadi nomor satumu?'],
    ['Karakter Musikmu', 'Temukan pola di balik putaranmu.'],
    ['Dan banyak lagi…', 'Sebulan musik. Satu cerita milikmu.'],
  ];
  return <div className="wrapped-intro">
    <WrappedRibbons />
    <p className="wrapped-eyebrow">EASVARAFY · {month}</p>
    <h1>Sambut Wrapped<br />{first ? "pertamamu." : "bulananmu."}</h1>
    <div className="wrapped-preview" key={preview}>
      <div className={`wrapped-preview-art wrapped-preview-art-${preview}`}>
        {artwork && preview < 2 ? <ArtworkImage src={artwork} alt="Sampul lagu dari aktivitasmu" className="w-full h-full object-cover" /> : <Sparkles size={80} />}
      </div>
      {artwork&&preview<2&&<small className="wrapped-preview-caption">Sampul dari lagu yang kamu dengar</small>}
      <h2>{cards[preview][0]}</h2><p>{cards[preview][1]}</p>
    </div>
    <div className="wrapped-preview-dots" role="group" aria-label="Pratinjau Wrapped">{cards.map((card,i)=><button type="button" key={card[0]} aria-label={card[0]} aria-pressed={preview===i} onClick={()=>setPreview(i)} />)}</div>
    <button type="button" className="wrapped-pill" onClick={onStart}>Lihat ceritamu <ArrowDown size={18} /></button>
    <button type="button" className="wrapped-text-button" onClick={onClose}>Tutup</button>
  </div>;
}
/** A foreground-only, once-per-account/month invitation on the first visit in
 * days 1–7. Dismissal is local to this device, never claimed as cloud state. */
export function WrappedWelcome() {
  const auth = useAuth(); const pathname = usePathname(); const router = useRouter();
  const { personalization, isNowPlayingOpen, detailTarget } = useMusic();
  const [invitation, setInvitation] = useState<{ owner: string; month: string; first: boolean } | null>(null);
  useEffect(() => {
    if (!auth.ready || !auth.userId || pathname !== '/' || isNowPlayingOpen || detailTarget || !personalization.ready) return;
    const owner = auth.userId;
    const check = () => {
      if (document.hidden) return;
      try {
        if (shouldWelcome(owner, localStorage.getItem(welcomeKey(owner)))) {
          localStorage.setItem(welcomeKey(owner),'seen');
          setInvitation({ owner, month: wrappedMonth(new Date(),true).label, first: localStorage.getItem(`easvarafy:wrapped:introduced:${owner}`)!=='yes' });
        }
      } catch { /* Unavailable storage: do not repeatedly interrupt the user. */ }
    };
    const timer = setTimeout(check, 1400);
    document.addEventListener('visibilitychange',check);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange',check); };
  }, [auth.ready,auth.userId,pathname,isNowPlayingOpen,detailTarget,personalization.ready]);
  const dismiss = () => {
    if (auth.userId) { try { localStorage.setItem(welcomeKey(auth.userId),'seen');localStorage.setItem(`easvarafy:wrapped:introduced:${auth.userId}`,'yes'); } catch { /* device only */ } }
    setInvitation(null);
  };
  if (!invitation || invitation.owner!==auth.userId || pathname!=='/' || isNowPlayingOpen || detailTarget) return null;
  return <PlaylistActionDialog title="Wrapped bulananmu" closeLabel="Tutup sambutan Wrapped" appearance="poster-editor" onClose={dismiss}>
    <WrappedIntro first={invitation.first} month={invitation.month} artwork={personalization.state.events.find(e=>e.kind==='listen')?.track.thumbnail} onClose={dismiss} onStart={()=>{dismiss();router.push('/wrapped?story=1');}} />
  </PlaylistActionDialog>;
}
