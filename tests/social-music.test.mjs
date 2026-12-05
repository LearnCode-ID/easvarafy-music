import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const A = "11111111-1111-4111-8111-111111111111",
  B = "22222222-2222-4222-8222-222222222222",
  C = "33333333-3333-4333-8333-333333333333";
const track = {
  provider: "youtube",
  videoId: "song-1",
  title: "A song",
  artist: "Artist",
  artists: [],
  duration: 200,
  thumbnail: "",
  type: "SONG",
};
test("social music capabilities: private collaboration, immutable owner archives and invite-only host-controlled party", async () => {
  const db = new PGlite();
  try {
    for (const file of [
      "tests/fixtures/schema.sql",
      "supabase/migrations/20261127010000_private_profiles_streak_playlists.sql",
      "supabase/migrations/20261127020000_follows_blends.sql",
    ])
      await db.exec(await readFile(file, "utf8"));
    await db.exec(
      "create table auth.users(id uuid primary key);alter default privileges in schema public grant all on tables to anon,authenticated;alter default privileges in schema public grant execute on functions to anon,authenticated;"
    );
    for (const file of [
      "supabase/migrations/20261127040000_private_recommendations.sql",
      "supabase/migrations/20261203010000_social_music_features.sql",
      "supabase/migrations/20261204010000_party_qr_codes.sql",
    ])
      await db.exec(await readFile(file, "utf8"));
    const scalar = async (q, args = []) =>
      Object.values((await db.query(q, args)).rows[0])[0];
    const as = async (id) => {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        id || "",
      ]);
      await db.exec(`set role ${id ? "authenticated" : "anon"}`);
    };
    const rpc = (a, d = {}) =>
      scalar("select public.social_music($1,$2::jsonb)", [
        a,
        JSON.stringify(d),
      ]);
    await db.query(
      "insert into profiles(id,name) values($1,'Owner'),($2,'Friend'),($3,'Stranger')",
      [A, B, C]
    );
    await db.query("insert into auth.users values($1),($2),($3)", [A, B, C]);
    await as(A);
    await db.query(
      "insert into user_playlists(user_id,id,name,is_public,tracks) values($1,'mine','Private',false,$2::jsonb)",
      [A, JSON.stringify([track])]
    );
    await db.query(
      "update user_playlists set tracks=$2::jsonb where user_id=$1",
      [A, JSON.stringify([track, track])]
    );
    const collab = await rpc("collab_invite", { owner: A, id: "mine" });
    assert.match(collab.code, /^[a-f0-9]{64}$/);
    await as(null);
    await assert.rejects(
      rpc("collab_get", { owner: A, id: "mine" }),
      /permission denied/
    );
    await as(B);
    await assert.rejects(
      rpc("collab_get", { owner: A, id: "mine" }),
      /Bukan kolaborator/
    );
    await assert.rejects(
      rpc("collab_join", { owner: A, id: "mine", code: "bad" }),
      /Undangan tidak valid/
    );
    await rpc("collab_join", { owner: A, id: "mine", code: collab.code });
    let p = await rpc("collab_get", { owner: A, id: "mine" });
    assert.equal(p.playlist.name, "Private");
    assert.equal((await rpc("collab_list")).length, 1);
    await assert.rejects(
      rpc("collab_invite", { owner: A, id: "mine" }),
      /Hanya pemilik/
    );
    const updated = await rpc("collab_add", {
      owner: A,
      id: "mine",
      version: p.playlist.version,
      tracks: [track, { ...track, videoId: "song-2" }],
    });
    assert.equal(
      updated.tracks.length,
      3,
      "collaboration must preserve existing duplicates until an explicit cleanup"
    );
    await assert.rejects(
      rpc("collab_add", {
        owner: A,
        id: "mine",
        version: p.playlist.version,
        tracks: [track],
      }),
      /Playlist berubah/
    );
    await as(A);
    await rpc("collab_remove", { owner: A, id: "mine", member: B });
    await as(B);
    await assert.rejects(
      rpc("collab_get", { owner: A, id: "mine" }),
      /Bukan kolaborator/
    );
    await assert.rejects(
      rpc("collab_join", { owner: A, id: "mine", code: collab.code }),
      /Undangan tidak valid/
    );
    // Snapshots come from this owner's retained server signals, never from supplied events.
    await db.exec("reset role");
    const month = await scalar(
      "select to_char((now() at time zone 'Asia/Jakarta')-interval '1 month','YYYY-MM')"
    );
    const at = await scalar(
      "select extract(epoch from (($1||'-15 12:00:00 Asia/Jakarta')::timestamptz))*1000",
      [month]
    );
    const events = [
      {
        id: "session:listen",
        kind: "listen",
        track,
        seconds: 30,
        at: Number(at),
        origin: "explicit",
      },
    ];
    await db.query(
      "insert into recommendation_tastes(user_id,events) values($1,$2::jsonb)",
      [A, JSON.stringify(events)]
    );
    await as(A);
    await rpc("archive_save", { month, events: [] });
    assert.deepEqual((await rpc("archive_get", { month })).events, events);
    await assert.rejects(
      rpc("archive_save", { month: "2099-01" }),
      /Bulan belum selesai/
    );
    await db.exec("reset role");
    await db.query(
      "update recommendation_tastes set events='[]' where user_id=$1",
      [A]
    );
    await as(A);
    await rpc("archive_save", { month });
    assert.deepEqual((await rpc("archive_get", { month })).events, events);
    await as(B);
    assert.deepEqual(await rpc("archive_list"), []);
    await assert.rejects(rpc("archive_get", { month }), /tidak ditemukan/);
    await assert.rejects(rpc("archive_save", { month }), /Tidak ada aktivitas/);
    // Build month boundaries in WIB *before* adding a calendar month. Adding
    // one month to March 1's UTC representation (Feb 28) loses three days.
    await db.exec("reset role");
    const endEvents = [
      {
        ...events[0],
        id: "march-end:listen",
        at: Date.parse("2025-03-31T16:59:59Z"),
      },
      {
        ...events[0],
        id: "april:listen",
        at: Date.parse("2025-03-31T17:00:00Z"),
      },
    ];
    await db.query(
      "update recommendation_tastes set events=$2::jsonb where user_id=$1",
      [A, JSON.stringify(endEvents)]
    );
    await as(A);
    await rpc("archive_save", { month: "2025-03" });
    assert.deepEqual(
      (await rpc("archive_get", { month: "2025-03" })).events,
      [endEvents[0]],
      "last March WIB day included; April 1 excluded"
    );
    await rpc("archive_delete", { month: "2025-03" });
    // Rooms never leak hashes; only hosts can mutate the playback clock.
    await as(A);
    const room = await rpc("party_create", {
      title: "Friends",
      queue: [
        {
          ...track,
          album: { title: { bad: true } },
          injected: { secret: "not metadata" },
        },
      ],
    });
    const snapshot = await rpc("party_get", { id: room.id });
    assert.equal(snapshot.token_hash, undefined);
    assert.equal(snapshot.queue[0].injected, undefined);
    assert.equal(snapshot.queue[0].album, undefined);
    assert.equal(snapshot.members.length, 1);
    await as(C);
    await assert.rejects(
      rpc("party_get", { id: room.id }),
      /Ruang tidak tersedia/
    );
    await as(B);
    await rpc("party_join", { code: room.code });
    await rpc("party_append", {
      id: room.id,
      tracks: [{ ...track, videoId: "song-3" }],
    });
    await assert.rejects(
      rpc("party_control", {
        id: room.id,
        revision: 2,
        index: 0,
        position: 0,
        playing: true,
      }),
      /Hanya host/
    );
    await assert.rejects(rpc("party_invite", { id: room.id }), /Hanya host/);
    await as(A);
    let r = await rpc("party_get", { id: room.id });
    assert.equal(r.queue.length, 2);
    await rpc("party_control", {
      id: room.id,
      revision: r.revision,
      index: 1,
      position: 5,
      playing: true,
    });
    await assert.rejects(
      rpc("party_control", {
        id: room.id,
        revision: r.revision,
        index: 0,
        position: 0,
        playing: true,
      }),
      /Ruang berubah/
    );
    await rpc("party_kick", { id: room.id, member: B });
    await as(B);
    await assert.rejects(
      rpc("party_get", { id: room.id }),
      /Ruang tidak tersedia/
    );
    await assert.rejects(
      rpc("party_join", { code: room.code }),
      /Undangan ruang tidak berlaku/
    );
    await as(A);
    await rpc("party_leave", { id: room.id });
    assert.equal((await rpc("party_get", { id: room.id })).ended, true);
    assert.deepEqual(await rpc("party_list"), []);
    for (const table of [
      "playlist_collaborators",
      "playlist_collab_invites",
      "wrapped_archives",
      "listening_rooms",
      "listening_room_members",
    ])
      await assert.rejects(
        db.query(`select * from ${table}`),
        /permission denied/
      );
    await rpc("archive_delete", { month });
    assert.deepEqual(await rpc("archive_list"), []);
    await assert.rejects(rpc("archive_get", { month }), /tidak ditemukan/);
    await db.exec("reset role");
    await db.query(
      "update recommendation_tastes set events=$2::jsonb where user_id=$1",
      [A, JSON.stringify(events)]
    );
    await as(A);
    assert.equal(
      (await rpc("archive_save", { month, automatic: true })).saved,
      false,
      "automatic archival must respect deletions across devices"
    );
    assert.deepEqual(await rpc("archive_list"), []);
    await rpc("archive_save", { month });
    assert.equal(
      (await rpc("archive_list")).length,
      1,
      "explicit restore may re-snapshot retained events"
    );
    // Human codes never expose room existence; rate-limited denials must persist.
    const invitation = (a, d = {}) =>
      scalar("select public.party_invitation($1,$2::jsonb)", [
        a,
        JSON.stringify(d),
      ]);
    const qrRoom = await rpc("party_create", {
      title: "QR room",
      queue: [track],
    });
    const issued = await invitation("issue", { id: qrRoom.id });
    assert.match(issued.code, /^[A-F0-9]{16}$/);
    await as(null);
    await assert.rejects(
      invitation("join", { code: issued.code }),
      /permission denied/
    );
    await as(B);
    assert.ok((await invitation("issue", { id: qrRoom.id })).error);
    assert.equal(
      (await invitation("join", { code: issued.code })).id,
      qrRoom.id
    );
    await as(A);
    const rotated = await invitation("issue", { id: qrRoom.id });
    await as(B);
    assert.ok((await invitation("join", { code: issued.code })).error);
    assert.equal(
      (await invitation("join", { code: rotated.code })).id,
      qrRoom.id
    );
    await as(A);
    await rpc("party_kick", { id: qrRoom.id, member: B });
    await as(B);
    assert.ok(
      (await invitation("join", { code: rotated.code })).error,
      "kick invalidates human codes too"
    );
    await as(C);
    for (let i = 0; i < 10; i++)
      assert.match(
        (await invitation("join", { code: "0000000000000000" })).error,
        /tidak valid/
      );
    assert.match(
      (await invitation("join", { code: rotated.code })).error,
      /Terlalu banyak/
    );
    for (const table of ["listening_room_codes", "listening_code_attempts"])
      await assert.rejects(
        db.query(`select * from ${table}`),
        /permission denied/
      );
    await as(A);
    const expiring = await invitation("issue", { id: qrRoom.id });
    await db.exec("reset role");
    await db.query(
      "update listening_room_codes set expires_at=now()-interval '1 second' where room_id=$1",
      [qrRoom.id]
    );
    await as(B);
    assert.ok((await invitation("join", { code: expiring.code })).error);
    await as(A);
    await rpc("party_leave", { id: qrRoom.id });
    // Expiry, validation and account bans are server-side boundaries, not UI promises.
    await assert.rejects(
      rpc("party_create", { queue: [{ ...track, title: { html: "bad" } }] }),
      /Antrean tidak valid/
    );
    await assert.rejects(
      rpc("party_create", { queue: [{ ...track, duration: "forever" }] }),
      /Antrean tidak valid/
    );
    const expired = await rpc("party_create", { queue: [track] });
    await db.exec("reset role");
    await db.query(
      "update listening_rooms set expires_at=now()-interval '1 second' where id=$1",
      [expired.id]
    );
    await as(B);
    await assert.rejects(
      rpc("party_join", { code: expired.code }),
      /Undangan ruang tidak berlaku/
    );
    await as(A);
    await assert.rejects(
      rpc("party_append", { id: expired.id, tracks: [track] }),
      /Ruang sudah berakhir/
    );
    const bannedRoom = await rpc("party_create", { queue: [track] });
    await as(B);
    await rpc("party_join", { code: bannedRoom.code });
    await db.exec("reset role");
    await db.query("update profiles set is_banned=true where id=$1", [A]);
    await as(B);
    await assert.rejects(
      rpc("party_get", { id: bannedRoom.id }),
      /Ruang tidak tersedia/
    );
    await as(A);
    await assert.rejects(rpc("archive_list"), /akun aktif/);
  } finally {
    await db.close();
  }
});
