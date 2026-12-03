# Verified Android content links

## Implementation

- Canonical host/package: `config/android-app-links.json` (must match the app ID and shared HTTPS origin).
- `scripts/configure-android.mjs` installs an idempotent, `autoVerify` HTTPS intent filter on MainActivity, restricted to the exact home/explore/Blend paths and `/playlist/` and `/profile/` prefixes. The custom OAuth callback filter is unchanged.
- `AppLinksBridge` handles cold launches (`getLaunchUrl`) and live intents (`appUrlOpen`), validates host/protocol/IDs, then navigates to the existing static-compatible query routes. It dismisses the old detail/player without interrupting audio or unmounting MusicProvider. RLS/privacy still applies; links do not grant access.
- The web serves `/.well-known/assetlinks.json` as static JSON with a five-minute cache and no redirect. Certificate hashes come from **build-time** `ANDROID_APP_LINKS_SHA256_FINGERPRINTS`. Missing configuration produces `[]` (trust nobody); invalid hashes fail the build. Do not call this enabled until the live association and installed APK verify.
- CI now builds a **signed release APK**, not a debug APK signed by a potentially different ephemeral key on each runner. Missing signing configuration intentionally blocks release early.

## Required operator configuration (before merge/release)

The coding session cannot manage GitHub Actions secrets (GitHub returned 403). No signing key has been created, uploaded, changed, or committed, and no real certificate fingerprint is assumed. Do not send passwords or private keys in chat.

1. Reuse the existing distribution keystore if one exists and is safely available. Back it up securely. Do not rotate a key silently. If the old APK was signed with a lost ephemeral debug key, a new stable release key cannot update that installed APK in place. Plan migration first: app-local downloads/preferences may be lost on uninstall; verified Supabase data remains in the account. Never uninstall automatically.
2. If there is no reusable key, an authorized operator creates a release keystore **outside this repository**, with `keytool -genkeypair -v -keystore /secure/path/easvarafy-release.jks -alias easvarafy -keyalg RSA -keysize 3072 -validity 10000`. Let keytool prompt for passwords; do not put them in shell history. Store this key and passwords in a secure backup for all future updates.
3. In repository Settings → Secrets and variables → Actions, set these **secrets**:
   - `ANDROID_KEYSTORE_BASE64`: base64 of that keystore (this is private key material).
   - `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
4. Obtain the **certificate** SHA-256 fingerprint using `keytool -list -v -keystore /secure/path/easvarafy-release.jks -alias easvarafy` (not the APK file's SHA-256). Set the public colon-separated hash as the Actions repository **variable** `ANDROID_APP_LINKS_SHA256_FINGERPRINTS`. Multiple trusted certificate hashes can be comma-separated for a deliberate rotation/Play App Signing; do not authorize generic Android debug keys.
5. Set the **same** `ANDROID_APP_LINKS_SHA256_FINGERPRINTS` in the Vercel production environment. Set `NEXT_PUBLIC_APP_URL=https://easvarafy-music.vercel.app`. Redeploy web because the JSON is statically generated. A custom domain requires updating the canonical config and APK intent filter, not just an environment variable.
6. Merge/deploy only after configuration. CI restores the keystore with restrictive permissions in runner temp, checks the cert against the hash variable, assembles release, publishes the existing `easvarafy-music.apk` asset name, and removes temporary signing material. The key is never part of web bundles or artifacts. Install the newly signed APK after resolving the migration concern above.

## Checks

Automated:

```sh
npm run typecheck
npx tsx --test lib/native/appLinks.test.ts
node --test tests/android-app-links.test.mjs
npm run build
npm run build:static
```

Deployment/device (not replaced by unit tests):

```sh
curl -i https://easvarafy-music.vercel.app/.well-known/assetlinks.json
adb shell pm verify-app-links --re-verify com.easvarafy.app
adb shell pm get-app-links com.easvarafy.app
adb shell am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'https://easvarafy-music.vercel.app/playlist/REAL_PLAYLIST_ID'
adb shell am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'https://easvarafy-music.vercel.app/profile/REAL_USER_UUID'
```

Expect HTTP 200 JSON, the actual cert hash, and domain status `verified`. Test both force-stopped and foreground APKs, consecutive different/repeated links, a currently open detail/player, private/not-found resources, guest login, and OAuth callback. Test a link tapped from WhatsApp/Chrome, not just explicit component launches. Without the APK, HTTPS continues to open the web. Some messaging apps use an embedded browser instead of sending an Android VIEW intent; users may need its “Open externally” action. Users who disabled supported links must enable Easvarafy in Android Settings → Apps → Easvarafy → Open by default. Do not promise every in-app browser will auto-open the APK.


## APK-first distribution (pending release)

The browser now shows an install/open landing screen on user music routes. Native
Capacitor sessions keep the music shell. Signed-in, non-banned `admin` accounts may
still use the browser for testing: choose “Masuk pengembang”, sign in, and return
to `/`. The `developer` badge role does not grant this access. API, OAuth callback,
login/recovery, admin routes, and assetlinks remain reachable as before.

No app-inventory query is performed: browsers cannot reliably tell whether this
APK is installed. Android handles verified links when they are opened externally.
The landing provides a user-initiated, package-bound HTTPS Android intent with a
same-origin fallback; a browser can still require a tap or block external opens.
A failed handoff never states that the app is absent, starts a redirect loop,
downloads automatically, or claims installation success. Desktop/iOS visitors see
the Android APK download option without attempting an Android intent.

The new native manifest adds home, explore, and valid Blend entry points. Existing
build 31 still claims only playlist/profile: build and install the newly signed APK
with the SAME keystore for home links. Do not rotate certificates or modify the
live assetlinks fingerprint. The native handler preserves only validated routes
and Blend IDs/invite codes; no API/admin/auth URL is sent into content navigation.
A Capacitor proxy must be wrapped when returned through a promise to avoid Promise
assimilation invoking its synthetic `then` method (covered by native browser fixture).

This is a distribution UX gate, NOT an anti-tamper security boundary. A browser
can spoof native bridge signals. Supabase RLS, authentication, and existing API
permissions remain authoritative; the API is not locked out, because the APK
uses it too. Public landing visitors no longer mount the music provider, player,
library sync, or notification registration. Service worker cache version is bumped
to retire the previous cached browser shell on activation.

Validation:

```sh
npm run typecheck
npm test
node --test tests/android-app-links.test.mjs
npm run test:browser:distribution
npm run build
npm run build:static
```

Browser regression uses local auth/catalogue fixtures (guest, user, developer,
banned-admin, admin, native), 320/390/1280px, public content links, no public music
requests/iframe, Android intent/fallback affordance, admin shell, and simulated
native cold/warm link navigation. It cannot prove installed-device App Links or
messaging-app browser behavior. Legacy browser tests that expect public web music
must run with appropriate native/admin fixtures for the new distribution policy;
there is no production test-mode URL, localStorage flag, or build-time bypass.
