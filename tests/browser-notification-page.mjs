import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

// The bell opens a dedicated /notification page (Instagram-style, back arrow
// top-left) — never a floating panel. Covers: navigation, list rendering,
// back arrow, mark-all, badge clearing, and the absence of the old dialog.
const base = process.env.UI_TEST_BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE_PATH,
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
});
await mkdir('.cache', { recursive: true });
const errors = [];
const inbox = [
  {
    id: 'n1',
    category: 'update',
    title: 'Pembaruan Easvarafy v1.1',
    body: 'Pustaka kini punya tampilan grid baru.',
    image_url: null,
    action_url: null,
    created_at: new Date().toISOString(),
    read_at: null,
  },
  {
    id: 'n2',
    category: 'story',
    title: 'Story mingguan siap',
    body: 'Dengar ulang lagu favoritmu minggu ini.',
    image_url: null,
    action_url: '/top-listening',
    created_at: new Date(Date.now() - 3600 * 1000).toISOString(),
    read_at: null,
  },
];
try {
  for (const width of [360, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 844 } });
    // The music shell is APK-first; simulate only the native bridge in fixtures.
    await context.addInitScript(() => {
      window.androidBridge = { postMessage() {} };
      window.Capacitor = {
        PluginHeaders: [{ name: 'App', methods: [{ name: 'addListener', rtype: 'callback' }, { name: 'removeListener', rtype: 'promise' }, { name: 'getLaunchUrl', rtype: 'promise' }, { name: 'getInfo', rtype: 'promise' }] }],
        nativeCallback: () => 'fixture-listener',
        nativePromise: async (_plugin, method) => (method === 'getInfo' ? { version: '1.1.0', build: '34' } : {}),
      };
      localStorage.setItem('sonora_settings_v1', JSON.stringify({ theme: 'dark' }));
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    let markedRead = false;
    await page.route('**/fixture.supabase.co/**', (route) => {
      const url = route.request().url();
      if (url.includes('get_notification_inbox')) return route.fulfill({ json: inbox });
      if (url.includes('mark_notifications_read')) {
        markedRead = true;
        return route.fulfill({ json: [] });
      }
      if (url.includes('read_social_notifications')) return route.fulfill({ json: [] });
      return route.fulfill({ json: [] });
    });
    await page.route('**/api/music/**', (route) =>
      route.fulfill({
        json: { shelves: [], tracks: [], results: [], quickPickCandidates: [], trendingTracks: [] },
      })
    );
    await page.goto(`${base}/`, { waitUntil: 'networkidle' });

    // 1) The bell navigates to the dedicated page — no floating dialog.
    const bell = page.locator('[data-testid^="notification-bell"]:visible').first();
    await bell.click();
    await page.waitForURL((url) => url.pathname === '/notification');
    await page.getByTestId('notification-page').waitFor();
    await page.getByRole('heading', { name: 'Notifikasi', exact: true }).waitFor();
    assert.equal(await page.getByTestId('notification-inbox').count(), 0, 'no floating inbox panel');
    await page.getByText('2 belum dibaca', { exact: true }).waitFor();
    assert.equal(await page.getByTestId('notification-item').count(), inbox.length, 'every inbox item renders');
    assert.ok(
      (await page.getByTestId('notification-item').allTextContents()).join(' ').includes('Pembaruan Easvarafy v1.1'),
      'item titles visible'
    );
    assert.equal(
      await page.locator('[data-testid="notification-unread-badge"]:visible').count(),
      1,
      'unread badge still on the visible bell'
    );
    await page.screenshot({ path: `.cache/notification-page-${width}.png`, fullPage: true });

    // 2) Back arrow (top-left) returns to the previous page.
    await page.getByRole('button', { name: 'Kembali', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/');
    await page.getByRole('heading', { name: 'Home', exact: true }).waitFor();

    // 3) Re-open and mark everything read — badge clears, state persists.
    await page.locator('[data-testid^="notification-bell"]:visible').first().click();
    await page.waitForURL((url) => url.pathname === '/notification');
    await page.getByTestId('notification-item').first().waitFor();
    await page.getByTestId('notification-mark-all').click();
    await page.getByText('Semua sudah dibaca', { exact: true }).waitFor();
    assert.equal(markedRead, true, 'mark-all RPC reached');
    assert.equal(
      await page.locator('[data-testid="notification-unread-badge"]:visible').count(),
      0,
      'unread badge cleared'
    );

    assert.deepEqual(errors, []);
    console.log(`PASS notification page ${width}px: /notification route, back arrow, list, mark-all, badge cleared, no floating panel`);
    await context.close();
  }
} finally {
  await browser.close();
}
