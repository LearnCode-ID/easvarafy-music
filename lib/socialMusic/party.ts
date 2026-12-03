import type { Track } from "../metrolist/types";
export interface PartyRoom {
  id: string;
  host_id: string;
  title: string;
  queue: Track[];
  track_index: number;
  position_seconds: number;
  playing: boolean;
  revision: number;
  updated_at: string;
  expires_at: string;
  ended: boolean;
  server_now: string;
  receivedAt?: number;
  members: { id: string; name: string }[];
}
/** Use the server's clock snapshot, not a participant's wall clock. */
export function partyPosition(
  room: PartyRoom,
  elapsedSinceRead = room.receivedAt === undefined
    ? 0
    : Math.max(0, (performance.now() - room.receivedAt) / 1000),
): number {
  const duration = room.queue[room.track_index]?.duration || 86400;
  const advance = room.playing
    ? Math.max(
        0,
        (Date.parse(room.server_now) - Date.parse(room.updated_at)) / 1000,
      ) + Math.max(0, elapsedSinceRead)
    : 0;
  return Math.max(
    0,
    Math.min(duration, Number(room.position_seconds) + advance),
  );
}
