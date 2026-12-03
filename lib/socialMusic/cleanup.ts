import type { Track } from "../metrolist/types";
export interface CleanupItem {
  index: number;
  track: Track;
  reason: "duplicate" | "unavailable";
}
export function cleanupPlan(tracks: readonly Track[]): CleanupItem[] {
  const keep = new Map<string, number>();
  tracks.forEach((track, index) => {
    const key = `${track.provider || "youtube"}:${track.videoId}`;
    const first = keep.get(key);
    if (
      first === undefined ||
      (tracks[first].available === false && track.available !== false)
    )
      keep.set(key, index);
  });
  return tracks.flatMap((track, index) => {
    const duplicate =
      keep.get(`${track.provider || "youtube"}:${track.videoId}`) !== index;
    return duplicate || track.available === false
      ? [
          {
            index,
            track,
            reason: duplicate
              ? ("duplicate" as const)
              : ("unavailable" as const),
          },
        ]
      : [];
  });
}
export function applyCleanup(
  tracks: readonly Track[],
  plan: readonly CleanupItem[],
  selected: ReadonlySet<number>,
): Track[] {
  const allowed = new Set(plan.map((item) => item.index));
  return tracks.filter((_, i) => !allowed.has(i) || !selected.has(i));
}
