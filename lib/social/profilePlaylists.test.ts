import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterProfilePlaylists } from './profilePlaylists';

const items = [
  { name: 'Senja', description: 'Santai sore', tracks: [1], updated_at: '2026-11-01' },
  { name: 'Acoustic', description: '', tracks: [1, 2, 3], updated_at: '2026-11-20' },
  { name: 'Pagi', description: '', tracks: [], updated_at: 'invalid' },
];
test('profile playlists search names/descriptions, ignore query casing and sort without mutating library', () => {
  assert.deepEqual(filterProfilePlaylists(items, ' SANTAI ', 'recent').map(item => item.name), ['Senja']);
  assert.deepEqual(filterProfilePlaylists(items, '', 'name').map(item => item.name), ['Acoustic', 'Pagi', 'Senja']);
  assert.deepEqual(filterProfilePlaylists(items, '', 'tracks').map(item => item.name), ['Acoustic', 'Senja', 'Pagi']);
  assert.deepEqual(filterProfilePlaylists(items, '', 'recent').map(item => item.name), ['Acoustic', 'Senja', 'Pagi']);
  assert.deepEqual(items.map(item => item.name), ['Senja', 'Acoustic', 'Pagi']);
  assert.equal(filterProfilePlaylists(items, 'missing', 'recent').length, 0);
  assert.deepEqual(filterProfilePlaylists([], '', 'recent'), []);
});
