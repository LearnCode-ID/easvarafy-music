# Login security / Resend quota

## Release checklist

1. Apply `supabase/migrations/20261128091000_login_security.sql` to the existing Supabase project, after the existing profile migrations. No SMTP changes are required.
2. In the **Vercel server environment**, configure `SUPABASE_SERVICE_ROLE_KEY` in addition to the existing public Supabase URL/key. Never use a `NEXT_PUBLIC_` prefix or include the service-role key in APK/GitHub static-build variables.
3. Set `RESEND_API_KEY`, `SECURITY_EMAIL_FROM`, `SECURITY_LOGIN_EMAILS_ENABLED=false`, `SECURITY_EMAIL_DAILY_LIMIT=10`, `SECURITY_EMAIL_USER_COOLDOWN_HOURS=24`. The sender must be allowed by the existing Resend account/domain. Do not paste credentials into chat or commit them.
4. Deploy the backend/web build and publish a new APK static build. APKs configured with `CAPACITOR_SERVER_URL` load the deployed live web app, so they can receive the client UI through a web reload. Old bundled/offline static builds do not contain this UI; updating the APK refreshes that fallback. Static APK requests use `apiUrl()` and bearer-authenticated CORS; there is no local API server in the APK.
5. With email still disabled, test a fresh sign-in, reload, token refresh, second sign-in on the same device, and a different browser/device. Settings → account → **Keamanan login** must show new sessions, with new-device alerts only for first-seen device IDs. Restored sessions at rollout may be registered once; their original AMR authentication timestamp is retained. Old sessions (over ten minutes) do not reserve email.
6. Test two accounts: each must see/mark only its own history. Test email-disabled and unavailable-backend conditions; music and login must continue working.
7. Only after reviewing the Resend dashboard and verifying sender permissions, deliberately enable `SECURITY_LOGIN_EMAILS_ENABLED=true` and redeploy. Test one new device with an operator-controlled account, verify delivery and one reservation in the database. Turn it back off if any concern. Actual provider delivery cannot be established by mocked/local tests.

The implementation does not apply migrations, change Vercel configuration or enable security email automatically.

## Configuration

| Variable | Meaning |
| --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only RPC access, after bearer verification using Supabase `getUser(token)` |
| `RESEND_API_KEY` | Server-side Resend API key; separate from Supabase's existing SMTP transport configuration |
| `SECURITY_EMAIL_FROM` | Example literal: `Easvarafy Security <hello@easvarafy.learncode.web.id>` |
| `SECURITY_LOGIN_EMAILS_ENABLED` | Only exact `true` enables sending; default off |
| `SECURITY_EMAIL_DAILY_LIMIT` | Global security email reservation cap per **UTC** day, default 10, maximum 100; zero/malformed disables reservations |
| `SECURITY_EMAIL_USER_COOLDOWN_HOURS` | Minimum gap between account reservations, default 24, minimum 1, maximum 8760; zero/malformed fails closed to 8760 |

**This cap does not know the provider's remaining quota.** Supabase Auth SMTP, other API sends and these security alerts may all share Resend limits. A cap of ten does not guarantee an authentication-email reserve. Essential confirmation/reset emails continue through the already configured SMTP flow and are not counted or modified by this feature.

## Trust, deduplication and failure handling

- The backend verifies the exact bearer token with Supabase, then reads its signed `session_id` and AMR authentication timestamp. It never uses refreshed JWT `iat` as a new login. Tokens without a supported session/AMR shape are not recorded rather than inventing an authentication event.
- User ID and confirmed email recipient come only from the verified Supabase user. Request JSON supplies just an installation/browser storage UUID; arbitrary email, session/user identity and quota overrides are ignored. No IP address, raw user agent, token or email address is stored in history.
- Device classification is approximate browser/platform, **not fingerprinting or identity proof**. Copying/stolen sessions and manipulated client device IDs cannot be reliably detected by this system. Cleared storage or reinstall can appear new. When persistent storage is unavailable, registration is skipped rather than manufacturing endless new devices.
- The first session observed per `(user_id, session_id)` creates one history row; a first-seen `(user_id, device_id)` creates an unread in-app alert. Known devices still produce a history row on a genuinely new auth session. Existing sessions restored after rollout are an initial baseline, not proof of a login occurring at app-open time.
- Server-only SQL RPCs serialize account discovery/cooldown using a transaction advisory lock. The daily budget uses a conditional atomic row update. Uniqueness constraints and the same transaction prevent duplicate session reservations. Direct RPC execution or table mutation by authenticated/anonymous users is denied.
- A reservation is obtained **before** sending, with a stable Resend idempotency key. Failed sends, timeouts and server crashes keep their budget/cooldown reservation. No automatic send retry is performed: this conservative policy may skip an email but cannot repeatedly spend quota for the same session. A crash after reservation can leave status `reserved`; do not blindly replay/refund it.
- History/alerts commit before Resend is contacted. Provider failure does not undo them or affect authentication. Client registration is best effort, with a delayed retry and focus retry; a backend outage can mean a missed session, so this is not a complete forensic audit.
- RLS limits history reads to the account owner. Mark-read RPC updates only `auth.uid()`; history and quota mutation are server-only. UI displays up to the latest 30 recorded sessions and unread alerts among those records. They are not an authoritative active-session list or a remote logout control.
- History/devices are retained until account/profile deletion (foreign-key cascade). Operators should set an explicit retention policy before large-scale use. Global day counters contain no account identity. Do not delete device/session deduplication rows casually: that can make old sessions look new.

## Local verification

```sh
npm run typecheck
npm test
npm run test:database
npm run build
npm run build:static
```

Database tests execute the real migration in isolated PostgreSQL/PGlite with owner/nonowner/anonymous/service roles. Endpoint tests mock Auth/PostgREST/Resend to exercise verified recipients and quota failures; they send no actual email and do not touch production data. `tests/browser-login-security.mjs` checks mobile/desktop popup, read persistence and session-dedup client behavior against local fixtures, not real phone/provider behavior.
