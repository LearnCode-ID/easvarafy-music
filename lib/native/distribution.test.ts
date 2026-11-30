import { test } from 'node:test';
import assert from 'node:assert/strict';
import { androidOpenIntent, APK_DOWNLOAD_URL, canUseMusicShell } from './distribution';

test('only native or confirmed non-banned admins enter music shell', () => {
  assert.equal(canUseMusicShell(true, false, null, false), true);
  assert.equal(canUseMusicShell(false, true, 'admin', false), true);
  for (const role of [null, 'user', 'developer', 'administrator']) assert.equal(canUseMusicShell(false, true, role, false), false);
  assert.equal(canUseMusicShell(false, false, 'admin', false), false);
  assert.equal(canUseMusicShell(false, true, 'admin', true), false);
});
test('intent binds canonical package and preserves validated content with safe fallback', () => {
  const intent = androidOpenIntent('/playlist/shared-mix', '?redirect=https://evil.test#injected');
  assert.match(intent, /^intent:\/\/easvarafy-music.vercel.app\/playlist\/shared-mix#Intent;/);
  assert.ok(intent.includes('package=com.easvarafy.app;'));
  assert.ok(intent.includes(encodeURIComponent('https://easvarafy-music.vercel.app/playlist/shared-mix?open_app=1')));
  assert.ok(!intent.includes('evil'));
  assert.ok(!intent.includes('injected'));
  assert.match(APK_DOWNLOAD_URL, /^https:\/\/github.com\/LearnCode-ID\/easvarafy-music\/releases\/latest\/download\/easvarafy-music.apk$/);
});
test('unsupported routes and injected hosts cannot become external intents', () => {
  for (const path of ['//evil.test/playlist/test', '/api/music/audio', '/auth/callback', '/admin', '/playlist/%3Bend']) {
    assert.match(androidOpenIntent(path, '?code=SECRET'), /^intent:\/\/easvarafy-music.vercel.app\/#Intent;/);
    assert.ok(!androidOpenIntent(path, '?code=SECRET').includes('SECRET'));
  }
});
test('Blend invite intent keeps only valid invite parameter', () => {
  const code = 'a'.repeat(32);
  assert.ok(androidOpenIntent('/blend', `?code=${code}&evil=1`).includes(`/blend/?code=${code}#Intent;`));
});
