import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base = process.env.UI_TEST_BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const userId = '11111111-1111-4111-8111-111111111111';
const id = '44444444-4444-4444-8444-444444444444';
const code = 'a'.repeat(32);
try {
  for (const width of [360, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce' });
    const exp = Math.floor(Date.now()/1000)+3600;
    const user = { id: userId, email: 'fixture@example.invalid', role: 'authenticated', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-11-01T00:00:00Z' };
    const token = `header.${Buffer.from(JSON.stringify({ sub: userId, aud: 'authenticated', role: 'authenticated', exp })).toString('base64url')}.fixture`;
    await context.addInitScript(({ user, token, exp }) => {
      localStorage.setItem('sb-fixture-auth-token', JSON.stringify({ access_token: token, refresh_token: 'fixture', expires_at: exp, expires_in: 3600, token_type: 'bearer', user }));
      Object.defineProperty(navigator, 'share', { configurable: true, value: async payload => { window.__shares = [...(window.__shares || []), { url: payload.url, files: payload.files?.map(file => ({ name: file.name, type: file.type, size: file.size })) }]; } });
      Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true });
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.__copied = text; } } });
    }, { user, token, exp });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let creates = 0;
    let failCreate = true;
    let failRead = false;
    const blend = { id, creator_id: userId, partner_id: null, invite_code: code, invite_expires_at: '2099-12-31T00:00:00Z', status: 'pending', tracks: [], match_percent: 0, shared_artists: [], version: 1, created_at: '2026-11-27T00:00:00Z', updated_at: '2026-11-27T00:00:00Z' };
    await page.route('**/fixture.supabase.co/**', route => {
      const url = route.request().url();
      if (url.includes('/auth/v1/user')) return route.fulfill({ json: user });
      if (url.includes('/rest/v1/profiles')) return route.fulfill({ json: [{ ...user, name: 'Test', role: 'admin', is_banned: false }] });
      if (url.includes('/rpc/create_blend_invite')) {
        creates++;
        return failCreate ? route.fulfill({ status: 500, json: { message: 'Undangan belum tersimpan.' } }) : route.fulfill({ json: id });
      }
      if (url.includes('/rest/v1/blend_playlists')) {
        if (url.includes('id=eq.')) return failRead ? route.fulfill({ status: 500, json: { message: 'Read unavailable' } }) : route.fulfill({ json: blend });
        return route.fulfill({ json: creates && !failCreate ? [blend] : [] });
      }
      return route.fulfill({ json: [] });
    });
    await page.route('**/api/music/**', route => route.fulfill({ json: { shelves: [], tracks: [], results: [], quickPickCandidates: [], trendingTracks: [] } }));
    await page.route('**/api/app/version', route => route.fulfill({ json: { latestVersion: '1.1.0', latestBuild: 34, forceUpdate: false } }));
    await page.goto(`${base}/top-listening`, { waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Top Pendengar Bulan Ini' }).waitFor();
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByRole('heading', { name: 'Top Pendengar Bulan Ini' }).waitFor();
    assert.equal(new URL(page.url()).pathname, '/top-listening');
    await page.goto(`${base}/blend`, { waitUntil: 'networkidle' });
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Buat Undangan Blend' }).click();
    await page.getByRole('alert').filter({ hasText: 'Undangan belum tersimpan' }).waitFor();
    assert.equal(await page.getByRole('dialog').count(), 0, 'failed persistence cannot show success/share popup');
    failCreate = false; failRead = true;
    await page.getByRole('button', { name: 'Buat Undangan Blend' }).click();
    const dialog = page.getByRole('dialog', { name: 'Bagikan tautan Blend', exact: true });
    await dialog.waitFor();
    await dialog.getByRole('alert').waitFor();
    failRead = false;
    await dialog.getByRole('button', { name: 'Coba lagi', exact: true }).click();
    const input = dialog.getByRole('textbox', { name: 'Tautan undangan Blend' });
    await input.waitFor();
    assert.equal(await input.inputValue(), `https://easvarafy-music.vercel.app/blend?code=${code}`);
    assert.equal(creates, 2, 'retrying read never creates another persisted invitation');
    assert.equal(await page.evaluate(() => window.__shares?.length ?? 0), 0, 'creation does not launch system share without a gesture');
    await dialog.getByRole('button', { name: 'Salin tautan', exact: true }).click();
    assert.equal(await page.evaluate(() => window.__copied), `https://easvarafy-music.vercel.app/blend?code=${code}`);
    assert.equal(new URL(await dialog.getByRole('link', { name: 'WhatsApp' }).getAttribute('href')).searchParams.get('text'), await input.inputValue());
    for (const name of ['Instagram', 'TikTok', 'Lainnya']) await dialog.getByRole('button', { name, exact: true }).click();
    const shares = await page.evaluate(() => window.__shares);
    assert.equal(shares.length, 3);
    assert.ok(shares.every(share => share.files[0].type === 'image/png' && share.files[0].size > 0));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await dialog.screenshot({ path: `.cache/blend-share-${width}.png` });
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    if (width < 1024) {
      // The mobile top bar is now empty: the trophy lives in Home's header row.
      await page.getByRole('button', { name: 'Home', exact: true }).click();
      await page.waitForURL(url => url.pathname === '/');
    }
    await page.getByRole('button', { name: width < 1024 ? 'Top Pendengar Bulan Ini' : 'Top Pendengar', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/top-listening');
    await page.getByRole('heading', { name: 'Top Pendengar Bulan Ini' }).waitFor();
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}px: canonical top listening route/reload, persisted create then share, read retry without duplication, copy/WA/system sharing with cover, Escape and responsive layout`);
    await context.close();
  }
} finally { await browser.close(); }
