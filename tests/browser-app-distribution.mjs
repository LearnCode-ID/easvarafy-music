import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

// Controlled local fixtures only. Never probes installed apps or downloads an APK.
const base = process.env.UI_TEST_BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch({executablePath: process.env.CHROMIUM_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage']});
const androidUA = 'Mozilla/5.0 (Linux; Android 14; Test) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/132.0.0.0 Mobile Safari/537.36';
const id = '11111111-1111-4111-8111-111111111111';
const errors = [];
await mkdir('.cache', {recursive: true});
try {
  for (const [mode, width, path] of [
    ['guest', 320, '/'], ['guest', 390, '/playlist/shared-mix'],
    ['guest', 1280, `/profile/${id}`], ['user', 390, '/'],
    ['developer', 390, '/'], ['banned-admin', 390, '/'], ['admin', 390, '/'], ['native', 390, '/'],
  ]) {
    const context = await browser.newContext({viewport: {width, height: 844}, userAgent: width < 500 ? androidUA : undefined});
    const user = {id, email: 'fixture@example.invalid', role: 'authenticated', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-11-01T00:00:00Z'};
    const exp = Math.floor(Date.now()/1000)+3600;
    const token = `${Buffer.from(JSON.stringify({alg: 'HS256',typ: 'JWT'})).toString('base64url')}.${Buffer.from(JSON.stringify({sub: id, aud: 'authenticated', role: 'authenticated', exp})).toString('base64url')}.fixture`;
    await context.addInitScript(({mode,user,token,exp}) => {
      if (['admin','developer','user','banned-admin'].includes(mode)) localStorage.setItem('sb-fixture-auth-token', JSON.stringify({access_token:token,refresh_token:'fixture',expires_at:exp,expires_in:3600,token_type:'bearer',user}));
      // Test-only simulation, not a runtime access override.
      if (mode === 'native') {
        window.androidBridge = {postMessage() {}};
        window.Capacitor = {
          PluginHeaders: [{name:'App',methods:[{name:'addListener',rtype:'callback'},{name:'removeListener',rtype:'promise'},{name:'getLaunchUrl',rtype:'promise'},{name:'getInfo',rtype:'promise'}]}],
          nativeCallback: (_plugin, method, options, callback) => {
            if (method === 'addListener' && options.eventName === 'appUrlOpen') (window.__fixtureLinkHandlers ||= []).push(callback);
            return 'fixture-listener';
          },
          nativePromise: async (_plugin, method) => method === 'getInfo' ? {version:'1.1.0',build:'31'} : method === 'getLaunchUrl' ? {url:'https://easvarafy-music.vercel.app/playlist/cold-link'} : {},
        };
      }
    }, {mode,user,token,exp});
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(`${mode}: ${e.message}`));
    let musicCalls = 0;
    await page.route('**/fixture.supabase.co/**', route => {
      const url = route.request().url();
      if (url.includes('/auth/v1/user')) return route.fulfill({json:user});
      if (url.includes('/rest/v1/profiles')) return route.fulfill({json:[{...user,name:'Test account',role:mode === 'banned-admin' ? 'admin' : mode,avatar_url:null,is_banned:mode === 'banned-admin'}]});
      return route.fulfill({json:[]});
    });
    await page.route('**/api/music/**', route => {musicCalls++;return route.fulfill({json:{shelves:[],tracks:[],results:[],quickPickCandidates:[],trendingTracks:[]}});});
    await page.route('**/api/app/version', route => route.fulfill({json:{latestVersion:'1.1.0',latestBuild:31,forceUpdate:false}}));
    await page.goto(base + path, {waitUntil:'networkidle'});
    if (mode === 'admin' || mode === 'native') {
      await page.locator('.glass-app').waitFor();
      assert.equal(await page.getByTestId('install-landing').count(), 0);
      if (mode === 'native') {
        await page.waitForURL(url => url.pathname.replace(/\/$/, '') === '/playlist' && url.searchParams.get('id') === 'cold-link');
        await page.evaluate(id => window.__fixtureLinkHandlers.forEach(fn => fn({url:`https://easvarafy-music.vercel.app/profile/${id}`})), id);
        await page.waitForURL(url => url.pathname.replace(/\/$/, '') === '/profile' && url.searchParams.get('id') === id);
        assert.equal(await page.locator('.glass-app').count(),1);
      }
    } else {
      await page.getByTestId('install-landing').waitFor();
      // Wait auth resolution in signed-in cases so a missing profile cannot create a false pass.
      if (mode !== 'guest' && mode !== 'banned-admin') await page.getByRole('button',{name:'Keluar akun',exact:true}).waitFor();
      assert.equal(await page.locator('.glass-app').count(),0);
      assert.equal(await page.locator('iframe').count(),0);
      assert.equal(musicCalls,0,'install visitors must never start music catalogue requests');
      assert.match(await page.getByRole('link',{name:'Download APK',exact:true}).getAttribute('href'), /\/releases\/latest\/download\/easvarafy-music.apk$/);
      if (width < 500) {
        const href = await page.getByRole('link',{name:'Buka aplikasi',exact:true}).getAttribute('href');
        assert.ok(href.startsWith('intent://easvarafy-music.vercel.app'));
        assert.ok(href.includes('package=com.easvarafy.app;'));
        if (path.startsWith('/playlist')) assert.ok(href.includes('/playlist/shared-mix#Intent;'));
      } else assert.equal(await page.getByRole('link',{name:'Buka aplikasi',exact:true}).count(),0);
      assert.equal(await page.getByRole('link',{name:'Masuk pengembang',exact:true}).getAttribute('href'), '/login?redirectTo=%2F');
      if (mode === 'guest' && width === 320) {
        await page.getByRole('link',{name:'Buka aplikasi',exact:true}).click();
        await page.getByRole('status').filter({hasText:'Masih di browser?'}).waitFor();
      }
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),true);
      await page.screenshot({path:`.cache/install-${mode}-${width}.png`,fullPage:true});
    }
    await context.close();
    console.log(`PASS ${mode} ${width}px ${path}`);
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();}
