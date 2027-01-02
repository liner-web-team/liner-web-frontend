//Хук: загружает исполнителей, альбомы или плейлисты по запросу.

import { useEffect, useState } from 'react'

import { dependencies } from '../config/dependencies'
import type { CardKind, CatalogCard } from '../types/catalog-api'

//Ждём 400 мс после последней буквы, чтобы не слать запрос на каждую
const SEARCH_DELAY = 400

//Последний полученный ответ. key говорит, к какому запросу он относится
type Answer = { key: string; items: CatalogCard[]; failed: boolean }

export function useCatalogCards(query: string, kind: CardKind | null) {
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [attempt, setAttempt] = useState(0)

  const text = query.trim()
  const key = `${kind}:${text}:${attempt}`

  useEffect(() => {
    //Открыты песни или поле пустое: загружать нечего
    if (!kind || !text) return

    //Пульт отмены для этого запроса
    const controller = new AbortController()
    const { signal } = controller

    const timer = window.setTimeout(async () => {
      try {
        const response = await dependencies.catalogService.searchCards(text, kind, signal)
        if (!signal.aborted) setAnswer({ key, items: response.items, failed: false })
      } catch {
        //Отменённый запрос это не ошибка, сообщение не показываем
        if (!signal.aborted) setAnswer({ key, items: [], failed: true })
      }
    }, SEARCH_DELAY)

    //React вызывает это, когда запрос или вкладка поменялись
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [key, kind, text])

  //Показываем только ответ на текущий запрос, старый не подходит
  const current = answer?.key === key ? answer : null

  return {
    items: current?.items ?? [],
    loading: !current,
    failed: current?.failed ?? false,
    //Кнопка «Try again» отправляет запрос ещё раз
    retry: () => setAttempt((n) => n + 1),
  }
}