import { Shuffle } from '@/components/icons';

export function BlendCover({ compact = false }: { compact?: boolean }) {
  return <div aria-label="Cover Blend Easvarafy — dua selera, satu playlist" role="img" className={`blend-cover ${compact ? 'blend-cover-compact' : ''}`}>
    <span className="blend-cover-brand">EASVARAFY</span>
    <div aria-hidden="true" className="blend-cover-orbits"><span /><span /><Shuffle /></div>
    <div><strong>Blend</strong>{!compact && <p>Dua selera. Satu playlist.</p>}</div>
  </div>;
}
