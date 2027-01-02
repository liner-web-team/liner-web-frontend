//Глобальное состояние поиска композиций музыкального каталога.

import { create } from 'zustand'

import { dependencies } from '../config/dependencies'
import { mapCatalogTracksToSongs } from '../mappers/catalog-track.mapper'
import { useAuthStore } from './auth.store'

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
  cancel: () => void
  reset: () => void
}

//Фабрика хранилища поиска с внедрением сервиса каталога.
export function createSearchStore(catalogService: ICatalogService) {
  //Пульт отмены последнего запроса. null: запросов ещё не было
  let controller: AbortController | null = null

  return create<SearchState>((set, get) => ({
    query: '',
    results: [],
    status: 'idle',
    error: null,

    //Обновление поискового запроса.
    setQuery: (query) => {
      //Текст изменился: старый запрос больше не нужен
      controller?.abort()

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

      //Останавливаем прошлый запрос и берём новый пульт для этого
      controller?.abort()
      controller = new AbortController()
      const { signal } = controller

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
        const response = await catalogService.searchTracks(query, signal)

        if (signal.aborted) {
          return
        }

        //Песни из SoundCloud (id начинается с «sc:») можно слушать, ставим их первыми
        const songs = mapCatalogTracksToSongs(response.items)
        const isPlayable = (song: Song) => song.id.startsWith('sc:')

        set({
          results: [
            ...songs.filter(isPlayable),
            ...songs.filter((song) => !isPlayable(song)),
          ],
          status: 'success',
        })
      } catch (error) {
        //Отменённый запрос это не ошибка, сообщение не показываем
        if (signal.aborted) {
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
    //Останавливает запрос, но текст в поле и статус не меняет
    cancel: () => {
      controller?.abort()
    },

    //Сброс состояния поиска.
    reset: () => {
      controller?.abort()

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

//Сменился пользователь: очищаем поиск, чтобы он не достался другому аккаунту
useAuthStore.subscribe((state, previous) => {
  if (state.user?.id !== previous.user?.id) {
    useSearchStore.getState().reset()
  }
})