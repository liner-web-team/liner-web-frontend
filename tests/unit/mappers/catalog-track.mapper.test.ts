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
      trackSnapshot: {
        id: track.id,
        title: track.title,
        artists: track.artists,
        album: track.album,
        durationMs: track.durationMs,
        cover: track.cover,
      },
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
      durationMs: 123533,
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

  it('preserves separate artists in the snapshot', () => {
    const artists = [{ id: 'a', name: 'One' }, { id: 'b', name: 'Two' }]
    expect(mapCatalogTrackToSong({ ...track, artists }).trackSnapshot?.artists)
      .toEqual(artists)
  })

  it('preserves explicit false', () => {
    expect(mapCatalogTrackToSong({ ...track, explicit: false }).trackSnapshot?.explicit)
      .toBe(false)
  })

  it('omits a cover without dimensions but preserves artwork', () => {
    const result = mapCatalogTrackToSong({ ...track, cover: { url: 'https://example.com/art.jpg' } })
    expect(result.trackSnapshot).not.toHaveProperty('cover')
    expect(result.artworkUrl).toBe('https://example.com/art.jpg')
  })

  it('omits an unknown duration from the snapshot', () => {
    expect(mapCatalogTrackToSong({ ...track, durationMs: 0 }).trackSnapshot)
      .not.toHaveProperty('durationMs')
  })

  it('creates independent snapshot metadata', () => {
    const result = mapCatalogTrackToSong(track)
    expect(result.trackSnapshot?.artists === track.artists).toBe(false)
    expect(result.trackSnapshot?.artists[0] === track.artists[0]).toBe(false)
    expect(result.trackSnapshot?.album === track.album).toBe(false)
    expect(result.trackSnapshot?.cover === track.cover).toBe(false)
  })
  // Проверяет отсутствие продолжительности в транспортном контракте.
  it('handles a missing duration', () => {
    const minimalTrack: CatalogTrack = {
      id: track.id,
      title: track.title,
      artists: track.artists,
      type: 'track',
    }

    const result = mapCatalogTrackToSong(minimalTrack)
    expect(result.durationSec).toBe(0)
    expect(result.trackSnapshot).not.toHaveProperty('durationMs')
  })

  // Проверяет некорректные значения продолжительности.
  it.each([0, -1000, NaN, Infinity, -Infinity])(
    'handles invalid duration %s',
    (durationMs) => {
      const result = mapCatalogTrackToSong({ ...track, durationMs })
      expect(result.durationSec).toBe(0)
      expect(result.trackSnapshot).not.toHaveProperty('durationMs')
    },
  )

  // Сохраняет имя исполнителя без фиктивного идентификатора.
  it('preserves an artist without an identifier', () => {
    const result = mapCatalogTrackToSong({
      ...track,
      artists: [{ name: 'Unknown ID' }, { id: 'artist-2', name: 'Second' }],
    })

    expect(result.artist).toBe('Unknown ID, Second')
    expect(result.trackSnapshot?.artists).toEqual([
      { name: 'Unknown ID' },
      { id: 'artist-2', name: 'Second' },
    ])
  })

})
