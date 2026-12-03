/** Accept a raw invitation code or a canonical app URL, never another site's URL. */
export function parseBlendInviteInput(input: string, origin: string): string | null {
  const value = input.trim();
  if (/^[a-f0-9]{32}$/i.test(value)) return value.toLowerCase();
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.origin !== new URL(origin).origin || url.username || url.password || !/^\/blend\/?$/.test(url.pathname)) return null;
    const code = url.searchParams.get('code') ?? '';
    return /^[a-f0-9]{32}$/i.test(code) ? code.toLowerCase() : null;
  } catch { return null; }
}

export function whatsappBlendUrl(inviteUrl: string): string {
  return `https://wa.me/?text=${encodeURIComponent(inviteUrl)}`;
}

/** No music/profile data or invitation code is embedded in this artwork. */
export function createBlendCoverFile(): File {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1080;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Cover belum dapat dibuat di perangkat ini.');
  const gradient = ctx.createLinearGradient(0, 0, 1080, 1080);
  gradient.addColorStop(0, '#38226a'); gradient.addColorStop(0.5, '#275a68'); gradient.addColorStop(1, '#93e3bc');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 1080, 1080);
  ctx.strokeStyle = '#ffffff70'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.arc(425, 435, 225, 0, Math.PI*2); ctx.stroke();
  ctx.beginPath(); ctx.arc(655, 435, 225, 0, Math.PI*2); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 130px sans-serif'; ctx.fillText('Blend', 95, 800);
  ctx.font = '38px sans-serif'; ctx.fillText('Dua selera. Satu playlist.', 100, 870);
  ctx.font = 'bold 30px sans-serif'; ctx.fillText('EASVARAFY', 100, 110);
  const bytes = Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), char => char.charCodeAt(0));
  return new File([bytes], 'easvarafy-blend.png', { type: 'image/png' });
}
