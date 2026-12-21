//Модульные тесты сервиса музыкального каталога.

import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as catalogApi from '../../../src/api/endpoints/catalog.api'

import { catalogService } from '../../../src/services/catalog/catalog.service'

import type {
  CatalogSearchResponse,
} from '../../../src/types/catalog-api'

vi.mock('../../../src/api/endpoints/catalog.api')

const response: CatalogSearchResponse = {
  items: [
    {
      id: 'sc:2080701555',
      title: 'metallica',
      artists: [
        {
          id: 'sc_user_1023668788',
          name: 'Kai Angel & 9mice',
        },
      ],
      durationMs: 123533,
      type: 'track',
    },
  ],
}

describe('Catalog Service', () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  it('returns tracks from the catalog API', async () => {
    vi.mocked(catalogApi.searchTracks)
      .mockResolvedValue(response)

    const result = await catalogService.searchTracks('metallica')

    expect(catalogApi.searchTracks)
      .toHaveBeenCalledWith('metallica')

    expect(result).toEqual(response)
  })

  it('returns an empty search result', async () => {
    vi.mocked(catalogApi.searchTracks)
      .mockResolvedValue({ items: [] })

    const result = await catalogService.searchTracks('unknown')

    expect(result).toEqual({ items: [] })
  })

  it('propagates catalog API errors', async () => {
    const error = new Error('Catalog API is unavailable')

    vi.mocked(catalogApi.searchTracks)
      .mockRejectedValue(error)

    await expect(
      catalogService.searchTracks('metallica'),
    ).rejects.toBe(error)
  })
})