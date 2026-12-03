import { ArtworkImage } from './ArtworkImage';
import { playlistArtworkSources } from '@/lib/ui/playlistPresentation';
import type { UserPlaylist } from '@/lib/metrolist/types';

export function PlaylistArtwork({ playlist }: { playlist: UserPlaylist }) {
  const sources = playlistArtworkSources(playlist);
  return <div className="playlist-artwork-mosaic" data-testid="playlist-cover-mosaic" data-count={sources.length} role="img" aria-label={`Cover ${playlist.name}`}>
    {(sources.length ? sources : ['']).map((source, index) => <ArtworkImage key={`${source}:${index}`} src={source} alt="" className="playlist-mosaic-tile" rounded="" sizeHint="lg" />)}
  </div>;
}
