import { test } from 'node:test';
import assert from 'node:assert/strict';

test('admin mutations require the actual saved row; no success or role invalidation on empty/denied/mismatched writes', async () => {
  const originalFetch = global.fetch;
  const previousEnv = { ...process.env };
  const descriptors = ['window', 'localStorage'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  const target = new EventTarget();
  let hints = 0;
  target.addEventListener('easvarafy:profile-changed', () => hints++);
  Object.defineProperty(globalThis, 'window', { value: target, configurable: true });
  Object.defineProperty(globalThis, 'localStorage', { value: { setItem() {} }, configurable: true });
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://fixture.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'fixture-key';
  let response: unknown = null;
  let status = 200;
  let patch: Record<string, unknown> = {};
  global.fetch = async (input, options) => {
    const url = new URL(String(input));
    assert.ok(url.pathname.endsWith('/profiles'));
    assert.ok(url.searchParams.get('select')?.includes('role'));
    patch = JSON.parse(options?.body as string);
    return Response.json(response, { status });
  };
  try {
    const { setUserRole, setUserBanned } = await import('./users');
    const id = '11111111-1111-4111-8111-111111111111';
    assert.ok((await setUserRole(id, 'developer')).error, 'empty update is not confirmation');
    assert.equal(hints, 0);
    response = { id, role: 'user' };
    assert.ok((await setUserRole(id, 'developer')).error, 'wrong saved role cannot succeed');
    status = 403; response = { message: 'permission denied' };
    assert.ok((await setUserRole(id, 'developer')).error);
    assert.equal(hints, 0);
    status = 200; response = { id, role: 'developer', show_badges: false, is_banned: false };
    const result = await setUserRole(id, 'developer');
    assert.equal(result.profile?.role, 'developer');
    assert.equal(result.profile?.show_badges, false, 'privacy remains unchanged');
    assert.deepEqual(patch, { role: 'developer' });
    assert.equal(hints, 1);
    response = { id, role: 'developer', show_badges: false, is_banned: true };
    assert.equal((await setUserBanned(id, true)).profile?.is_banned, true);
    assert.deepEqual(patch, { is_banned: true });
    assert.equal(hints, 2);
  } finally {
    global.fetch = originalFetch;
    for (const key of Object.keys(process.env)) if (!(key in previousEnv)) delete process.env[key];
    Object.assign(process.env, previousEnv);
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
