//HTTP-запросы к музыкальному каталогу.

import { httpClient } from '../clients/http-client'

import type {
  CardKind,
  CatalogCardsResponse,
  CatalogSearchResponse,
} from '../../types/catalog-api'

//Ищет песни. signal: «кнопка отмены», через неё запрос можно остановить
export async function searchTracks(
  query: string,
  signal?: AbortSignal,
): Promise<CatalogSearchResponse> {
  const response = await httpClient.get<CatalogSearchResponse>(
    '/catalog/search',
    {
      params: {
        q: query.trim(),
        type: 'track',
      },
      signal,
    },
  )

  return response.data
}

//Ищет исполнителей, альбомы или плейлисты: что именно, говорит kind
export async function searchCards(
  query: string,
  kind: CardKind,
  signal?: AbortSignal,
): Promise<CatalogCardsResponse> {
  const response = await httpClient.get<CatalogCardsResponse>(
    '/catalog/search',
    {
      params: {
        q: query.trim(),
        type: kind,
      },
      signal,
    },
  )

  return response.data
}