import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBlendInviteInput, whatsappBlendUrl } from './blendShare';
const origin = 'https://easvarafy-music.vercel.app';
const code = 'a'.repeat(32);
test('Blend accepts only raw codes or canonical invitation URLs', () => {
  assert.equal(parseBlendInviteInput(` ${code.toUpperCase()} `, origin), code);
  assert.equal(parseBlendInviteInput(`${origin}/blend?code=${code}`, origin), code);
  assert.equal(parseBlendInviteInput(`${origin}/blend/?code=${code}`, origin), code);
  for (const value of [`https://evil.example/blend?code=${code}`, `${origin}/profile?code=${code}`, `${origin}/blend?id=${code}`, 'javascript:alert(1)', 'bad', `http://easvarafy-music.vercel.app/blend?code=${code}`, `https://user@easvarafy-music.vercel.app/blend?code=${code}`]) assert.equal(parseBlendInviteInput(value, origin), null);
});
test('WhatsApp shares the invitation URL, preserving its query string', () => {
  const url = `${origin}/blend?code=${code}`;
  const target = new URL(whatsappBlendUrl(url));
  assert.equal(target.origin, 'https://wa.me');
  assert.equal(target.searchParams.get('text'), url);
});
