export type ProfilePlaylistSort = 'recent' | 'name' | 'tracks';
interface ProfilePlaylistSummary { name: string; description?: string; updated_at?: string; tracks: unknown[] }
/** Copy before sorting: never reorder the provider's authoritative library state. */
export function filterProfilePlaylists<T extends ProfilePlaylistSummary>(items: T[], query: string, sort: ProfilePlaylistSort): T[] {
  const needle = query.trim().toLocaleLowerCase('id-ID');
  const timestamp = (item: T) => { const time = Date.parse(item.updated_at ?? ''); return Number.isFinite(time) ? time : 0; };
  return items.filter(item => !needle || `${item.name} ${item.description ?? ''}`.toLocaleLowerCase('id-ID').includes(needle)).sort((a, b) => {
    if (sort === 'name') return a.name.localeCompare(b.name, 'id');
    if (sort === 'tracks') return b.tracks.length - a.tracks.length || a.name.localeCompare(b.name, 'id');
    return timestamp(b) - timestamp(a) || a.name.localeCompare(b.name, 'id');
  });
}
