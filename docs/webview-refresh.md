# WebView refresh handling

How the Android WebView layer keeps refreshes, resume cycles and renderer
failures feeling like a native app instead of a browser tab. No database or
data-model changes; the web app itself stays the same.

- `capacitor.config.ts` — `android.backgroundColor: '#111216'`. Capacitor
  applies it to the WebView surface (`Bridge.java`), so navigation and
  `loadUrl()` refreshes paint over the dark app background instead of flashing
  white before the page CSS takes over. The dark value matches `--m3-bg`
  (`lib/metrolist/seed.ts` defaults to `theme: 'dark'`).
- `scripts/configure-android.mjs` (`MainActivity.onCreate`) — explicit
  WebView polish: the same dark surface as a version-proof fallback,
  `OVER_SCROLL_NEVER` (no overscroll glow/bounce at scroll edges) and pinch
  zoom disabled (there is no browser chrome).
- `native/android/java/com/easvarafy/app/OfflineWebViewClient.java` —
  `onRenderProcessGone` returns `true` and recreates the activity when
  Chromium's renderer dies (memory pressure): the app refreshes itself
  instead of crashing, and `MediaPlaybackService` keeps audio running
  (recreate is not `isFinishing()`, so the service is not stopped).
  Capacitor destroys the dead WebView from its own `onDetachedFromWindow`
  hook during teardown.
- Offline/online transitions were already native: the retry screen auto-reloads
  after600ms once `NET_CAPABILITY_VALIDATED` returns (`registerNetworkCallback`).

Web-side refresh coalescing (same commit, so resume never double-syncs):

- `components/MusicProvider.tsx` — focus + online bursts are debounced
  (~500ms trailing) into one silent `reloadLibrary()`; background library
  syncs already skip `libraryLoading` entirely (see
  `library-skeleton-loading.md`), so no sync pill flashes at the top.
- `components/BlendLibrarySection.tsx`, `components/FollowingFeed.tsx` —
  `loadedRef` gates: the skeleton/indicator shows only on the first load;
  the 30-second and focus refreshes update rows in place. "Load more"
  (`offset > 0`) in the following feed keeps its loading state.

Verification: `tsc`, ESLint (0 errors), unit tests, and the browser suites
(`library-loading`, `blend-ux`, `social-music`, `home-ux`,
`notification-page`) pass. The APK itself is produced only by the manual
`Build Android APK` workflow (`build-apk.yml`), which compiles the native
sources above.
