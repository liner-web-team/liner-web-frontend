//Преобразование композиции Catalog API во внутреннюю модель Song.

import type { CatalogTrack } from '../types/catalog-api'
import type { Song } from '../types/music'

export function mapCatalogTrackToSong(track: CatalogTrack): Song {
  return {
    id: track.id,
    title: track.title,
    artist: track.artists.map((artist) => artist.name).join(', '),
    album: track.album?.title ?? '',
    artworkUrl: track.cover?.url ?? '',
    durationSec: track.durationMs / 1000,
    playbackTrackId: track.id,
    playCount: 0,
  }
}

export function mapCatalogTracksToSongs(
  tracks: CatalogTrack[],
): Song[] {
  return tracks.map(mapCatalogTrackToSong)
}