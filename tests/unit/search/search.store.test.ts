//Модульные тесты глобального состояния поиска композиций.

import { describe, expect, it, vi } from 'vitest'

import { createSearchStore } from '../../../src/store/search.store'

import type {
  CatalogSearchResponse,
} from '../../../src/types/catalog-api'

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

//Подготовка хранилища с тестовым сервисом каталога.
function createTestStore() {
  const catalogService = {
    searchTracks: vi.fn<
    (query: string, signal?: AbortSignal) => Promise<CatalogSearchResponse>
    >().mockResolvedValue(response),
    //Второй метод сервиса: здесь не используется, но контракт его требует
    searchCards: vi.fn(),
  }

  const store = createSearchStore(catalogService)

  return { store, catalogService }
}

describe('Search Store', () => {
  it('has the correct initial state', () => {
    const { store } = createTestStore()

    expect(store.getState()).toMatchObject({
      query: '',
      results: [],
      status: 'idle',
      error: null,
    })
  })

  it('updates the search query', () => {
    const { store } = createTestStore()

    store.getState().setQuery('metallica')

    expect(store.getState()).toMatchObject({
      query: 'metallica',
      status: 'loading',
      results: [],
      error: null,
    })
  })

  it('does not search for an empty query', async () => {
    const { store, catalogService } = createTestStore()

    store.getState().setQuery('   ')

    await store.getState().search()

    expect(catalogService.searchTracks)
      .not.toHaveBeenCalled()

    expect(store.getState().status).toBe('idle')
  })

  it('loads and maps catalog search results', async () => {
    const { store, catalogService } = createTestStore()

    store.getState().setQuery('  metallica  ')

    await store.getState().search()

    expect(catalogService.searchTracks)
    .toHaveBeenCalledWith('metallica', expect.any(AbortSignal))

    expect(store.getState()).toMatchObject({
      status: 'success',
      error: null,
      results: [
        {
          id: 'sc:2080701555',
          title: 'metallica',
          artist: 'Kai Angel & 9mice',
          durationSec: 123.533,
          playbackTrackId: 'sc:2080701555',
        },
      ],
    })
  })

  it('handles empty search results', async () => {
    const { store, catalogService } = createTestStore()

    catalogService.searchTracks.mockResolvedValueOnce({
      items: [],
    })

    store.getState().setQuery('unknown')

    await store.getState().search()

    expect(store.getState()).toMatchObject({
      status: 'success',
      results: [],
      error: null,
    })
  })

  it('handles catalog service errors', async () => {
    const { store, catalogService } = createTestStore()

    catalogService.searchTracks.mockRejectedValueOnce(
      new Error('Catalog API is unavailable'),
    )

    store.getState().setQuery('metallica')

    await store.getState().search()

    expect(store.getState()).toMatchObject({
      status: 'error',
      results: [],
      error: 'Catalog API is unavailable',
    })
  })

  it('ignores outdated search responses', async () => {
    const { store, catalogService } = createTestStore()

    let resolveFirst!: (
      value: CatalogSearchResponse,
    ) => void

    const firstResponse = new Promise<CatalogSearchResponse>(
      (resolve) => {
        resolveFirst = resolve
      },
    )

    catalogService.searchTracks
      .mockReturnValueOnce(firstResponse)
      .mockResolvedValueOnce({ items: [] })

    store.getState().setQuery('metallica')

    const firstSearch = store.getState().search()

    store.getState().setQuery('queen')

    await store.getState().search()

    resolveFirst(response)

    await firstSearch

    expect(store.getState()).toMatchObject({
      query: 'queen',
      status: 'success',
      results: [],
      error: null,
    })
  })

  it('ignores errors from outdated requests', async () => {
    const { store, catalogService } = createTestStore()

    let rejectFirst!: (error: Error) => void

    const firstResponse = new Promise<CatalogSearchResponse>(
      (_, reject) => {
        rejectFirst = reject
      },
    )

    catalogService.searchTracks
      .mockReturnValueOnce(firstResponse)
      .mockResolvedValueOnce(response)

    store.getState().setQuery('queen')

    const firstSearch = store.getState().search()

    store.getState().setQuery('metallica')

    await store.getState().search()

    rejectFirst(new Error('Outdated request failed'))

    await firstSearch

    expect(store.getState()).toMatchObject({
      query: 'metallica',
      status: 'success',
      error: null,
    })

    expect(store.getState().results).toHaveLength(1)
  })


    //Новый текст отменяет старый запрос, а не просто прячет его ответ
    it('cancels the previous request when the query changes', () => {
      const { store, catalogService } = createTestStore()
      const signals: AbortSignal[] = []
  
      //Сервер, который никогда не отвечает: запрос висит, пока его не отменят
      catalogService.searchTracks.mockImplementation((_query, signal) => {
        if (signal) signals.push(signal)
        return new Promise(() => {})
      })
  
      store.getState().setQuery('metallica')
      void store.getState().search()
      expect(signals[0].aborted).toBe(false)
  
      store.getState().setQuery('queen')
      expect(signals[0].aborted).toBe(true)
  
      void store.getState().search()
      expect(signals[1].aborted).toBe(false)
  
      store.getState().reset()
      expect(signals[1].aborted).toBe(true)
    })
  

  it('resets the search state', async () => {
    const { store } = createTestStore()

    store.getState().setQuery('metallica')

    await store.getState().search()

    store.getState().reset()

    expect(store.getState()).toMatchObject({
      query: '',
      results: [],
      status: 'idle',
      error: null,
    })
  })

  it('ignores pending responses after reset', async () => {
    const { store, catalogService } = createTestStore()

    let resolveSearch!: (
      value: CatalogSearchResponse,
    ) => void

    const pendingResponse = new Promise<CatalogSearchResponse>(
      (resolve) => {
        resolveSearch = resolve
      },
    )

    catalogService.searchTracks
      .mockReturnValueOnce(pendingResponse)

    store.getState().setQuery('metallica')

    const searching = store.getState().search()

    store.getState().reset()

    resolveSearch(response)

    await searching

    expect(store.getState()).toMatchObject({
      query: '',
      results: [],
      status: 'idle',
      error: null,
    })
  })
})