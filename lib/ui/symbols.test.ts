import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { build } from 'esbuild';
import { mkdirSync, writeFileSync, readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
// The package publishes import-only ESM. Bundle our actual adapter for this
// CommonJS test runner instead of changing the app's module mode or test flags.
let Symbols: typeof import('../../components/icons');
before(async () => {
  const bundle = await build({ entryPoints: ['components/icons/index.ts'], bundle: true, write: false,
    platform: 'node', format: 'esm', external: ['react', 'react/jsx-runtime'], logLevel: 'silent' });
  mkdirSync('.cache', { recursive: true });
  const path = resolve('.cache/sf-symbols-unit.mjs');
  writeFileSync(path, bundle.outputFiles[0].text);
  Symbols = await import(pathToFileURL(path).href);
});

const render = (props = {}) => renderToStaticMarkup(createElement(Symbols.Heart, props));

test('named symbols render locally as theme-inheriting SVGs, decorative by default', () => {
  assert.equal(Object.keys(Symbols).length, 134);
  for (const [name, Symbol] of Object.entries(Symbols)) {
    const svg = renderToStaticMarkup(createElement(Symbol));
    assert.match(svg, /^<svg /, name);
    assert.ok(svg.includes(`data-symbol="${name}"`));
    assert.match(svg, /fill="currentColor"/);
    assert.match(svg, /aria-hidden="true"/);
    assert.match(svg, /focusable="false"/);
    assert.doesNotMatch(svg, /https?:\/\/(?!www\.w3\.org)/);
  }
});

test('monochrome, duotone and fill preserve sizing, theme classes and accessibility', () => {
  const dual = render({ variant: 'duotone', size: 19, className: 'text-[var(--m3-primary)]' });
  assert.match(dual, /data-symbol-variant="duotone"/);
  assert.match(dual, /data-symbol-source="sf-symbols-lib"/);
  assert.match(dual, /fill-opacity="0.85"/);
  assert.match(dual, /width="19"/);
  assert.match(dual, /text-\[var\(--m3-primary\)\]/);
  const mono = render({ variant: 'monochrome', 'aria-label': 'Favorit', color: '#aabbcc' });
  assert.match(mono, /aria-label="Favorit"/);
  assert.doesNotMatch(mono, /aria-hidden="true"|opacity="0.2"/);
  assert.match(mono, /style="color:#aabbcc"/);
  assert.match(render({ title: 'Favorit' }), /aria-label="Favorit"/);
  assert.match(render({ className: 'fill-current' }), /data-symbol-variant="fill"/);
  assert.match(render({ fill: 'currentColor' }), /data-symbol-variant="fill"/);
  assert.match(render({ weight: 'fill' }), /data-symbol-variant="fill"/);
  assert.match(render({ variant: 'monochrome', className: 'fill-current' }), /data-symbol-variant="monochrome"/);
  assert.match(render({ 'aria-hidden': false }), /aria-hidden="false"/);
  assert.match(render({ 'aria-labelledby': 'favorite-label' }), /aria-labelledby="favorite-label"/);
  assert.doesNotMatch(render({ 'aria-labelledby': 'favorite-label' }), /aria-hidden="true"/);
});

test('production named import excludes every unused glyph definition', async () => {
  const bundle = await build({
    stdin: { contents: "export { Heart } from './components/icons';", resolveDir: process.cwd(), loader: 'tsx' },
    bundle: true, write: false, metafile: true, treeShaking: true, minify: true,
    platform: 'browser', format: 'esm', external: ['react', 'react/jsx-runtime'],
  });
  const included = Object.values(bundle.metafile!.outputs).flatMap(output => Object.entries(output.inputs)
    .filter(([, data]) => data.bytesInOutput > 0).map(([name]) => name));
  const glyphs = included.filter(name => /sf-symbols-lib\/dist\/(?:dualtone|monochrome)\/icons\//.test(name));
  assert.equal(glyphs.length, 3, glyphs.join('\n'));
  for (const glyph of glyphs) assert.match(glyph, /\/SFHeart(?:Fill)?\.js$/);
  assert.ok(bundle.outputFiles[0].contents.length < 16000, 'one symbol must not pull in the entire icon catalogue');
});

test('UI imports only the app symbol layer; custom streak and verified artwork remain intact', () => {
  for (const base of ['components', 'app']) {
    for (const file of readdirSync(base, { recursive: true }).filter(file => /\.tsx?$/.test(String(file)))) {
      if (String(file).startsWith('icons/')) continue;
      const source = readFileSync(`${base}/${file}`, 'utf8');
      assert.doesNotMatch(source, /from ['"](?:lucide-react|@phosphor-icons\/react)/, `${base}/${file}`);
    }
  }
  assert.match(readFileSync('components/ProfileView.tsx', 'utf8'), /<StreakFlame/);
  assert.match(readFileSync('components/auth/VerifiedBadge.tsx', 'utf8'), /<svg/);
});
