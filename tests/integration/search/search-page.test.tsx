//Проверяет страницу поиска: вкладки, карточки и историю запросов.

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { dependencies } from '../../../src/config/dependencies'
import SearchPage from '../../../src/pages/SearchPage'
import { useSearchStore } from '../../../src/store/search.store'

const HISTORY_KEY = 'liner.search-history:guest'

//Перед каждым тестом: чистая память и ненастоящий сервер
beforeEach(() => {
  localStorage.clear()
  useSearchStore.getState().reset()
  vi.spyOn(dependencies.catalogService, 'searchTracks').mockResolvedValue({ items: [] })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

//Печатает текст в поле поиска
function type(text: string) {
  fireEvent.change(screen.getByLabelText('Search songs'), { target: { value: text } })
}

describe('SearchPage', () => {
  //Вкладка Artists просит у сервера исполнителей, нажатие ищет их песни
  it('shows artists and opens their songs', async () => {
    const searchCards = vi.spyOn(dependencies.catalogService, 'searchCards')
      .mockResolvedValue({ items: [{ id: 'a1', type: 'artist', name: 'Queen' }] })
    render(<SearchPage />)

    type('que')
    fireEvent.click(screen.getByRole('button', { name: 'Artists' }))
    fireEvent.click(await screen.findByRole('button', { name: /Queen/ }))

    expect(searchCards).toHaveBeenCalledWith('que', 'artist')
    expect(screen.getByLabelText('Search songs')).toHaveValue('Queen')
    expect(screen.getByRole('button', { name: 'Songs' })).toHaveAttribute('aria-pressed', 'true')
  })

  //Если сервер ответил ошибкой, можно попробовать ещё раз
  it('retries after an error', async () => {
    vi.spyOn(dependencies.catalogService, 'searchCards')
      .mockRejectedValueOnce(new Error('Network'))
      .mockResolvedValueOnce({ items: [{ id: 'b1', type: 'album', title: 'Greatest Hits' }] })
    render(<SearchPage />)

    type('queen')
    fireEvent.click(screen.getByRole('button', { name: 'Albums' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))

    expect(await screen.findByRole('button', { name: /Greatest Hits/ })).toBeInTheDocument()
  })

  //Запрос из истории можно повторить
  it('repeats a search from the history', () => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(['adele']))
    render(<SearchPage />)

    fireEvent.click(screen.getByRole('button', { name: 'adele' }))

    expect(screen.getByLabelText('Search songs')).toHaveValue('adele')
  })

  //Историю можно очистить
  it('clears the history', () => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(['adele']))
    render(<SearchPage />)

    fireEvent.click(screen.getByRole('button', { name: 'Clear history' }))

    expect(screen.queryByRole('button', { name: 'adele' })).not.toBeInTheDocument()
    expect(localStorage.getItem(HISTORY_KEY)).toBe('[]')
  })

  //Новый запрос сохраняется, а недописанный вариант заменяется
  it('saves a finished search', async () => {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(['que']))
    render(<SearchPage />)

    type('queen')

    await vi.waitFor(
      () => expect(localStorage.getItem(HISTORY_KEY)).toBe('["queen"]'),
      { timeout: 3000 },
    )
  })
})