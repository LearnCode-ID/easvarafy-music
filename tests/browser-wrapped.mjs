import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
const base=process.env.UI_TEST_BASE_URL||'http://localhost:3000';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
const owner='11111111-1111-4111-8111-111111111111';
const songs=Array.from({length:5},(_,i)=>({provider:'youtube',videoId:`wrapped-${i}`,title:['Cincin','Satu cerita','Kita di sini','Esok hari','Pulang'][i],artist:['Hindia','Sal Priadi','Raim Laode','Kahitna','Mahalini'][i],artists:[],duration:200,thumbnail:`https://wrapped-art.test/${i}.svg`,type:'SONG'}));
const events=songs.flatMap((track,i)=>Array.from({length:6-i},(_,j)=>['listen','long','complete'].map((kind,k)=>({id:`session-${i}-${j}:${kind}`,track,kind:kind==='complete'?'complete':'listen',seconds:[30,90,180][k],at:Date.parse('2026-11-15T14:00:00Z')+i*86400000+j*300000+k*100000,origin:'explicit'})))).flat();
const errors=[];await mkdir('.cache',{recursive:true});
try{
for(const [width,height,theme] of [[390,860,'dark'],[320,640,'light'],[1280,900,'light']]){
 const context=await browser.newContext({viewport:{width,height},colorScheme:theme,reducedMotion:width===320?'reduce':'no-preference'});
 const user={id:owner,email:'wrapped@example.invalid',role:'authenticated',aud:'authenticated',app_metadata:{},user_metadata:{},created_at:'2026-11-01T00:00:00Z'};
 const exp=Math.floor(Date.parse('2027-01-01T00:00:00Z')/1000);
 const token=`${Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url')}.${Buffer.from(JSON.stringify({sub:owner,aud:'authenticated',role:'authenticated',exp})).toString('base64url')}.fixture`;
 await context.addInitScript(({user,token,exp,theme})=>{
  if(!sessionStorage.getItem('wrapped-guest'))localStorage.setItem('sb-fixture-auth-token',JSON.stringify({access_token:token,refresh_token:'fixture',expires_at:exp,expires_in:3600,token_type:'bearer',user}));
  localStorage.setItem('sonora_settings_v1',JSON.stringify({theme,dynamicColor:false}));
  window.androidBridge={postMessage(){}};
  window.Capacitor={PluginHeaders:[{name:'App',methods:[{name:'addListener',rtype:'callback'},{name:'removeListener',rtype:'promise'},{name:'getLaunchUrl',rtype:'promise'},{name:'getInfo',rtype:'promise'}]}],nativeCallback:()=> 'fixture-listener',nativePromise:async(_p,m)=>m==='getInfo'?{version:'1.1.0',build:'34'}:{}};
  Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});
  Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{if(window.__abortShare)throw new DOMException('Cancelled','AbortError');window.__shared={name:data.files[0].name,type:data.files[0].type,size:data.files[0].size};}});
  class Player{constructor(el,options){this.options=options;this.state=2;this.position=0;window.__fixturePlayer=this;window.__players=(window.__players||0)+1;queueMicrotask(()=>options.events.onReady({target:this}));}loadVideoById(id){this.id=id;}playVideo(){this.state=1;this.options.events.onStateChange({data:1,target:this});}pauseVideo(){this.state=2;this.options.events.onStateChange({data:2,target:this});}getCurrentTime(){return this.position;}getDuration(){return 200;}getPlayerState(){return this.state;}seekTo(t){this.position=t;}setVolume(){}setPlaybackRate(){}unMute(){}mute(){}destroy(){window.__destroyed=(window.__destroyed||0)+1;}}
  window.YT={Player};
 },{user,token,exp,theme});
 const page=await context.newPage();
 if(width===320){const cdp=await context.newCDPSession(page);await cdp.send('Emulation.setCPUThrottlingRate',{rate:6});}
 await page.clock.setFixedTime(new Date('2026-12-02T02:00:00Z'));
 page.on('pageerror',error=>errors.push(error.message));
 let empty=false;
 await page.route('**/fixture.supabase.co/**',async route=>{
  const url=new URL(route.request().url());const path=url.pathname;
  if(path.includes('/auth/v1/user'))return route.fulfill({json:user});
  if(path.includes('get_recommendation_taste'))return route.fulfill({json:{enabled:true,epoch:0,events:empty?[]:events}});
  if(path.includes('profiles'))return route.fulfill({json:[{id:owner,email:user.email,name:'Bani Saffi',role:'user',is_banned:false,created_at:user.created_at}]});
  return route.fulfill({json:[]});
 });
 await page.route('**/wrapped-art.test/**',route=>route.fulfill({contentType:'image/svg+xml',headers:{'access-control-allow-origin':'*'},body:`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400"><rect width="400" height="400" fill="${['#ac6a52','#5b587d','#668a79','#af9a63','#657b9b'][Number(new URL(route.request().url()).pathname[1])]||'#777'}"/><circle cx="200" cy="170" r="90" fill="#23232d"/><path d="M60 400a140 140 0 0 1 280 0" fill="#23232d"/></svg>`}));
 await page.route('**/api/music/**',route=>route.fulfill({json:{shelves:[],tracks:songs,results:songs,candidates:[],lines:[]}}));
 await page.goto(base+'/',{waitUntil:'domcontentloaded'});
 const welcome=page.getByRole('dialog',{name:'Wrapped bulananmu',exact:true});await welcome.waitFor();
 await page.screenshot({path:`.cache/wrapped-welcome-${width}.png`});
 await welcome.getByRole('button',{name:'Tutup',exact:true}).click();
 assert.equal(await page.evaluate(owner=>localStorage.getItem(`easvarafy:wrapped:welcome:v1:${owner}:2026-12`),owner),'seen');
 await page.reload();await page.getByRole('link',{name:/Wrapped bulananmu/}).waitFor();
 assert.equal(await welcome.count(),0,'monthly invitation does not repeat');
 await page.getByRole('link',{name:/Wrapped bulananmu/}).click();
 await page.getByRole('button',{name:'Lihat ceritamu'}).click();
 const experience=page.getByTestId('wrapped-experience');await experience.waitFor();
 await page.getByRole('heading',{name:'Siap-siap, Bani Saffi',exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>getComputedStyle(document.querySelector('.wrapped-scroll')).scrollSnapType),'y mandatory');
 await page.screenshot({path:`.cache/wrapped-greeting-${width}.png`});
 const next=page.getByRole('button',{name:'Story berikutnya',exact:true});await next.click();
 await page.waitForFunction(()=>document.querySelector('.wrapped-progress').getAttribute('aria-label')==='Story 2 dari 11');
 await next.click();await page.waitForFunction(()=>document.querySelector('.wrapped-progress').getAttribute('aria-label')==='Story 3 dari 11');
 assert.equal(await page.locator('.wrapped-huge-number').innerText(),'60');
 await page.getByRole('button',{name:'Bagikan story ini',exact:true}).waitFor();
 await page.getByRole('button',{name:'Bagikan story ini',exact:true}).click();
 assert.equal((await page.evaluate(()=>window.__shared)).type,'image/png');
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Simpan story PNG'}).click();
 const file=await download;const bytes=await readFile(await file.path());assert.equal(bytes.readUInt32BE(16),1080);assert.equal(bytes.readUInt32BE(20),1920);
 await page.getByRole('button',{name:'Tutup informasi berbagi'}).click();
 await page.evaluate(()=>{window.__abortShare=true;});await page.getByRole('button',{name:'Bagikan story ini'}).click();assert.equal(await page.getByRole('status').filter({hasText:'belum dapat'}).count(),0,'cancelling share is silent');
 await page.evaluate(()=>{window.__abortShare=false;Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false});});
 await page.getByRole('button',{name:'Bagikan story ini'}).click();await page.getByText(/Perangkat ini belum mendukung/).waitFor();await page.getByRole('button',{name:'Tutup informasi berbagi'}).click();
 await page.screenshot({path:`.cache/wrapped-minutes-${width}.png`});
 // Vertical gesture/scroll advances, never horizontal.
 await page.locator('.wrapped-scroll').evaluate(el=>el.scrollTo({top:el.clientHeight*7,behavior:'instant'}));
 await page.waitForFunction(()=>document.querySelector('.wrapped-progress').getAttribute('aria-label')==='Story 8 dari 11');
 await page.screenshot({path:`.cache/wrapped-artist-${width}.png`});
 await page.getByRole('button',{name:'Bagikan story ini',exact:true}).waitFor();
 const artistDownload=page.waitForEvent('download');await page.getByRole('button',{name:'Simpan story PNG'}).click();
 assert.match((await artistDownload).suggestedFilename(),/artist\.png$/);await page.getByRole('button',{name:'Tutup informasi berbagi'}).click();
 await page.locator('.wrapped-scroll').evaluate(el=>el.scrollTo({top:el.clientHeight*8,behavior:'instant'}));
 await page.waitForFunction(()=>document.querySelector('.wrapped-progress').getAttribute('aria-label')==='Story 9 dari 11');
 await page.screenshot({path:`.cache/wrapped-artists-${width}.png`});
 assert.equal(await page.locator('.wrapped-mini-ticket').count(),5);
 await page.locator('.wrapped-scroll').evaluate(el=>el.scrollTo({top:el.clientHeight*7,behavior:'instant'}));
 await page.waitForFunction(()=>document.querySelector('.wrapped-progress').getAttribute('aria-label')==='Story 8 dari 11');
 await page.locator('.wrapped-scroll').evaluate(el=>el.scrollTo({top:el.clientHeight*4,behavior:'instant'}));
 await page.waitForFunction(()=>document.querySelector('.wrapped-progress').getAttribute('aria-label')==='Story 5 dari 11');
 await page.getByRole('button',{name:'Putar lagu teratas',exact:true}).click();
 await page.waitForFunction(()=>window.__fixturePlayer?.state===1);
 await page.getByRole('button',{name:'Jeda musik Wrapped',exact:true}).waitFor();
 const initialPlayers=await page.evaluate(()=>window.__players||0);
 assert.ok(initialPlayers>0,'real fixture player was created');
 await page.locator('.wrapped-scroll').evaluate(el=>el.scrollTo({top:el.clientHeight*7,behavior:'instant'}));
 await page.waitForFunction(()=>document.querySelector('.wrapped-progress').getAttribute('aria-label')==='Story 8 dari 11');
 await page.getByRole('button',{name:'Story sebelumnya'}).click();await page.waitForFunction(()=>document.querySelector('.wrapped-progress').getAttribute('aria-label')==='Story 7 dari 11');
 await page.locator('.wrapped-scroll').focus();await page.keyboard.press('ArrowDown');await page.waitForFunction(()=>document.querySelector('.wrapped-progress').getAttribute('aria-label')==='Story 8 dari 11');
 await page.getByRole('button',{name:'Bagikan story ini',exact:true}).waitFor();
 if(width===320){
  await page.evaluate(()=>performance.clearMarks('easvarafy:browse-render'));
  await page.waitForTimeout(2000);
  const renders=await page.evaluate(()=>performance.getEntriesByName('easvarafy:browse-render').length);
  assert.equal(renders,0,'6x CPU: playback clock causes no browse/story commits while idle');
 }
 const viewport=await experience.boundingBox();assert.equal(viewport.x,0);assert.equal(viewport.y,0);assert.equal(Math.round(viewport.width),width);assert.equal(Math.round(viewport.height),height);
 await page.getByRole('button',{name:'Tutup Wrapped'}).click();await page.waitForURL(url=>url.pathname==='/');
 assert.equal(await page.evaluate(()=>window.__players||0),initialPlayers,'navigation does not recreate player');
 assert.equal(await page.evaluate(()=>document.body.style.overflow),'');
 assert.equal(await page.evaluate(()=>window.__fixturePlayer.state),1,'music keeps playing when Wrapped closes');
 // Data-less accounts never get fake statistics.
 empty=true;await page.evaluate(owner=>{localStorage.removeItem(`easvarafy:taste:v1:${owner}`);},owner);
 await page.goto(base+'/wrapped?story=1');await page.getByRole('heading',{name:/Ceritamu belum/}).waitFor();assert.equal(await page.locator('.wrapped-huge-number').count(),0);
 await page.getByRole('button',{name:'Lihat bulan ini',exact:true}).click();
 await page.getByRole('button',{name:'Bulan ini',pressed:true}).waitFor();
 await page.getByRole('button',{name:'Lihat ceritamu'}).click();await page.getByRole('heading',{name:/Ceritamu belum/}).waitFor();
 await page.evaluate(()=>{sessionStorage.setItem('wrapped-guest','1');localStorage.removeItem('sb-fixture-auth-token');});
 await page.goto(base+'/wrapped');await page.getByRole('heading',{name:'Cerita musikmu, khusus untukmu.',exact:true}).waitFor();
 assert.equal(await page.locator('.wrapped-huge-number').count(),0,'guest never sees previous account data');
 console.log(`PASS Wrapped ${width}x${height} ${theme}: monthly welcome, vertical stories, actual data, PNG, share/cancel/fallback, keyboard, empty and player persistence`);
 await context.close();
}
assert.deepEqual(errors,[]);
}finally{await browser.close();}
