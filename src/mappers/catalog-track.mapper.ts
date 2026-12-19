// Преобразование композиции Catalog API во внутреннюю модель Song.

import type { CatalogTrack } from '../types/catalog-api'
import type { Song } from '../types/music'
import type { PlaybackTrackSnapshot } from '../types/playback-api'

// Формирует снимок метаданных композиции для истории прослушивания.
function mapTrackSnapshot(
  track: CatalogTrack,
): PlaybackTrackSnapshot {
  const cover = track.cover

  return {
    id: track.id,
    title: track.title,
    artists: track.artists.map((artist) => ({
      ...(artist.id && { id: artist.id }),
      name: artist.name,
    })),
    ...(track.album && {
      album: {
        id: track.album.id,
        title: track.album.title,
      },
    }),
    ...(track.durationMs > 0 && {
      durationMs: track.durationMs,
    }),
    ...(cover &&
      typeof cover.width === 'number' &&
      typeof cover.height === 'number' && {
        cover: {
          url: cover.url,
          width: cover.width,
          height: cover.height,
        },
      }),
    ...(track.explicit !== undefined && {
      explicit: track.explicit,
    }),
  }
}

// Преобразует композицию каталога во внутреннюю модель плеера.
export function mapCatalogTrackToSong(track: CatalogTrack): Song {
  return {
    id: track.id,
    title: track.title,
    artist: track.artists.map((artist) => artist.name).join(', '),
    album: track.album?.title ?? '',
    artworkUrl: track.cover?.url ?? '',
    durationSec: track.durationMs / 1000,
    playbackTrackId: track.id,
    trackSnapshot: mapTrackSnapshot(track),
    playCount: 0,
  }
}

// Преобразует список композиций с сохранением их порядка.
export function mapCatalogTracksToSongs(
  tracks: CatalogTrack[],
): Song[] {
  return tracks.map(mapCatalogTrackToSong)
}