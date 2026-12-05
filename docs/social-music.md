# Private social music features

## Deployment status and prerequisites

Implementation and isolated tests are in this branch. Apply
`supabase/migrations/20261203010000_social_music_features.sql` **after** the existing
profile/playlist, follows/Blend and private-recommendation migrations, then deploy
the matching web code. This document does not mean that production was migrated.
The client reports a missing RPC instead of claiming a successful save.
No new environment secrets, Realtime publication, service-role client key or native
plugin is required. Existing `NEXT_PUBLIC_APP_URL` must be the canonical HTTPS app
origin for invitations. No APK was built; already-installed bundled APKs do not
magically gain new routes. Native routing is prepared for a future authorized release.

## Entry points

- Home and Library: **Listening Party · NEW**, linking to `/party`.
- Owner playlist → ellipsis **bottom sheet** → **Kolaborasi** / **Rapikan playlist**.
- Library → **Playlist bersama**: accepted collaborations, separate from Blend.
- Wrapped → **Arsip** (`/wrapped?archive=1`). Saved story queries use `month=YYYY-MM`.
- `/collaborate?owner=<uuid>&id=<playlist-id>&code=<64hex>` and `/party?code=<64hex>`
  require explicit acceptance and authentication. Sharing sends `{url}` only.

## Authorization and persistence

All new tables have RLS enabled and no direct anon/authenticated grants. The
`social_music(text,jsonb)` definer RPC validates the active, non-banned account and
per-action capabilities. Account-aware client requests capture the bearer session
and reject responses after an identity change. Security is in SQL, not link secrecy
or the website's native/admin UX gate.

### Collaboration

Private membership does not publish a profile or playlist. Up to 20 collaborators
can read/add tracks; only the owner retains existing detail/remove/reorder rights.
Invites contain cryptographically random 64-hex capabilities; only SHA-256 hashes
are stored, valid for seven days. Rotation/revocation invalidates old links but
not existing members. Removing a member also invalidates outstanding invitations.
Incoming metadata is bounded and whitelisted. Adds lock the playlist and require
its expected version. Only incoming duplicates are skipped; existing duplicate
entries are **not** silently removed. Deleted playlists cascade memberships and
invites. Collaborator pages poll every 15 seconds; owner library uses the existing
30-second/focus refresh. Authorization failures clear the displayed private data.

### Monthly archives

Completed **WIB** months only. The server snapshots only that user's retained,
enabled recommendation signals, including a one-day boundary carry-in for cumulative
checkpoint subtraction. No arbitrary client events/statistics are accepted by the
archive RPC. The source signals still originate from the existing client listening
sampler; this is not independently verified streaming billing data.

On signed-in app visits with personalization enabled, the previous month is attempted
after 2.5 seconds if local signals indicate activity. There is **no background cron**
when the app is closed. A successful RPC alone writes the local confirmation marker;
failures never claim persistence. Users can explicitly retry with “Simpan bulan lalu”.
Accounts with no retained server activity receive an error, not a fabricated archive.

Snapshots are immutable until explicitly deleted; rolling retention or a subsequent
personalization reset does not alter them. Each archive is private and persists
across sessions/devices (up to 60 active months; no automatic eviction). Account
removal cascades archive deletion. An archive delete erases its event payload and
retains only a month deletion tombstone so another device's automatic attempt cannot
restore deleted data. Explicit manual save can restore only if source signals remain.
The list offers reopen, explicit confirmed deletion, and comparison of the two latest
saved months (minutes, top-artist/song changes). Highlight coverage can differ between
months: source retention is at most 600 signals / 180 days; old missing activity
cannot be reconstructed. Saving once does not prove complete monthly history.

### Listening Party

Invite-only room, 25 members, 100 queue entries, 24-hour validity. At most three
active rooms and 20 new rooms per host per day. Creating a room can clean up that
host's rooms expired for over seven days. Members append; host alone sets track,
position/play state, rotates invitation, removes members or ends the room. Removing
a member rotates the capability. Hashes are never included in room read results.
Track metadata is validated/whitelisted before reaching another participant's player.
Revision conflicts reject stale host changes; SQL row locks serialize queue changes.

Clients poll every three seconds while visible, and on focus/reconnection. The server
returns its clock snapshot; local extrapolation uses monotonic elapsed time rather
than the participant's wall clock. Following playback requires a separate click;
joining never autoplays. Local queue is replaced by the host's current track; downloads
are untouched. The follower controller is isolated from browse-level progress updates.
Host auto-advance runs while the room page is open when track duration is known.
Unknown durations need manual Next. Local player controls are not shared host controls.

