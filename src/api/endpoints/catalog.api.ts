//HTTP-запросы к музыкальному каталогу.

import { httpClient } from '../clients/http-client'

import type { CatalogSearchResponse } from '../../types/catalog-api'

export async function searchTracks(
  query: string,
): Promise<CatalogSearchResponse> {
  const response = await httpClient.get<CatalogSearchResponse>(
    '/catalog/search',
    {
      params: {
        q: query.trim(),
        type: 'track',
      },
    },
  )

  return response.data
}