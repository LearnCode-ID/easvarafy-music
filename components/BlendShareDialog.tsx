'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, Download, Share2, Instagram, Music2, MessageCircle } from '@/components/icons';
import { PlaylistActionDialog } from './PlaylistActionDialog';
import { BlendCover } from './BlendCover';
import { useAuth } from './auth/AuthProvider';
import { fetchBlend, blendInviteUrl, type BlendPlaylist } from '@/lib/social/blendClient';
import { createBlendCoverFile, whatsappBlendUrl } from '@/lib/social/blendShare';

/** Open only after the create RPC has confirmed persistence. No auto-share on mount. */
export function BlendShareDialog({ blendId, onClose }: { blendId: string; onClose: () => void }) {
  const { userId } = useAuth();
  const router = useRouter();
  const [blend, setBlend] = useState<BlendPlaylist | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [retry, setRetry] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    let active = true;
    void fetchBlend(blendId).then(result => { if (active) { setBlend(result.blend); setError(''); } }).catch(() => {
      if (active) setError('Undangan sudah tersimpan, tetapi tautannya belum dapat dimuat. Coba lagi tanpa membuat undangan baru.');
    });
    return () => { active = false; };
  }, [blendId, userId, retry]);
  const eligible = blend?.creator_id === userId && blend?.status === 'pending' && Date.parse(blend.invite_expires_at) > now;
  const url = eligible && blend ? blendInviteUrl(blend) : '';
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setNotice('Tautan Blend disalin. Tempelkan ke chat atau pesan pribadi temanmu.'); }
    catch { setNotice('Tidak dapat menyalin otomatis. Pilih dan salin tautan di atas.'); }
  };
  const share = async (target: string) => {
    if (!url || sharing) return;
    if (!navigator.share) { await copy(); return; }
    setSharing(true);
    setNotice(target === 'lainnya' ? 'Pilih aplikasi tujuan pada menu berbagi perangkat.' : `Pilih ${target} jika tersedia pada menu berbagi perangkat. Jika tautan tidak ikut terkirim, salin tautannya secara terpisah.`);
    try {
      let files: File[] | undefined;
      try {
        const file = createBlendCoverFile();
        if (navigator.canShare?.({ files: [file] })) files = [file];
      } catch { /* URL sharing still works when canvas/file share is unsupported. */ }
      await navigator.share({ title: 'Blend bersama di Easvarafy', text: url, url, ...(files ? { files } : {}) });
      // Resolving the share sheet is not confirmation that the recipient received it.
    } catch (cause) {
      if ((cause as Error).name === 'AbortError') setNotice('Berbagi dibatalkan. Undangan tetap tersimpan.');
      else setNotice('Menu berbagi belum dapat dibuka. Gunakan Salin tautan atau unduh cover.');
    } finally { setSharing(false); }
  };
  const download = () => {
    try {
      const objectUrl = URL.createObjectURL(createBlendCoverFile());
      const anchor = document.createElement('a'); anchor.href = objectUrl; anchor.download = 'easvarafy-blend.png'; anchor.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 30000);
      setNotice('Cover disiapkan untuk diunduh. Bagikan bersama tautan undangan.');
    } catch { setNotice('Cover belum dapat diunduh di perangkat ini. Tautan tetap dapat dibagikan.'); }
  };
  return <PlaylistActionDialog title="Bagikan tautan Blend" closeLabel="Tutup bagikan Blend" onClose={onClose}>
    <div className="blend-share-preview"><BlendCover /><p className="text-sm font-semibold mt-4">Bagikan tautan Blend ini kepada teman Anda</p><p className="text-xs opacity-65 mt-1">Undangan pribadi untuk satu teman. Jangan unggah tautan ke publik jika tidak ingin orang lain bergabung.</p></div>
    {error && <div role="alert" className="text-sm space-y-2"><p>{error}</p><button className="profile-button" onClick={() => setRetry(value => value + 1)}>Coba lagi</button></div>}
    {!blend && !error && <div className="skeleton-block rounded-xl h-12" role="status" aria-label="Memuat tautan undangan" />}
    {blend && !eligible && <p role="status" className="text-sm">Undangan tidak lagi dapat dibagikan: sudah diterima, berakhir, kedaluwarsa, atau bukan milik akun ini.</p>}
    {url && <>
      <input aria-label="Tautan undangan Blend" readOnly value={url} onFocus={event => event.target.select()} className="profile-input !mt-0 w-full text-xs" />
      <div className="blend-share-options">
        <a href={whatsappBlendUrl(url)} target="_blank" rel="noopener noreferrer" className="blend-share-option"><MessageCircle /><span>WhatsApp</span></a>
        <button disabled={sharing} onClick={() => void share('Instagram')} className="blend-share-option"><Instagram /><span>Instagram</span></button>
        <button disabled={sharing} onClick={() => void share('TikTok')} className="blend-share-option"><Music2 /><span>TikTok</span></button>
        <button disabled={sharing} onClick={() => void share('lainnya')} className="blend-share-option"><Share2 /><span>Lainnya</span></button>
        <button onClick={() => void copy()} className="blend-share-option"><Copy /><span>Salin tautan</span></button>
        <button onClick={download} className="blend-share-option"><Download /><span>Unduh cover</span></button>
      </div>
      <p className="text-xs opacity-60">Instagram/TikTok menggunakan menu berbagi perangkat, bukan unggahan otomatis. Ketersediaan aplikasi dan dukungan cover/tautan bergantung pada perangkat.</p>
    </>}
    {notice && <p role="status" className="text-sm text-[var(--m3-primary)]">{notice}</p>}
    <button className="profile-button w-full justify-center" onClick={() => { onClose(); router.push(`/blend?id=${blendId}`); }}>Lihat Blend</button>
  </PlaylistActionDialog>;
}
