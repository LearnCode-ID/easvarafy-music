import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deviceLabel } from '../security/shared';
import { securityEmailConfig, sendSecurityEmail, verifiedLoginClaims } from './securityLogin';

const sessionId = '11111111-1111-4111-8111-111111111111';
const token = (claims: object) => `header.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.signature`;

test('login claims use stable session and authentication time, never refresh iat', () => {
  const claims = { session_id: sessionId, amr: [{ method: 'password', timestamp: 1700000000 }], iat: 1800000000 };
  const expected = { sessionId, loggedInAt: new Date(1700000000000).toISOString() };
  assert.deepEqual(verifiedLoginClaims(token(claims)), expected);
  assert.deepEqual(verifiedLoginClaims(token({ ...claims, iat: 1900000000 })), expected);
  assert.equal(verifiedLoginClaims(token({ session_id: sessionId, iat: 1800000000 })), null);
  assert.equal(verifiedLoginClaims(token({ ...claims, session_id: 'bad' })), null);
  assert.equal(verifiedLoginClaims('invalid'), null);
});

test('device label is bounded approximate classification, not arbitrary user-agent HTML', () => {
  assert.equal(deviceLabel('Mozilla Android; wv) Chrome/120'), 'Android · Easvarafy WebView');
  assert.equal(deviceLabel('Windows Chrome/120 Edg/120'), 'Windows · Edge');
  assert.equal(deviceLabel('iPhone Safari/600'), 'iOS · Safari');
  assert.equal(deviceLabel('<script>evil</script>'), 'Perangkat · Browser');
});

test('security email defaults off and cap is conservative', () => {
  assert.deepEqual(securityEmailConfig({}), { enabled: false, dailyLimit: 10, cooldownHours: 24 });
  assert.equal(securityEmailConfig({ SECURITY_LOGIN_EMAILS_ENABLED: 'true' }).enabled, false);
  assert.equal(securityEmailConfig({ SECURITY_EMAIL_DAILY_LIMIT: '-1' }).dailyLimit, 0);
  assert.equal(securityEmailConfig({ SECURITY_EMAIL_DAILY_LIMIT: '1000' }).dailyLimit, 100);
  assert.equal(securityEmailConfig({ SECURITY_EMAIL_USER_COOLDOWN_HOURS: 'invalid' }).cooldownHours, 8760);
  assert.equal(securityEmailConfig({ SECURITY_LOGIN_EMAILS_ENABLED: 'false', RESEND_API_KEY: 'test', SECURITY_EMAIL_FROM: 'test' }).enabled, false);
});

test('security email has server recipient, idempotency key, no raw UA; transport failures are contained', async () => {
  const input = { eventId: sessionId, email: 'verified@example.com', userAgent: '<script>evil</script>', loggedInAt: '2026-11-27T00:00:00Z' };
  let calls = 0;
  assert.equal(await sendSecurityEmail(input, async (url, options) => {
    calls++;
    assert.equal(url, 'https://api.resend.com/emails');
    assert.equal((options?.headers as Record<string, string>)['Idempotency-Key'], `security-login/${sessionId}`);
    const body = JSON.parse(options?.body as string);
    assert.deepEqual(body.to, ['verified@example.com']);
    assert.ok(!body.text.includes('<script>'));
    return new Response('{}', { status: 200 });
  }), true);
  assert.equal(calls, 1);
  assert.equal(await sendSecurityEmail(input, async () => new Response('{}', { status: 429 })), false);
  assert.equal(await sendSecurityEmail(input, async () => { throw new Error('timeout'); }), false);
});
