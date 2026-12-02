import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

test('profile role badge stays current in RPC; owner sees role, public badge respects privacy, users cannot promote themselves', async () => {
  const db = new PGlite();
  const id = '11111111-1111-4111-8111-111111111111';
  try {
    await db.exec(await readFile('tests/fixtures/schema.sql', 'utf8'));
    await db.exec(await readFile('supabase/migrations/20261127010000_private_profiles_streak_playlists.sql', 'utf8'));
    await db.query("insert into profiles(id,name,role,is_public,show_badges) values($1,'Member','user',true,true)", [id]);
    const page = async () => (await db.query('select get_profile_page($1) as page', [id])).rows[0].page;
    const as = async (uid) => {
      await db.exec('reset role');
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [uid ?? '']);
      await db.exec(`set role ${uid ? 'authenticated' : 'anon'}`);
    };
    await as(null); assert.equal((await page()).role, 'user');
    await db.exec('reset role');
    await db.query("update profiles set role='developer' where id=$1", [id]);
    await as(null); assert.equal((await page()).role, 'developer');
    await db.exec('reset role');
    await db.query('update profiles set show_badges=false where id=$1', [id]);
    await as(null); assert.equal((await page()).role, 'user');
    await as(id); assert.equal((await page()).role, 'developer');
    await assert.rejects(db.query("update profiles set role='admin' where id=$1", [id]), /row-level security/);
    await db.exec('reset role');
    await db.query("update profiles set role='user',show_badges=true where id=$1", [id]);
    await as(null); assert.equal((await page()).role, 'user');
  } finally { await db.close(); }
});
