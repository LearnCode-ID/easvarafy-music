import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const base = process.env.UI_TEST_BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const id = '11111111-1111-4111-8111-111111111111';
const sessionId = '22222222-2222-4222-8222-222222222222';
const exp = Math.floor(Date.now()/1000)+3600;
const user = { id, email: 'fixture@example.invalid', role: 'authenticated', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-11-01T00:00:00Z' };
const token = `header.${Buffer.from(JSON.stringify({ sub: id, aud: 'authenticated', role: 'authenticated', exp, session_id: sessionId, amr: [{ method: 'password', timestamp: exp-3600 }] })).toString('base64url')}.fixture`;
try {
  for (const width of [360, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    await context.addInitScript(({ user, token, exp }) => {
      const month=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Jakarta'}).slice(0,7);
      localStorage.setItem(`easvarafy:wrapped:welcome:v1:${user.id}:${month}`,'seen');
      localStorage.setItem('sb-fixture-auth-token', JSON.stringify({ access_token: token, refresh_token: 'fixture', expires_at: exp, expires_in: 3600, token_type: 'bearer', user }));
    }, { user, token, exp });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let read = false;
    let registrations = 0;
    await page.route('**/fixture.supabase.co/**', route => {
      const url = route.request().url();
      if (url.includes('/auth/v1/user')) return route.fulfill({ json: user });
      if (url.includes('/rest/v1/profiles')) return route.fulfill({ json: [{ ...user, name: 'Security test', role: 'admin', is_banned: false }] });
      if (url.includes('/rest/v1/security_login_events')) return route.fulfill({ json: [{ id: sessionId, device_label: 'Android · Chrome', logged_in_at: '2026-11-27T05:00:00Z', recorded_at: '2026-11-27T05:00:00Z', is_new_device: true, read_at: read ? '2026-11-27T06:00:00Z' : null }] });
      if (url.includes('/rpc/read_security_login_alerts')) { read = true; return route.fulfill({ status: 204 }); }
      return route.fulfill({ json: [] });
    });
    await page.route('**/api/security/login', route => {
      registrations++;
      const body = route.request().postDataJSON();
      assert.match(body.deviceId, /^[a-f0-9-]{36}$/);
      assert.equal(body.email, undefined);
      return route.fulfill({ json: { recorded: true } });
    });
    await page.route('**/api/music/**', route => route.fulfill({ json: { shelves: [], tracks: [], results: [], quickPickCandidates: [], trendingTracks: [] } }));
    await page.route('**/api/app/version', route => route.fulfill({ json: { latestVersion: '1.1.0', latestBuild: 31, forceUpdate: false } }));
    await page.goto(base, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Login dari perangkat baru/ }).click();
    const dialog = page.getByRole('dialog', { name: 'Keamanan login', exact: true });
    await dialog.waitFor();
    await dialog.getByText('Android · Chrome', { exact: true }).waitFor();
    assert.ok(await dialog.getByText(/Perangkat baru terdeteksi/).isVisible());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'no horizontal overflow');
    await dialog.getByRole('button', { name: 'Tandai peringatan dibaca' }).click();
    await page.waitForFunction(() => !document.body.textContent.includes('Belum dibaca'));
    assert.equal(read, true);
    await page.keyboard.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    await page.getByRole('button', { name: /Login dari perangkat baru/ }).waitFor({ state: 'detached' });
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.waitForLoadState('networkidle');
    assert.equal(registrations, 1, 'focus/app-open reuses a recorded session');
    // Settings left the Home header: mobile reaches it through the profile hub
    // (ProfileHub → Pengaturan); desktop still uses the sidebar entry.
    if (width < 1024) await page.goto(`${base}/profile`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Pengaturan', exact: true }).first().click();
    await page.getByRole('button', { name: 'Akun', exact: true }).click();
    await page.getByRole('button', { name: /Keamanan login Riwayat login/ }).click();
    await dialog.waitFor();
    await dialog.getByText('Android · Chrome', { exact: true }).waitFor();
    assert.equal(await dialog.getByRole('button', { name: 'Tandai peringatan dibaca' }).count(), 0, 'read state survives reopening from settings');
    assert.deepEqual(errors, []);
    console.log(`PASS security ${width}px: new-device alert, history popup, owner read RPC, persisted read state, no duplicate focus registration`);
    await context.close();
  }
} finally { await browser.close(); }
