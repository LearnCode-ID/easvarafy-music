import { chromium } from 'playwright';
import assert from 'node:assert/strict';
const base = process.env.UI_TEST_BASE_URL || 'http://localhost:3000';
const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
let role = 'user', showBadges = true, rejectWrite = false;
const profile = id => ({ id, name: id === A ? 'Admin test' : 'Developer test', email: 'fixture@example.invalid', role: id === A ? 'admin' : role, is_banned: false, show_badges: showBadges, avatar_url: null, created_at: '2026-11-01T00:00:00Z' });
const errors = [];
async function setup(id, native = false) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  const exp = Math.floor(Date.now()/1000)+3600;
  const user = { id, email: 'fixture@example.invalid', role: 'authenticated', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-11-01T00:00:00Z' };
  const token = `header.${Buffer.from(JSON.stringify({ sub: id, exp, aud: 'authenticated', role: 'authenticated' })).toString('base64url')}.fixture`;
  await context.addInitScript(({ user, token, exp, native }) => {
    try { localStorage.setItem('sb-fixture-auth-token', JSON.stringify({ access_token: token, refresh_token: 'fixture', expires_at: exp, expires_in: 3600, token_type: 'bearer', user })); } catch { /* about:blank frames have no storage origin */ }
    if (native) {
      window.androidBridge = { postMessage() {} };
      window.Capacitor = { PluginHeaders: [{ name: 'App', methods: [{ name: 'addListener', rtype: 'callback' }, { name: 'removeListener', rtype: 'promise' }, { name: 'getLaunchUrl', rtype: 'promise' }, { name: 'getInfo', rtype: 'promise' }] }], nativeCallback: () => 'fixture', nativePromise: async (_plugin, method) => method === 'getInfo' ? { version: '1.1.0', build: '34' } : {} };
    }
  }, { user, token, exp, native });
  await context.route('**/fixture.supabase.co/**', route => {
    const request = route.request(), url = new URL(request.url());
    if (url.pathname.includes('/auth/v1/user')) return route.fulfill({ json: user });
    if (url.pathname.endsWith('/profiles')) {
      if (request.method() === 'PATCH') {
        if (rejectWrite) return route.fulfill({ json: null });
        const patch = request.postDataJSON();
        assert.deepEqual(Object.keys(patch), ['role'], 'admin role assignment does not modify badge privacy');
        role = patch.role;
        return route.fulfill({ json: profile(B) });
      }
      const filter = url.searchParams.get('id');
      const rows = filter ? [profile(filter.slice(3))] : [profile(A), profile(B)];
      return route.fulfill({ json: rows, headers: { 'content-range': `0-${rows.length-1}/${rows.length}` } });
    }
    if (url.pathname.includes('/rpc/get_profile_page')) {
      const target = request.postDataJSON().p_user_id;
      const p = profile(target);
      return route.fulfill({ json: { ...p, status: 'ok', role: id === target || showBadges ? p.role : 'user', is_public: true, show_stats: false, show_streak: false, streak: null } });
    }
    return route.fulfill({ json: [] });
  });
  await context.route('**/api/music/**', route => route.fulfill({ json: { shelves: [], tracks: [], results: [], quickPickCandidates: [], trendingTracks: [] } }));
  await context.route('**/api/app/version', route => route.fulfill({ json: { latestVersion: '1.1.0', latestBuild: 34, forceUpdate: false } }));
  context.on('page', page => page.on('pageerror', e => errors.push(e.message)));
  return context;
}
try {
  const admin = await setup(A);
  const owner = await setup(B, true);
  const publicPage = await admin.newPage();
  const ownPage = await owner.newPage();
  const adminPage = await admin.newPage();
  await publicPage.goto(`${base}/profile/${B}`, { waitUntil: 'networkidle' });
  await ownPage.goto(`${base}/profile/${B}`, { waitUntil: 'networkidle' });
  await adminPage.goto(`${base}/admin/users`, { waitUntil: 'networkidle' });
  const select = adminPage.getByRole('combobox', { name: 'Role untuk Developer test' }).filter({ visible: true });
  rejectWrite = true;
  await select.selectOption('developer');
  await adminPage.getByText(/Perubahan role belum terkonfirmasi/).waitFor();
  assert.equal(role, 'user');
  rejectWrite = false;
  await select.selectOption('developer');
  // Same-origin tabs receive invalidation; another device context uses polling.
  await publicPage.getByRole('heading', { name: 'Developer test', exact: true }).locator('..').getByLabel('Developer Terverifikasi').waitFor({ timeout: 20000 });
  await ownPage.getByRole('heading', { name: 'Developer test', exact: true }).locator('..').getByLabel('Developer Terverifikasi').waitFor({ timeout: 25000 });
  await ownPage.getByRole('button', { name: 'Buka menu akun' }).getByLabel('Developer Terverifikasi').waitFor({ timeout: 25000 });
  assert.equal(role, 'developer');
  showBadges = false;
  await publicPage.evaluate(() => window.dispatchEvent(new Event('focus')));
  await publicPage.getByRole('heading', { name: 'Developer test', exact: true }).locator('..').getByLabel('Developer Terverifikasi').waitFor({ state: 'detached', timeout: 20000 });
  await ownPage.evaluate(() => window.dispatchEvent(new Event('focus')));
  await ownPage.getByText(/Badge developer kuning aktif/).waitFor();
  await ownPage.getByRole('heading', { name: 'Developer test', exact: true }).locator('..').getByLabel('Developer Terverifikasi').waitFor();
  await select.selectOption('user');
  await ownPage.getByRole('heading', { name: 'Developer test', exact: true }).locator('..').getByLabel('Developer Terverifikasi').waitFor({ state: 'detached', timeout: 25000 });
  await ownPage.getByRole('button', { name: 'Buka menu akun' }).getByLabel('Developer Terverifikasi').waitFor({ state: 'detached', timeout: 25000 });
  assert.deepEqual(errors, []);
  console.log('PASS: confirmed admin update, false-success rejection, public cross-tab badge sync, signed-in owner poll/context sync, privacy opt-out, badge removal after demotion.');
} finally { await browser.close(); }
