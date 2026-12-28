//Контракт сервиса музыкального каталога: список того, что он умеет.

import type {
  CardKind,
  CatalogCardsResponse,
  CatalogSearchResponse,
} from '../types/catalog-api'

export interface ICatalogService {
  //Поиск песен. signal позволяет отменить запрос
  searchTracks(
    query: string,
    signal?: AbortSignal,
  ): Promise<CatalogSearchResponse>

  //Поиск исполнителей, альбомов или плейлистов
  searchCards(
    query: string,
    kind: CardKind,
    signal?: AbortSignal,
  ): Promise<CatalogCardsResponse>
}