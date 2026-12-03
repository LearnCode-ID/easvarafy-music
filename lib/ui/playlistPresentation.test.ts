import { test } from 'node:test';
import assert from 'node:assert/strict';
import { playlistArtworkSources, playlistFileName, serializePlaylist } from './playlistPresentation';
import { drawPlaylistPoster, DEFAULT_POSTER_OPTIONS, POSTER_WIDTH, POSTER_HEIGHT } from './playlistPoster';
import type { UserPlaylist } from '../metrolist/types';
const playlist: UserPlaylist = { id: 'private-id', name: 'Perjalanan / malam', createdAt: 1, updatedAt: 2,
  tracks: Array.from({ length: 6 }, (_, i) => ({ videoId: String(i), title: `Lagu ${i}`, artist: `Artis ${i}`, artists: [], thumbnail: `https://art.test/${i}.png`, duration: 180, type: 'SONG' })) };

test('playlist mosaic respects custom artwork, uses distinct genuine covers and handles empty playlists', () => {
  assert.deepEqual(playlistArtworkSources(playlist), playlist.tracks.slice(0, 4).map(track => track.thumbnail));
  assert.deepEqual(playlistArtworkSources({ ...playlist, coverUrl: 'playlist-covers:private-reference' }), ['playlist-covers:private-reference']);
  assert.deepEqual(playlistArtworkSources({ ...playlist, tracks: [playlist.tracks[0], playlist.tracks[0]] }), [playlist.tracks[0].thumbnail]);
  assert.deepEqual(playlistArtworkSources({ ...playlist, tracks: [] }), []);
});

test('playlist JSON is portable, non-destructive and excludes ownership/storage internals', () => {
  const source = { ...playlist, coverUrl: 'playlist-covers:private-reference' };
  const snapshot = JSON.stringify(source);
  const exported = JSON.parse(serializePlaylist(source));
  assert.equal(exported.version, 1);
  assert.equal(exported.format, 'easvarafy-playlist');
  assert.equal(exported.tracks.length, 6);
  assert.equal(exported.name, playlist.name);
  assert.doesNotMatch(serializePlaylist(source), /private-id|private-reference|user_id|isPublic|createdAt/);
  assert.equal(JSON.stringify(source), snapshot);
  assert.equal(playlistFileName('../../musik saya?!', 'png'), 'musik-saya.png');
  assert.equal(playlistFileName('', 'json'), 'playlist.json');
});

test('poster renders up to four real cards at export resolution without mutating the playlist', () => {
  const labels: string[] = [];
  const ctx = new Proxy({ measureText: (s: string) => ({ width: s.length * 10 }),
    createRadialGradient: () => ({ addColorStop() {} }), fillText: (s: string) => labels.push(s) }, {
    get(target, key) { return key in target ? target[key as keyof typeof target] : () => {}; },
  });
  const canvas = { width: 0, height: 0, getContext: () => ctx } as unknown as HTMLCanvasElement;
  const before = JSON.stringify(playlist);
  drawPlaylistPoster(canvas, playlist, DEFAULT_POSTER_OPTIONS, new Map());
  assert.equal(canvas.width, POSTER_WIDTH);
  assert.equal(canvas.height, POSTER_HEIGHT);
  for (let i = 0; i < 4; i++) assert.ok(labels.includes(`Lagu ${i}`));
  assert.ok(!labels.includes('Lagu 4'));
  assert.ok(labels.includes(playlist.name));
  assert.equal(JSON.stringify(playlist), before);
  labels.length = 0;
  drawPlaylistPoster(canvas, { ...playlist, tracks: [] }, DEFAULT_POSTER_OPTIONS, new Map());
  assert.ok(labels.includes(playlist.name));
});
