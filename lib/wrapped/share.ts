import type { WrappedData, WrappedStory } from './model';

function wrap(ctx: CanvasRenderingContext2D, value: string, y: number, size: number, max = 5) {
  ctx.font = `800 ${size}px system-ui, sans-serif`;
  const words = value.split(/\s+/); let line = ''; const lines: string[] = [];
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > 880 && line) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  lines.slice(0,max).forEach((text, i) => ctx.fillText(text.length > 45 ? text.slice(0,42) + '…' : text, 540, y + i * size * 1.15, 880));
  return y + Math.min(lines.length,max) * size * 1.15;
}
export function drawWrappedStory(canvas: HTMLCanvasElement, data: WrappedData, story: WrappedStory, name: string, image?: HTMLImageElement | null, artwork: Map<string, HTMLImageElement> = new Map()) {
  canvas.width = 1080; canvas.height = 1920;
  const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('Gambar belum dapat dibuat.');
  ctx.fillStyle = '#121315'; ctx.fillRect(0,0,1080,1920);
  const ring = (x: number, y: number, rotation: number) => {
    ctx.save(); ctx.translate(x,y); ctx.rotate(rotation); ctx.scale(1,.32);
    const colors = ['#dbf583', '#8ee4ed', '#a092f7', '#ff7668', '#7daa39'];
    for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.ellipse(0,0,600+i*28,600+i*28,0,0,Math.PI*2); ctx.strokeStyle=colors[i]; ctx.lineWidth=34; ctx.shadowColor=colors[i]; ctx.shadowBlur=32; ctx.stroke(); }
    ctx.restore();
  };
  ring(420,-70,-.3); ring(780,1880,-.4);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font='700 28px system-ui, sans-serif';
  ctx.fillText('EASVARAFY  /  WRAPPED',540,120);
  ctx.fillStyle = story.accent; ctx.font='500 32px system-ui, sans-serif'; ctx.fillText(data.month.label.toUpperCase(),540,185);
  const cover = (art: HTMLImageElement, x:number, y:number, size:number, radius=12) => {
    ctx.save();ctx.beginPath();ctx.roundRect(x,y,size,size,radius);ctx.clip();
    const scale=Math.max(size/art.naturalWidth,size/art.naturalHeight);
    ctx.drawImage(art,x+size/2-art.naturalWidth*scale/2,y+size/2-art.naturalHeight*scale/2,art.naturalWidth*scale,art.naturalHeight*scale);ctx.restore();
  };
  let y=650;
  if(story.id==='artist') {
    ctx.save();ctx.translate(540,950);ctx.rotate(.04);ctx.translate(-540,-950);
    ctx.fillStyle='#09090d';ctx.beginPath();ctx.roundRect(115,370,850,1050,[100,25,50,45]);ctx.fill();
    const gradient=ctx.createLinearGradient(0,370,0,1420);gradient.addColorStop(0,'#a98bff');gradient.addColorStop(.5,'#b9e8ed');gradient.addColorStop(1,'#f6cf77');
    ctx.fillStyle=gradient;ctx.beginPath();ctx.roundRect(865,370,100,1050,[0,25,50,0]);ctx.fill();
    if(image)cover(image,245,450,500,250);
    ctx.fillStyle=story.accent;ctx.textAlign='left';ctx.font='900 80px system-ui, sans-serif';ctx.fillText(story.title,170,1070,640);
    ctx.strokeStyle='#f5efff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(170,1140);ctx.lineTo(805,1140);ctx.stroke();
    ctx.fillStyle='#fff';ctx.font='900 70px system-ui, sans-serif';ctx.fillText(String(data.artists[0]?.plays||0),170,1250);ctx.fillText(String(Math.floor((data.artists[0]?.seconds||0)/60)),540,1250);
    ctx.font='400 20px system-ui, sans-serif';ctx.fillText('pemutaran tercatat',170,1290);ctx.fillText('menit tercatat',540,1290);ctx.fillStyle='#a8a2b5';ctx.font='400 18px system-ui, sans-serif';ctx.fillText('Sampul lagu teratas artis',170,1370);
    ctx.save();ctx.translate(900,440);ctx.rotate(Math.PI/2);ctx.fillStyle='#111';ctx.font='800 32px system-ui, sans-serif';ctx.fillText('EASVARAFY / WRAPPED     ARTIS TERATAS KE–1',0,0,900);ctx.restore();
    ctx.restore();ctx.textAlign='center';
  } else if (['songs','artists'].includes(story.id)) {
    ctx.fillStyle=story.accent;wrap(ctx,story.title,380,68,2);
    const rows=story.id==='songs'?data.songs.map(s=>({name:s.track.title,detail:s.track.artist,track:s.track})):data.artists.map(a=>({name:a.name,detail:`${a.plays} putaran tercatat`,track:a.track}));
    rows.forEach((row,i)=>{
      const y=550+i*195;const art=artwork.get(row.track.thumbnail);
      if(art)cover(art,155,y,130,story.id==='artists'?65:10);
      ctx.fillStyle=story.accent;ctx.textAlign='left';ctx.font='700 35px system-ui, sans-serif';ctx.fillText(String(i+1),90,y+65);
      ctx.font='800 42px system-ui, sans-serif';ctx.fillText(row.name,art?320:155,y+50,art?650:800);
      ctx.fillStyle='#d7d0e4';ctx.font='400 27px system-ui, sans-serif';ctx.fillText(row.detail,art?320:155,y+100,art?650:800);
    });ctx.textAlign='center';
  } else if(story.id==='summary') {
    data.songs.slice(0,3).forEach((song,i)=>{const art=artwork.get(song.track.thumbnail);if(art)cover(art,[80,655,365][i],[330,310,510][i],340);});
    ctx.fillStyle=story.accent;wrap(ctx,story.title,1000,70,2);
    ctx.textAlign='left';
    const items=[['Artis teratas',data.artists[0]?.name||''],['Lagu teratas',data.songs[0]?.track.title||''],['Menit tercatat',String(data.minutes)],['Lagu berbeda',String(data.uniqueTracks)]];
    items.forEach(([label,value],i)=>{const x=i%2?570:90;const y=1200+Math.floor(i/2)*200;ctx.fillStyle='#cbc0e5';ctx.font='400 26px system-ui, sans-serif';ctx.fillText(label,x,y);ctx.fillStyle=story.accent;ctx.font='800 44px system-ui, sans-serif';ctx.fillText(value,x,y+65,420);});ctx.textAlign='center';
  } else {
    if(image){cover(image,270,325,540,24);y=995;}
    ctx.fillStyle=story.accent;
    if(story.id==='minutes'){ctx.font='900 290px system-ui, sans-serif';ctx.fillText(story.title,540,920,900);y=1000;}
    else y=wrap(ctx,story.title,y,84);
    ctx.fillStyle='#f2f0ff';y=wrap(ctx,story.body,y+45,38,4);
    if(story.id==='song'){ctx.font='600 36px system-ui, sans-serif';ctx.fillText(`${data.songs[0]?.plays||0} pemutaran tercatat`,540,y+80);}
  }
  ctx.fillStyle=story.accent;ctx.font='700 34px system-ui, sans-serif';ctx.fillText(name.slice(0,45),540,1710,900);
  ctx.fillStyle='#c7c2d9';ctx.font='400 23px system-ui, sans-serif';ctx.fillText('Sorotan aktivitas tercatat • Bukan statistik seluruh riwayat',540,1760,940);
}
export async function loadWrappedArtwork(source?: string): Promise<HTMLImageElement | null> {
  if (!source || !/^https?:/.test(source)) return null;
  return new Promise(resolve => {
    const image = new Image(); image.crossOrigin='anonymous'; image.referrerPolicy='no-referrer';
    const finish=(value: HTMLImageElement|null)=>{clearTimeout(timer);image.onload=null;image.onerror=null;resolve(value);};
    const timer=setTimeout(()=>finish(null),5000);
    image.onload=()=>finish(image.naturalWidth?image:null);image.onerror=()=>finish(null);image.src=source;
  });
}
export function canvasPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('Gambar belum dapat disiapkan.')),'image/png'));
}
