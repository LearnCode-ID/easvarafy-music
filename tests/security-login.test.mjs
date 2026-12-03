import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const id = n => `33333333-3333-4333-8333-${String(n).padStart(12, '0')}`;

test('login security: private history, durable session/device dedup, quota/cooldown and restricted RPCs', async () => {
  const db = new PGlite();
  try {
    await db.exec(await readFile('tests/fixtures/schema.sql', 'utf8'));
    await db.exec('create role service_role nologin; grant usage on schema public to service_role');
    await db.exec(await readFile('supabase/migrations/20261128091000_login_security.sql', 'utf8'));
    await db.query('insert into profiles(id,name) values($1,\'A\'),($2,\'B\')', [A, B]);
    const as = async (role, uid = '') => {
      await db.exec('reset role');
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [uid]);
      await db.exec(`set role ${role}`);
    };
    const login = async (user, session, device, enabled = true, cap = 2, time = new Date().toISOString()) => (await db.query(
      'select * from register_security_login($1,$2,$3,$4,$5,$6,$7,24)', [user, id(session), id(device), 'Android · Chrome', time, enabled, cap]
    )).rows;
    await as('service_role');
    let rows = await login(A, 1, 1, false);
    assert.equal(rows[0].is_new_device, true);
    assert.equal(rows[0].email_status, 'skipped', 'email disabled never disables history');
    assert.equal((await login(A, 1, 2)).length, 0, 'same session + changed storage cannot send twice');
    rows = await login(A, 2, 1);
    assert.equal(rows[0].is_new_device, false, 'known device logs a new session without email');
    assert.equal(rows[0].email_status, 'skipped');
    rows = await login(A, 3, 3);
    assert.equal(rows[0].email_status, 'reserved');
    await db.query('select complete_security_login_email($1,false)', [rows[0].id]);
    assert.equal((await login(A, 4, 4))[0].email_status, 'skipped', 'failed sends still consume account cooldown');
    rows = await login(B, 5, 1);
    assert.equal(rows[0].is_new_device, true, 'device identity scoped to each account');
    assert.equal(rows[0].email_status, 'reserved');
    await db.query('select complete_security_login_email($1,true)', [rows[0].id]);
    await as('postgres');
    await db.exec("update security_login_events set email_reserved_at=now()-interval '25 hours' where email_reserved_at is not null");
    await as('service_role');
    assert.equal((await login(A, 6, 6))[0].email_status, 'skipped', 'global daily cap survives account cooldown expiry');
    assert.equal((await login(A, 7, 7, true, 100, '2020-01-01T00:00:00Z'))[0].email_status, 'skipped', 'restored old sessions not emailed');
    await as('authenticated', A);
    const own = (await db.query('select * from security_login_events')).rows;
    assert.ok(own.length > 0 && own.every(row => row.user_id === A));
    assert.equal(own.find(row => row.session_id === id(3)).email_status, 'failed');
    await assert.rejects(login(A, 8, 8), /permission denied/);
    await assert.rejects(db.exec('select * from security_email_daily_usage'), /permission denied/);
    await assert.rejects(db.exec('select * from security_login_devices'), /permission denied/);
    await assert.rejects(db.query("update security_login_events set email_status='sent'"), /permission denied/);
    await db.exec('select read_security_login_alerts()');
    assert.ok((await db.query('select read_at from security_login_events where is_new_device')).rows.every(row => row.read_at));
    await as('authenticated', B);
    assert.equal((await db.query('select read_at from security_login_events')).rows[0].read_at, null, 'cannot mark another account alerts');
    await assert.rejects(db.query('select complete_security_login_email($1,true)', [own[0].id]), /permission denied/);
    await as('anon');
    await assert.rejects(db.query('select * from security_login_events'), /permission denied/);
  } finally { await db.close(); }
});
