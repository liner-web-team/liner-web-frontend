// Преобразование данных каталога во внутренние модели плеера.

import type { CatalogTrack } from '../types/catalog-api'
import type { Song } from '../types/music'
import type { PlaybackTrackSnapshot } from '../types/playback-api'

// Проверяет корректность продолжительности композиции.
function isValidDuration(durationMs: number | undefined): durationMs is number {
  return (
    typeof durationMs === 'number' &&
    Number.isFinite(durationMs) &&
    durationMs > 0
  )
}

// Формирует снимок метаданных композиции для статистики.
function mapTrackSnapshot(track: CatalogTrack): PlaybackTrackSnapshot {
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

    ...(isValidDuration(track.durationMs) && {
      durationMs: track.durationMs,
    }),

    ...(track.cover &&
      typeof track.cover.width === 'number' &&
      typeof track.cover.height === 'number' && {
        cover: {
          url: track.cover.url,
          width: track.cover.width,
          height: track.cover.height,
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

    durationSec: isValidDuration(track.durationMs)
      ? track.durationMs / 1000
      : 0,

    playbackTrackId: track.id,
    trackSnapshot: mapTrackSnapshot(track),
    playCount: 0,
  }
}

// Преобразует коллекцию композиций каталога.
export function mapCatalogTracksToSongs(tracks: CatalogTrack[]): Song[] {
  return tracks.map(mapCatalogTrackToSong)
}