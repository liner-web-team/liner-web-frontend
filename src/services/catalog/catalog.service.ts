//Сервис поиска композиций через музыкальный каталог Liner.

import * as catalogApi from '../../api/endpoints/catalog.api'

import type { ICatalogService } from '../../interfaces/catalog-service.interface'

export const catalogService: ICatalogService = {
  searchTracks: catalogApi.searchTracks,
    //Поиск исполнителей, альбомов и плейлистов
    searchCards: catalogApi.searchCards,
}