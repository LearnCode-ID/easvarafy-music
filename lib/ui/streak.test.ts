import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
import { StreakFlame } from '../../components/StreakFlame';

test('active streak uses fixed fire colors, two flame layers and optional motion; inactive streak is unlit', () => {
  const lit = renderToStaticMarkup(createElement(StreakFlame, { active: true }));
  const idle = renderToStaticMarkup(createElement(StreakFlame, { active: false }));
  for (const color of ['#FFD166', '#FF8A00', '#F04416', '#FFF4B0', '#FFC52F']) assert.ok(lit.includes(color));
  assert.equal((lit.match(/<path /g) || []).length, 2);
  assert.match(lit, /profile-flame streak-flame-lit/);
  assert.equal((idle.match(/<path /g) || []).length, 1);
  assert.match(idle, /fill="#78828F"/);
  assert.doesNotMatch(idle, /class="[^"]*profile-flame/);
  assert.doesNotMatch(lit, /--m3-primary|currentColor/);
});

test('streak counter and active-day cells are independent of app accent', () => {
  const profile = readFileSync('components/ProfileView.tsx', 'utf8');
  const streak = profile.slice(profile.indexOf('{data.streak && ('), profile.indexOf('{own ? "Playlist kamu"'));
  assert.match(streak, /<StreakFlame active={data.streak.active_today}/);
  assert.match(streak, /streak-count/);
  assert.match(streak, /streak-day-lit/);
  assert.doesNotMatch(streak, /--m3-primary/);
  const css = readFileSync('app/globals.css', 'utf8');
  assert.match(css, /prefers-reduced-motion: no-preference[^\n]*profile-flame/);
  assert.match(css, /\.dark \.streak-count/);
});
