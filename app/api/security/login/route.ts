import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { UUID, deviceLabel } from '@/lib/security/shared';
import { securityEmailConfig, sendSecurityEmail, verifiedLoginClaims } from '@/lib/server/securityLogin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 25;
const headers = {
  'Cache-Control': 'no-store',
  // Capacitor static APK uses a different origin. Bearer auth (not cookies)
  // remains mandatory; CORS does not grant database or account access.
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};
const json = (status: number, body: unknown) => NextResponse.json(body, { status, headers });
export function OPTIONS() { return new Response(null, { status: 204, headers }); }

export async function POST(request: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !serviceKey) return json(503, { error: 'Riwayat keamanan belum tersedia.' });
  const token = /^Bearer\s+(.+)$/i.exec(request.headers.get('authorization') ?? '')?.[1]?.trim();
  if (!token) return json(401, { error: 'Login diperlukan.' });
  try {
    const authOptions = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false };
    const client = createClient(url, anon, { auth: authOptions, global: { headers: { Authorization: `Bearer ${token}` } } });
    const { data, error } = await client.auth.getUser(token);
    if (error || !data.user) return json(401, { error: 'Sesi tidak valid.' });
    const claims = verifiedLoginClaims(token);
    if (!claims) return json(400, { error: 'Sesi login tidak didukung.' });
    if (Number(request.headers.get('content-length') ?? 0) > 1024) return json(413, { error: 'Request terlalu besar.' });
    const raw = await request.text();
    if (raw.length > 1024) return json(413, { error: 'Request terlalu besar.' });
    let body;
    try { body = JSON.parse(raw); } catch { return json(400, { error: 'Request tidak valid.' }); }
    if (!body || typeof body.deviceId !== 'string' || !UUID.test(body.deviceId)) return json(400, { error: 'Perangkat tidak valid.' });
    const { data: profile } = await client.from('profiles').select('is_banned').eq('id', data.user.id).maybeSingle();
    if (!profile || profile.is_banned) return json(403, { error: 'Akses ditolak.' });
    const server = createClient(url, serviceKey, { auth: authOptions });
    const config = securityEmailConfig();
    const ua = (request.headers.get('user-agent') ?? '').slice(0, 1024);
    const { data: events, error: saveError } = await server.rpc('register_security_login', {
      p_user_id: data.user.id,
      p_session_id: claims.sessionId,
      p_device_id: body.deviceId,
      p_device_label: deviceLabel(ua),
      p_logged_in_at: claims.loggedInAt,
      p_email_enabled: config.enabled && !!data.user.email && !!data.user.email_confirmed_at,
      p_daily_limit: config.dailyLimit,
      p_cooldown_hours: config.cooldownHours,
    });
    if (saveError) return json(503, { error: 'Riwayat keamanan belum dapat disimpan.' });
    const event = events?.[0];
    if (event?.email_status === 'reserved' && data.user.email) {
      // Recipient comes exclusively from getUser(), never from request JSON.
      const sent = await sendSecurityEmail({ eventId: event.id, email: data.user.email, userAgent: ua, loggedInAt: claims.loggedInAt });
      await server.rpc('complete_security_login_email', { p_event_id: event.id, p_sent: sent });
    }
    return json(200, { recorded: true });
  } catch {
    // No tokens, provider responses or email addresses in logs / client errors.
    return json(503, { error: 'Layanan keamanan sementara tidak tersedia.' });
  }
}
