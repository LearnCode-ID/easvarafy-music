import type { UserPlaylist } from '../metrolist/types';

export interface PlaylistPosterOptions {
  darkness: number; blur: number; glow: number; accent: string;
  layout: 'grid' | 'stack'; rounded: boolean; tilt: number;
  sticker: '' | 'ON REPEAT' | 'FAVORITES' | 'LATE NIGHT';
  background: 'dark' | 'light' | 'accent';
}
export const DEFAULT_POSTER_OPTIONS: PlaylistPosterOptions = {
  darkness: 28, blur: 0, glow: 35, accent: '#6bbdc5', layout: 'grid', rounded: true,
  tilt: 8, sticker: '', background: 'dark',
};
export const POSTER_WIDTH = 1080;
export const POSTER_HEIGHT = 1440;

function cover(ctx: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, width: number, height: number) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const w = image.naturalWidth * scale, h = image.naturalHeight * scale;
  ctx.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h);
}
function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, max: number) {
  let label = value;
  while (label.length > 1 && ctx.measureText(label).width > max) label = label.slice(0, -1);
  ctx.fillText(label.length < value.length ? label.slice(0, -1) + '…' : label, x, y);
}

/** Preview and PNG share this exact renderer, using only the real playlist data. */
export function drawPlaylistPoster(canvas: HTMLCanvasElement, playlist: UserPlaylist,
  options: PlaylistPosterOptions, images: Map<string, HTMLImageElement>, photo?: HTMLImageElement | null, fontFamily = 'system-ui, sans-serif') {
  canvas.width = POSTER_WIDTH; canvas.height = POSTER_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Perangkat ini belum mendukung gambar poster.');
  const { width: w, height: h } = canvas;
  ctx.fillStyle = options.background === 'light' ? '#e8ecef' : options.background === 'accent' ? options.accent : '#0c171c';
  ctx.fillRect(0, 0, w, h);
  if (photo) {
    ctx.save(); ctx.filter = `blur(${options.blur * 0.5}px)`;
    cover(ctx, photo, -30, -30, w + 60, h + 60); ctx.restore();
  }
  const halo = ctx.createRadialGradient(w * .6, h * .35, 0, w * .5, h * .5, w * .8);
  halo.addColorStop(0, `${options.accent}66`); halo.addColorStop(1, `${options.accent}00`);
  ctx.fillStyle = halo; ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = `rgba(0,0,0,${options.darkness / 100})`; ctx.fillRect(0, 0, w, h);
  const cards = playlist.tracks.slice(0, 4);
  const count = cards.length || 1;
  const single = options.layout === 'stack' || count === 1;
  const cardWidth = single ? 480 : 350;
  const cardHeight = cardWidth + 150;
  const visible = single ? 1 : count;
  for (let index = 0; index < visible; index++) {
    const track = cards[index];
    const x = single ? w / 2 : index % 2 === 0 ? w * .28 : w * .72;
    const y = single ? h * .46 : index < 2 ? h * .29 : h * .66;
    ctx.save(); ctx.translate(x, y);
    ctx.rotate((index % 2 === 0 ? -1 : 1) * options.tilt * Math.PI / 180);
    ctx.shadowColor = options.accent; ctx.shadowBlur = options.glow * 1.2;
    ctx.fillStyle = '#17232b'; ctx.beginPath();
    ctx.roundRect(-cardWidth / 2, -cardHeight / 2, cardWidth, cardHeight, options.rounded ? 25 : 0); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,.4)'; ctx.lineWidth = 2; ctx.stroke();
    const left = -cardWidth / 2 + 18, top = -cardHeight / 2 + 18, art = cardWidth - 36;
    ctx.save(); ctx.beginPath(); ctx.roundRect(left, top, art, art, options.rounded ? 14 : 0); ctx.clip();
    const image = images.get(track?.thumbnail || playlist.coverUrl || '');
    if (image) cover(ctx, image, left, top, art, art);
    else {
      ctx.fillStyle = options.accent; ctx.fillRect(left, top, art, art);
      ctx.fillStyle = '#102029'; ctx.font = '700 90px ' + fontFamily;
      ctx.textAlign = 'center'; ctx.fillText((track?.title || playlist.name).slice(0, 1).toUpperCase(), 0, top + art * .6);
    }
    ctx.restore();
    ctx.textAlign = 'left'; ctx.fillStyle = '#ffffff'; ctx.font = '700 24px ' + fontFamily;
    text(ctx, track?.title || playlist.name, left + 2, top + art + 39, art - 4);
    ctx.fillStyle = '#c3cbd0'; ctx.font = '400 18px ' + fontFamily;
    text(ctx, track?.artist || 'Playlist Easvarafy', left + 2, top + art + 65, art - 4);
    ctx.fillStyle = '#52616a'; ctx.fillRect(left + 2, top + art + 87, art - 4, 3);
    ctx.fillStyle = options.accent; ctx.fillRect(left + 2, top + art + 87, art * .35, 3);
    ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center'; ctx.font = '600 23px ' + fontFamily;
    ctx.fillText('‹‹     ▷     ››', 0, top + art + 122);
    if (options.glow > 0) {
      ctx.strokeStyle = `rgba(255,255,255,${options.glow / 100})`; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cardWidth / 2 - 24, -cardHeight / 2 - 20); ctx.lineTo(cardWidth / 2 - 24, -cardHeight / 2 + 32);
      ctx.moveTo(cardWidth / 2 - 50, -cardHeight / 2 + 6); ctx.lineTo(cardWidth / 2 + 2, -cardHeight / 2 + 6); ctx.stroke();
    }
    ctx.restore();
  }
  const fg = options.background === 'light' && !photo && options.darkness < 40 ? '#15242e' : '#ffffff';
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.font = '700 38px ' + fontFamily;
  text(ctx, playlist.name, w / 2, h - 128, w - 100);
  ctx.globalAlpha = .7; ctx.font = '500 22px ' + fontFamily; ctx.fillText('Easvarafy · Playlist', w / 2, h - 86); ctx.globalAlpha = 1;
  if (options.sticker) {
    ctx.save(); ctx.translate(w / 2, 82); ctx.rotate(-.06); ctx.fillStyle = options.accent;
    ctx.beginPath(); ctx.roundRect(-145, -32, 290, 60, 15); ctx.fill();
    ctx.fillStyle = '#102029'; ctx.font = '800 24px ' + fontFamily; ctx.fillText(options.sticker, 0, 7); ctx.restore();
  }
}
