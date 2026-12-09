import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanupPlan, applyCleanup } from "./cleanup";
import { partyPosition, type PartyRoom } from "./party";
import type { Track } from "../metrolist/types";
const song: Track = {
  videoId: "song-1",
  title: "One",
  artist: "Artist",
  artists: [],
  duration: 180,
  thumbnail: "",
  type: "SONG",
};
test("cleanup keeps an available duplicate, never equates titles, never removes without selected preview indexes", () => {
  const tracks = [
    { ...song, available: false },
    { ...song },
    { ...song, videoId: "other" },
    { ...song, videoId: "unavailable", available: false },
  ];
  const plan = cleanupPlan(tracks);
  assert.deepEqual(
    plan.map((p) => [p.index, p.reason]),
    [
      [0, "duplicate"],
      [3, "unavailable"],
    ],
  );
  assert.deepEqual(applyCleanup(tracks, plan, new Set()), tracks);
  assert.deepEqual(
    applyCleanup(tracks, plan, new Set([0, 2, 99])),
    tracks.slice(1),
  );
  assert.equal(cleanupPlan([song, { ...song, provider: "another" }]).length, 0);
});
test("party clock uses server elapsed time, not wall clock, clamps bounds and freezes paused playback", () => {
  const room = {
    queue: [song],
    track_index: 0,
    playing: true,
    position_seconds: 15,
    updated_at: "2026-11-26T00:00:00Z",
    server_now: "2026-11-26T00:00:10Z",
  } as PartyRoom;
  assert.equal(partyPosition(room), 25);
  assert.equal(partyPosition(room, 2), 27);
  assert.equal(partyPosition(room, 500), 180);
  assert.equal(partyPosition({ ...room, playing: false }, 500), 15);
  assert.equal(
    partyPosition({ ...room, server_now: "2026-11-25T00:00:00Z" }),
    15,
  );
});
