import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tabForPath, tabPath } from './tabs';
import type { NavTab } from '../metrolist/types';

test('canonical tabs round-trip including static export trailing slashes', () => {
  const routes: [NavTab, string][] = [['home', '/'], ['search', '/search'], ['charts', '/explore'], ['library', '/library'], ['listeners', '/top-listening']];
  for (const [tab, path] of routes) {
    assert.equal(tabPath(tab), path);
    assert.equal(tabForPath(path), tab);
    assert.equal(tabForPath(path === '/' ? '/' : `${path}/`), tab);
  }
});

test('other routes are not mistaken for canonical tabs', () => {
  for (const path of ['/search/other', '/library-extra', '/profile/id', '/playlist/id', '/settings']) {
    assert.equal(tabForPath(path), null);
  }
  assert.equal(tabPath('settings'), null);
  assert.equal(tabPath('profile'), null);
});
