//Модульные тесты HTTP-запросов музыкального каталога.

import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios'
import { afterEach, describe, expect, it } from 'vitest'

import {
  httpClient,
  setAccessTokenProvider,
} from '../../../src/api/clients/http-client'

import { searchTracks } from '../../../src/api/endpoints/catalog.api'

import type {
  CatalogSearchResponse,
} from '../../../src/types/catalog-api'

const originalAdapter = httpClient.defaults.adapter

const catalogResponse: CatalogSearchResponse = {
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

describe('Catalog API', () => {
  afterEach(() => {
    httpClient.defaults.adapter = originalAdapter

    setAccessTokenProvider(() => null)
  })

  it('sends an authorized catalog search request', async () => {
    setAccessTokenProvider(() => 'test-token')

    const adapter: AxiosAdapter = async (config) => {
      expect(config.method).toBe('get')

      expect(config.url).toBe('/catalog/search')

      expect(config.params).toEqual({
        q: 'metallica',
        type: 'track',
      })

      expect(config.headers.get('Authorization')).toBe(
        'Bearer test-token',
      )

      return {
        data: catalogResponse,
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      }
    }

    httpClient.defaults.adapter = adapter

    const result = await searchTracks('metallica')

    expect(result).toEqual(catalogResponse)
  })

  it('trims whitespace from the search query', async () => {
    const adapter: AxiosAdapter = async (config) => {
      expect(config.params).toEqual({
        q: 'metallica',
        type: 'track',
      })

      return {
        data: catalogResponse,
        status: 200,
        statusText: 'OK',
        headers: new AxiosHeaders(),
        config,
      }
    }

    httpClient.defaults.adapter = adapter

    await searchTracks('  metallica  ')
  })

  it('returns an empty search result', async () => {
    const adapter: AxiosAdapter = async (config) => ({
      data: { items: [] },
      status: 200,
      statusText: 'OK',
      headers: new AxiosHeaders(),
      config,
    })

    httpClient.defaults.adapter = adapter

    await expect(
      searchTracks('unknown'),
    ).resolves.toEqual({
      items: [],
    })
  })

  it.each([
    {
      status: 400,
      code: 'BAD_REQUEST',
      message: 'Invalid search query',
    },
    {
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Access token is required',
    },
    {
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: 'Catalog API is unavailable',
    },
  ])('normalizes HTTP $status errors', async (error) => {
    const adapter: AxiosAdapter = async (config) => {
      throw new AxiosError(
        error.message,
        error.status >= 500
          ? 'ERR_BAD_RESPONSE'
          : 'ERR_BAD_REQUEST',
        config,
        undefined,
        {
          data: {
            statusCode: error.status,
            code: error.code,
            message: error.message,
          },
          status: error.status,
          statusText: error.message,
          headers: new AxiosHeaders(),
          config,
        },
      )
    }

    httpClient.defaults.adapter = adapter

    await expect(
      searchTracks('metallica'),
    ).rejects.toMatchObject({
      name: 'HttpError',
      statusCode: error.status,
      code: error.code,
      message: error.message,
    })
  })
})