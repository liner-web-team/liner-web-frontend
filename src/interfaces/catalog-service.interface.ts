//Контракт сервиса музыкального каталога.

import type { CatalogSearchResponse } from '../types/catalog-api'

export interface ICatalogService {
  searchTracks(query: string): Promise<CatalogSearchResponse>
}