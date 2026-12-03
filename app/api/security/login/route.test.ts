import { test } from 'node:test';
import assert from 'node:assert/strict';
import { POST, OPTIONS } from './route';

const uid = '11111111-1111-4111-8111-111111111111';
const sid = '22222222-2222-4222-8222-222222222222';
const token = `header.${Buffer.from(JSON.stringify({ session_id: sid, amr: [{ method: 'password', timestamp: Math.floor(Date.now()/1000) }] })).toString('base64url')}.signature`;

test('login endpoint verifies auth, ignores arbitrary recipient/identity/config, and survives email failure', async () => {
  const previous = { ...process.env };
  const originalFetch = global.fetch;
  Object.assign(process.env, {
    NEXT_PUBLIC_SUPABASE_URL: 'https://example.supabase.co', NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-test',
    SUPABASE_SERVICE_ROLE_KEY: 'server-test', RESEND_API_KEY: 'resend-test', SECURITY_EMAIL_FROM: 'security@example.com',
    SECURITY_LOGIN_EMAILS_ENABLED: 'true', SECURITY_EMAIL_DAILY_LIMIT: '10', SECURITY_EMAIL_USER_COOLDOWN_HOURS: '24',
  });
  let authorized = true;
  let rpcCalls = 0;
  let emailCalls = 0;
  global.fetch = async (input, options) => {
    const url = String(input);
    if (url.includes('/auth/v1/user')) return Response.json(authorized ? { id: uid, email: 'verified@example.com', email_confirmed_at: new Date().toISOString() } : { message: 'invalid' }, { status: authorized ? 200 : 401 });
    if (url.includes('/rest/v1/profiles')) return Response.json([{ is_banned: false }]);
    if (url.includes('/rpc/register_security_login')) {
      rpcCalls++;
      const body = JSON.parse(options?.body as string);
      assert.equal(body.p_user_id, uid);
      assert.equal(body.p_session_id, sid);
      assert.equal(body.p_daily_limit, 10);
      assert.equal(body.p_cooldown_hours, 24);
      assert.equal(body.p_device_label, 'Android · Chrome');
      assert.ok(!JSON.stringify(body).includes('attacker@example.com'));
      return Response.json([{ id: sid, email_status: 'reserved' }]);
    }
    if (url === 'https://api.resend.com/emails') {
      emailCalls++;
      assert.deepEqual(JSON.parse(options?.body as string).to, ['verified@example.com']);
      return Response.json({ message: 'quota exhausted' }, { status: 429 });
    }
    if (url.includes('/rpc/complete_security_login_email')) {
      assert.equal(JSON.parse(options?.body as string).p_sent, false);
      return new Response(null, { status: 204 });
    }
    throw new Error(`Unexpected request: ${url}`);
  };
  const request = (auth = true, body: object = {}) => new Request('https://example.com/api/security/login', {
    method: 'POST', headers: { ...(auth ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json', 'User-Agent': 'Android Chrome/120' },
    body: JSON.stringify({ deviceId: sid, ...body }),
  });
  try {
    assert.equal(OPTIONS().headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal((await POST(request(false))).status, 401);
    authorized = false;
    assert.equal((await POST(request())).status, 401);
    assert.equal(rpcCalls, 0);
    authorized = true;
    assert.equal((await POST(request(true, { deviceId: 'bad' }))).status, 400);
    const result = await POST(request(true, { email: 'attacker@example.com', userId: sid, dailyLimit: 10000, sessionId: uid }));
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), { recorded: true });
    assert.equal(rpcCalls, 1);
    assert.equal(emailCalls, 1);
  } finally {
    global.fetch = originalFetch;
    for (const key of Object.keys(process.env)) if (!(key in previous)) delete process.env[key];
    Object.assign(process.env, previous);
  }
});