**Not sample-accurate audio synchronization:** buffering, network delay, platform
autoplay restrictions and separate playback engines can cause audible differences.
A drift over three seconds is corrected on refresh. There is no guarantee of room
sync/auto-advance when this page or the host app is closed/background-throttled.
Leaving, account change, expiry, revocation, network error or navigation unmounts the
follower and pauses its current room track. A reconnect reloads state but requires
another explicit follow gesture after an error. Ending a room is confirmed; guest
leave does not end it for others. No physical multi-handset audio test is claimed.

### Cleanup

Provider-qualified IDs determine duplicates, never matching titles. Prefer one
available copy. Only explicit `available:false` metadata counts as unavailable;
network failures are **not** proof of unavailability. No extra catalogue probing.
The indexed preview preselects duplicates only, followed by a second confirmation.
Unselected entries survive. A changed source/version invalidates the preview.
The existing optimistic owner save commits first; failed saves leave local data intact.

## Verification

- `npm test`: deterministic cleanup selection and server-clock helpers, native invite
  allowlist plus existing app unit suites.
- `npm run test:database`: isolated PostgreSQL/PGlite migrations and capabilities,
  anonymous/foreign-account denial, stale versions, private archive immutability,
  deletion tombstones, input sanitation, expired invites/rooms and banned accounts.
- `npm run test:browser:social-music`: controlled auth/media/RPC fixtures at 320px
  light/reduced motion, 390px dark and 1280px light; NEW navigation, one bottom sheet,
  cleanup preview/confirmation/server-failure recovery, URL-only invites, host and
  guest party gestures/shared queue/leave, archived story reopen/confirmed deletion.
- Existing Wrapped and playlist/player browser suites remain regression coverage.

Browser fixtures prove UI behavior only; database tests prove SQL in an isolated
schema. Neither substitutes for a production migration or real-device synchronization
verification. Never dispatch the manual APK workflow for this task.

## Home / Profile hub and Dengar Bersama redesign

- `/` now starts with the user's avatar, working Wrapped/music filters, compact
  two-column music shortcuts, monthly Wrapped story cards, frequent tracks and a
  recently played shelf. These read existing playlists/likes/history; no fabricated
  plays, external account integrations or duplicate Party backend were introduced.
  Existing tall editorial covers and Top Pendengar Bulan Ini remain below them.
- Bottom navigation has Home, Search, Library, Profil. `/explore` remains accessible
  as a route. `/profile` is the personal hub, while `/profile/<UUID>` and the bundled
  `/profile?id=<UUID>` retain the existing profile, privacy editor and playlists.
- Hub shortcuts use Library `?tab=history|stats|liked|blend`. Only the root route
  consumes the legacy notification `?tab=` parameter; page-local filters survive.
- Dengar Bersama uses the existing `social_music` rooms, membership, queue and host
  controls. Create/join, room actions, members, invite and leave/end use the existing
  modal bottom-sheet component. Sharing continues to use exactly `{ url }`.

### QR and human codes

`qrcode` generates invitation QR images locally. `jsqr` reads camera frames or a
selected PNG/JPEG/WebP (10 MB max) locally. Neither sends a capability/image to an
external QR service. Camera access is gesture-only, video-only, and tracks stop on
close, unmount, page hidden, successful recognition, or late permission resolution
following close. Foreign origins/paths and malformed capabilities are rejected.
Recognition fills an invitation candidate: joining still requires confirmation and
a server-authorized RPC; playback needs a separate gesture. HTTPS and camera
permission are required. File scanning/manual entry remain available on denial.

Optional migration `20261204010000_party_qr_codes.sql` adds authenticated-only
`party_invitation(issue|join)`. Human codes contain 16 hex characters, displayed in
four groups. Only hashes are stored, valid at most two hours and bound to the
original room invite hash, so invite rotation/kick invalidates previous codes.
Both issue and join are limited to ten requests/account/minute, including invalid
code guesses (returned errors, not rollback-causing exceptions). Membership caps,
active-account and host checks remain server-side. Tables have RLS and no direct
anon/authenticated grants. Existing long-capability QR/link remains the fallback
when this optional endpoint is unavailable.

**Rollout status:** the QR code migration has been applied to the existing production
Supabase project after isolated PGlite validation; web rollout follows through the
GitHub/Vercel production pipeline. No APK build was run. The source-only Android
configuration prepares optional CAMERA
permission using Capacitor's existing runtime permission handling, without adding
microphone access or requiring camera hardware. It cannot change permissions in an
already-installed APK. Physical Android camera and multi-device audio testing are
still required; browser media/RPC fixtures are not a real-device test.

Validation for the redesign: 169 unit tests; 14 SQL/configuration tests; TypeScript,
web production build and ESLint (zero errors, 13 existing image warnings). Controlled
browser suites at 320/light/reduced-motion, 390/dark and 1280/light cover Home/Profile,
local image QR decode, rejected/late camera permission cleanup, explicit join,
code rotation, missing-migration fallback, guest controls, queue, leave/end, cleanup
and archives. Existing playlist/player and Wrapped browser regression suites pass.
