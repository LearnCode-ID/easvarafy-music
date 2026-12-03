import { UUID, boundedInteger, deviceLabel } from '../security/shared';

/** Call only AFTER Supabase getUser(token) has verified this exact token. */
export function verifiedLoginClaims(token: string): { sessionId: string; loggedInAt: string } | null {
  try {
    const claims = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
    if (typeof claims.session_id !== 'string' || !UUID.test(claims.session_id)) return null;
    const timestamps = (Array.isArray(claims.amr) ? claims.amr : [])
      .filter((entry: { method?: string; timestamp?: number }) => entry && entry.method !== 'token_refresh' && Number.isFinite(entry.timestamp))
      .map((entry: { timestamp: number }) => entry.timestamp);
    // Never use iat: it changes on refresh. Missing AMR must not invent a login time.
    if (!timestamps.length) return null;
    const loggedInAt = new Date(Math.min(...timestamps) * 1000).toISOString();
    return { sessionId: claims.session_id, loggedInAt };
  } catch { return null; }
}

export function securityEmailConfig(env: Record<string, string | undefined> = process.env) {
  const cooldown = boundedInteger(env.SECURITY_EMAIL_USER_COOLDOWN_HOURS, 24, 8760);
  return {
    enabled: env.SECURITY_LOGIN_EMAILS_ENABLED === 'true' && !!env.RESEND_API_KEY && !!env.SECURITY_EMAIL_FROM,
    dailyLimit: boundedInteger(env.SECURITY_EMAIL_DAILY_LIMIT, 10, 100),
    cooldownHours: cooldown >= 1 ? cooldown : 8760, // Invalid cooldown fails closed, not more permissive.
  };
}

export async function sendSecurityEmail(input: { eventId: string; email: string; userAgent: string; loggedInAt: string }, fetcher: typeof fetch = fetch): Promise<boolean> {
  const label = deviceLabel(input.userAgent);
  try {
    const response = await fetcher('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(7000),
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `security-login/${input.eventId}`,
      },
      body: JSON.stringify({
        from: process.env.SECURITY_EMAIL_FROM,
        to: [input.email],
        subject: 'Login dari perangkat baru — Easvarafy',
        text: `Akun Easvarafy Anda masuk dari perangkat/browser yang belum dikenal.\n\nPerangkat (perkiraan): ${label}\nWaktu: ${input.loggedInAt} (UTC)\n\nJika ini Anda, tidak perlu tindakan. Jika bukan, buka Easvarafy secara langsung dan ubah kata sandi akun Anda. Jangan bagikan kode OTP atau kata sandi.\n\nPenyimpanan aplikasi yang dihapus atau instalasi ulang dapat terdeteksi sebagai perangkat baru.`,
      }),
    });
    return response.ok;
  } catch { return false; }
}
