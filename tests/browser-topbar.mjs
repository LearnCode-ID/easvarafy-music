import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

// The mobile top bar was removed by the nav restructure: only the floating
// Dynamic Island sits above the content now. This test asserts the bar is
// really gone at every width and that the shell still renders cleanly.
const base = process.env.UI_TEST_BASE_URL || 'http://localhost:3000';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
await mkdir('.cache', { recursive: true });
const errors = [];
try {
  for (const [width, theme, pureBlack] of [[320, 'light', false], [390, 'dark', false], [390, 'dark', true], [820, 'light', false], [820, 'dark', false]]) {
    const context = await browser.newContext({ viewport: {width, height: 844}, colorScheme: theme });
    const exp=Math.floor(Date.now()/1000)+3600;
    const user={id:'11111111-1111-4111-8111-111111111111',email:'fixture@example.invalid',role:'authenticated',aud:'authenticated',app_metadata:{},user_metadata:{},created_at:'2026-11-01T00:00:00Z'};
    const token=`header.${Buffer.from(JSON.stringify({sub:user.id,role:'authenticated',aud:'authenticated',exp})).toString('base64url')}.fixture`;
    await context.addInitScript(({theme, pureBlack, user, token, exp}) => {
      localStorage.setItem('sb-fixture-auth-token',JSON.stringify({access_token:token,refresh_token:'fixture',expires_at:exp,expires_in:3600,token_type:'bearer',user}));
      Object.defineProperty(navigator, 'deviceMemory', {configurable: true, value: 8});
      Object.defineProperty(navigator, 'hardwareConcurrency', {configurable: true, value: 8});
      localStorage.setItem('sonora_settings_v1', JSON.stringify({theme, pureBlack}));
    }, {theme, pureBlack, user, token, exp});
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/fixture.supabase.co/**', route => {
      const url=route.request().url();
      if(url.includes('/auth/v1/user'))return route.fulfill({json:user});
      if(url.includes('/rest/v1/profiles'))return route.fulfill({json:[{...user,name:'Test',role:'admin',is_banned:false}]});
      return route.fulfill({json:[]});
    });
    await page.route('**/api/music/**', route => route.fulfill({json: {shelves: [], tracks: [], results: [], quickPickCandidates: [], trendingTracks: []}}));
    await page.goto(base, {waitUntil: 'networkidle'});

    // 1) The top navigation bar element no longer exists at any width.
    assert.equal(await page.locator('.glass-topbar').count(), 0, 'mobile top bar removed');
    assert.equal(await page.locator('header.glass-topbar').count(), 0, 'no leftover top bar header');

    // 2) The shell renders the Home page title right under the Dynamic Island slot.
    await page.getByRole('heading', {name: 'Home', exact: true}).waitFor();

    // 3) Content starts at the top — no reserved bar height.
    const mainTop = await page.locator('main').evaluate(el => Math.round(el.getBoundingClientRect().top));
    assert.ok(mainTop < 40, `main starts near the top (got ${mainTop}px)`);

    // 4) Clean layout: no horizontal overflow.
    assert.equal(await page.locator('body').evaluate(el => el.scrollWidth <= innerWidth), true, 'no horizontal overflow');
    await page.screenshot({path: `.cache/topbar-removed-${width}-${theme}-${pureBlack}.png`, fullPage: false});
    await context.close();
    console.log(`PASS topbar ${width}px ${theme}${pureBlack ? ' pure black' : ''}: mobile top bar removed, Home heading visible, no reserved bar height, no overflow/runtime errors`);
  }
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
