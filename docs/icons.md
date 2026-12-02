# Easvarafy symbols — SF Symbols React integration

## Package and release caveat

The UI uses `sf-symbols-lib@2.0.1`, an **unofficial** React wrapper of exported
Apple SF Symbols. It replaces the previous Phosphor approximation. This is not
Apple's official React SDK and is not an endorsement or grant of glyph rights.

- Package: https://www.npmjs.com/package/sf-symbols-lib
- Repository: https://github.com/phranck/sf-symbols-lib
- Apple documentation and usage terms: https://developer.apple.com/sf-symbols/

The package README says its included Apple-copyrighted symbols are provided
solely for reference and learning purposes. Its MIT license covers the wrapper;
it must **not** be treated as automatically authorizing use of Apple's artwork
on Android or the web. Confirm appropriate glyph usage rights before a public
release of this integration. A user-authorized deployment does not establish
glyph usage rights. This SVG integration does not require an APK build.
The wrapper's license is retained at `/licenses/sf-symbols-lib.txt`.

## Named imports

```tsx
import { Heart, Wifi, Play } from '@/components/icons';

<Heart variant="duotone" className="h-6 w-6 text-[var(--m3-primary)]" />
<Wifi variant="monochrome" size={24} />
<Play variant="fill" size={24} />
```

`components/icons/index.ts` maps the existing app's semantic names to individually
imported SF components, e.g. Heart -> SFHeart, Share2 -> SFSquareAndArrowUp,
ListMusic -> SFMusicNoteList, Home -> SFHouse. Existing screens need no further
import changes.

- `variant`: `monochrome`, `duotone`, or `fill`. The app's `duotone` spelling maps
  to the package's `dualtone` entry point. These are the upstream renderings;
  not every symbol has a distinct secondary layer.
- `fill` selects the real `.fill` symbol when available. Symbols without a fill
  counterpart retain their standard glyph, not an artificially filled outline.
- Color inherits `currentColor` and existing theme classes; explicit `color` works.
- Size, CSS dimensions, refs, events, aria labels, original viewBoxes and SVG
  aspect ratios are preserved. MoreVertical rotates the SF ellipsis 90 degrees.
- Legacy `strokeWidth` is deliberately not applied to filled SF paths; doing so
  would distort their geometry. SF glyphs have fixed artwork weights. `weight`
  is accepted for compatibility; only `fill`/`duotone` select variant artwork.
- Icons are decorative (`aria-hidden`) by default: retain labels on buttons.
  Standalone meaningful icons can use `aria-label`, `aria-labelledby`, `alt` or `title`.
- Brand-only controls such as Instagram use a generic camera symbol because SF
  Symbols has no Instagram trademark glyph; the action's text label is preserved.
- The bespoke fire streak and role-verification badge SVGs remain unchanged.

## Bundle behavior and Next.js

The adapter is a client component because upstream uses a React context. It is
still server-prerendered by Next.js. No provider or native Kotlin code is needed.
Imports point at individual `sf-symbols-lib/{variant}/SFName` modules, not the
7,007-entry barrel. Pure adapter initializers let bundlers remove unused names.

The bundle test verifies that a single Heart import retains only the three
required Heart modules (mono, dualtone and fill), no other symbol. This is
per-symbol, not per-variant tree shaking and not a zero-byte-cost claim. Avoid
runtime namespace imports or all-symbol lookup tables in production.

## Tests

`lib/ui/symbols.test.ts` verifies all 134 semantic exports, named and decorative
accessibility, themes/sizing/variants and bundle pruning. Its temporary ESM
bundle is test-only: the upstream package has import-only exports whereas the
repository's TypeScript test runner otherwise resolves CommonJS. Generated test
files live in ignored `.cache/`, never in app source or Git.
