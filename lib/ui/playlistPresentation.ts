import type { UserPlaylist } from '../metrolist/types';

/** Custom artwork wins; otherwise use up to four distinct, genuine song covers. */
export function playlistArtworkSources(playlist: UserPlaylist): string[] {
  if (playlist.coverUrl) return [playlist.coverUrl];
  return [...new Set(playlist.tracks.map(track => track.thumbnail).filter(Boolean))].slice(0, 4);
}

/** Portable, non-destructive export: omit account IDs, tokens and storage internals. */
export function serializePlaylist(playlist: UserPlaylist): string {
  return JSON.stringify({ format: 'easvarafy-playlist', version: 1, name: playlist.name,
    description: playlist.description || '', tags: playlist.tags || [],
    tracks: playlist.tracks.map(({ videoId, title, artist, artists, album, duration, thumbnail, provider, type }) =>
      ({ videoId, title, artist, artists, album, duration, thumbnail, provider, type })),
  }, null, 2);
}

export function playlistFileName(name: string, extension: 'png' | 'json'): string {
  const base = name.normalize('NFKC').replace(/[^\p{L}\p{N}_ -]/gu, '').trim().replace(/\s+/g, '-').slice(0, 70);
  return `${base || 'playlist'}.${extension}`;
}

export async function savePlaylistBlob(blob: Blob, filename: string): Promise<'native-documents' | 'browser-download'> {
  const { Capacitor } = await import('@capacitor/core');
  // Reuse the Filesystem plugin already shipped in the APK; no native build.
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('Filesystem')) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem');
    const permission = await Filesystem.checkPermissions();
    if (permission.publicStorage !== 'granted') {
      const requested = await Filesystem.requestPermissions();
      if (requested.publicStorage !== 'granted') throw new Error('Izin menyimpan file belum diberikan.');
    }
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('File belum dapat disiapkan.'));
      reader.onload = () => resolve(String(reader.result).split(',')[1]);
      reader.readAsDataURL(blob);
    });
    await Filesystem.writeFile({ path: `Easvarafy/${Date.now()}-${filename}`, directory: Directory.Documents, data, recursive: true });
    return 'native-documents';
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename; link.click();
  // Allow mobile browsers to consume the object URL before releasing it.
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return 'browser-download';
}
