# Monthly Wrapped

## Navigation and presentation
- `/wrapped` is rendered by the existing persistent music shell. The music provider and media host are never recreated by navigation.
- The default period is the **previous completed calendar month in Asia/Jakarta**, matching existing monthly analytics. The welcome offers a current-month preview as well.
- Welcome → personalised greeting → introduction → recorded minutes → distinct song count → top song → top songs → artist introduction → top artist ticket → top five artist tickets → listening character → summary.
- Stories scroll/snap **vertically**, including wheel, touch and keyboard arrows/PageUp/PageDown. Previous/next buttons provide accessible alternatives. There is no autoplay timer and no side-scrolling story carousel.
- Back/close returns Home. Current music is not replaced by a soundtrack. Play/pause, volume/mute and explicit song-play actions use the existing provider.
- Branding is Easvarafy, not Spotify. Artwork is existing track artwork (identified as such), not an invented artist portrait.

## Invitation
- Signed-in users visiting Home in days **1–7 WIB** see an invitation after 1.4 seconds in the foreground, unless the full player/detail is open.
- Local storage marks the invitation as seen per account and current month. It does not sync between devices and does not imply Supabase persistence. Blocked storage skips the interruption rather than repeatedly prompting.
- The first invitation says “Sambut Wrapped pertamamu.” Subsequent months use “bulananmu.” A Home card keeps the feature discoverable at any time.

## Data honesty and privacy
- The live Wrapped view reads existing account-scoped, consent-controlled personalization state; it adds no new listening telemetry or server credential. The optional persistent archive now has a separate private migration and snapshot RPC; see [social-music.md](social-music.md).
- Only `listen`/`complete` signals contribute. IDs group session checkpoints (`:listen`, `:long`, `:complete`); the 90-second long checkpoint extends the initial listen while completion is cumulative. Replays, selections, likes and imports do not inflate play counts.
- At month boundaries the earlier cumulative checkpoints are subtracted. Time is attributed to the month in which a checkpoint was recorded; this is not second-perfect billing.
- Minutes represent **verified checkpoint time**, not duration × lifetime play count. Legacy aggregated history is intentionally NOT assigned to the month of `lastPlayedAt`.
- Personalization currently retains a bounded number of signals (up to 600 for accounts, 180 days) and can be disabled/reset. Thus Wrapped is labelled as recorded highlights, not complete or official monthly totals. In-flight data is frozen during a viewing session to avoid reshuffling stories while music plays.
- No invented global opening counts, fan percentiles, age of music taste, release-era calculations or genre labels. Those require metadata/aggregates this app does not have. The character story uses real repeat patterns, artist diversity and the most active recorded hour instead.
- Signed-out state, unavailable cloud data and empty data have distinct screens. Account-keyed components discard snapshots and prepared share files on identity changes.

## Sharing and WhatsApp limitation
- On the active story only, a lazy Canvas module prepares a **1080×1920 PNG** before a click. This preserves browser user activation for `navigator.share({files})`.
- Native Web Share is an **OS chooser**. A website/WebView cannot silently select WhatsApp Status or publish a status. Users must choose WhatsApp and Status themselves, if available in their WhatsApp/device version.
- No `wa.me` trick, URL-only substitute, or fake “posted” success message. Cancellation is silent. Unsupported sharing gives explicit save-and-select instructions.
- A Save PNG button reuses the existing file helper: confirmed Filesystem writes to Documents/Easvarafy when supported in the shipped APK, or a browser download. No APK build or new native plugin is required. Some existing Android WebViews do not expose file sharing: in those, saving and selecting the image manually is the supported fallback.
- Cross-origin artwork uses anonymous CORS with a five-second timeout; rejected images are omitted from the exported artwork, never tainting the canvas. All text/stats still export.
- Export contains only the chosen visible story, the display name and month. No token, email, account UUID or private playlist storage references.

## Performance and tests
- No per-frame React loops or WebGL, no autoplaying video. Mobile gradients/noise are static CSS; a small transform-only desktop effect respects reduced motion/lite effects. Offscreen story contents can skip rendering.
- Snapshot math is memoized; only the visible story prepares PNG/artwork. Cancellable loaders prevent stale async updates on navigation or account changes.
- `npm test`: month/year/leap-day bounds, scope/dismissal rules, session checkpoint deduplication, boundary carryover, empty state and nonmutation.
- `npm run test:browser:wrapped`: controlled native/auth/media fixtures at 390×860 dark, 320×640 light (6× CPU), 1280×900 light; welcome dismissal/re-entry, vertical scroll and keyboard, actual PNG dimensions, file share/cancellation/unsupported fallback, ticket screens, empty/private/guest states, current-period selection and real fixture player survival. At 6× CPU advancing playback causes zero browse commits during a two-second idle story observation.
- Browser fixtures are synthetic and are NOT a live WhatsApp publication test or a guarantee that every Android handset can directly share files.
