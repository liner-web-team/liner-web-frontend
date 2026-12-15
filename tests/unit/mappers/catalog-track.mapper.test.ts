//Модульные тесты преобразования композиций музыкального каталога.

import { describe, expect, it } from 'vitest'

import {
  mapCatalogTrackToSong,
  mapCatalogTracksToSongs,
} from '../../../src/mappers/catalog-track.mapper'

import type { CatalogTrack } from '../../../src/types/catalog-api'

const track: CatalogTrack = {
  id: 'sc:2080701555',
  title: 'metallica',
  artists: [
    {
      id: 'sc_user_1023668788',
      name: 'Kai Angel & 9mice',
    },
  ],
  durationMs: 123533,
  album: {
    id: 'album-1',
    title: 'Test Album',
  },
  cover: {
    url: 'https://example.com/cover.jpg',
    width: 500,
    height: 500,
  },
  type: 'track',
}

describe('Catalog Track Mapper', () => {
  it('maps a catalog track to a song', () => {
    expect(mapCatalogTrackToSong(track)).toEqual({
      id: track.id,
      title: 'metallica',
      artist: 'Kai Angel & 9mice',
      album: 'Test Album',
      artworkUrl: 'https://example.com/cover.jpg',
      durationSec: 123.533,
      playbackTrackId: track.id,
      playCount: 0,
    })
  })

  it('joins multiple artist names', () => {
    const result = mapCatalogTrackToSong({
      ...track,
      artists: [
        { id: 'artist-1', name: 'Artist One' },
        { id: 'artist-2', name: 'Artist Two' },
      ],
    })

    expect(result.artist).toBe('Artist One, Artist Two')
  })

  it('handles missing album and cover', () => {
    const minimalTrack: CatalogTrack = {
      id: track.id,
      title: track.title,
      artists: track.artists,
      durationMs: track.durationMs,
      type: 'track',
    }

    const result = mapCatalogTrackToSong(minimalTrack)

    expect(result.album).toBe('')
    expect(result.artworkUrl).toBe('')
  })

  it('handles an empty artist list', () => {
    const result = mapCatalogTrackToSong({
      ...track,
      artists: [],
    })

    expect(result.artist).toBe('')
  })

  it('preserves the original YouTube track identifier', () => {
    const result = mapCatalogTrackToSong({
      ...track,
      id: 'B_HSa1dEL9s',
    })

    expect(result.id).toBe('B_HSa1dEL9s')
    expect(result.playbackTrackId).toBe('B_HSa1dEL9s')
  })

  it('maps multiple tracks while preserving their order', () => {
    const secondTrack: CatalogTrack = {
      ...track,
      id: 'sc:253730765',
      title: 'Creeping Death',
    }

    const result = mapCatalogTracksToSongs([
      track,
      secondTrack,
    ])

    expect(result).toEqual([
      mapCatalogTrackToSong(track),
      mapCatalogTrackToSong(secondTrack),
    ])
  })

  it('returns an empty array for empty search results', () => {
    expect(mapCatalogTracksToSongs([])).toEqual([])
  })
})