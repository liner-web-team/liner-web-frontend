//Глобальное состояние поиска композиций музыкального каталога.

import { create } from 'zustand'

import { dependencies } from '../config/dependencies'
import { mapCatalogTracksToSongs } from '../mappers/catalog-track.mapper'

import type { ICatalogService } from '../interfaces/catalog-service.interface'
import type { Song } from '../types/music'

type SearchStatus = 'idle' | 'loading' | 'success' | 'error'

interface SearchState {
  query: string
  results: Song[]
  status: SearchStatus
  error: string | null

  setQuery: (query: string) => void
  search: () => Promise<void>
  reset: () => void
}

//Фабрика хранилища поиска с внедрением сервиса каталога.
export function createSearchStore(catalogService: ICatalogService) {
  let revision = 0

  return create<SearchState>((set, get) => ({
    query: '',
    results: [],
    status: 'idle',
    error: null,

    //Обновление поискового запроса.
    setQuery: (query) => {
      revision++

      set({
        query,
        results: [],
        status: query.trim() ? 'loading' : 'idle',
        error: null,
      })
    },

    //Получение композиций из музыкального каталога.
    search: async () => {
      const query = get().query.trim()
      const currentRevision = ++revision

      if (!query) {
        set({
          results: [],
          status: 'idle',
          error: null,
        })

        return
      }

      set({
        status: 'loading',
        error: null,
      })

      try {
        const response = await catalogService.searchTracks(query)

        if (currentRevision !== revision) {
          return
        }

        set({
          results: mapCatalogTracksToSongs(response.items),
          status: 'success',
        })
      } catch (error) {
        if (currentRevision !== revision) {
          return
        }

        set({
          results: [],
          status: 'error',
          error: error instanceof Error
            ? error.message
            : 'Unable to search tracks',
        })
      }
    },

    //Сброс состояния поиска.
    reset: () => {
      revision++

      set({
        query: '',
        results: [],
        status: 'idle',
        error: null,
      })
    },
  }))
}

//Создание единственного экземпляра хранилища поиска.
export const useSearchStore = createSearchStore(
  dependencies.catalogService,
)