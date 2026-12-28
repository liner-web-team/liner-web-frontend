//Контракт сервиса музыкального каталога: список того, что он умеет.

import type {
  CardKind,
  CatalogCardsResponse,
  CatalogSearchResponse,
} from '../types/catalog-api'

export interface ICatalogService {
  //Поиск песен
  searchTracks(query: string): Promise<CatalogSearchResponse>

  //Поиск исполнителей, альбомов или плейлистов
  searchCards(query: string, kind: CardKind): Promise<CatalogCardsResponse>
}