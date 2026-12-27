//Хук: история поиска. Хранится в браузере, у каждого пользователя своя.

import { useCallback, useState } from 'react'

import { useCurrentUser } from './useAuth'

//Сколько последних запросов помним
const MAX_ITEMS = 8

//Читает историю из памяти браузера
function readHistory(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(saved)
      ? saved.filter((item): item is string => typeof item === 'string')
      : []
  } catch {
    //Если запись испорчена, начинаем с пустой истории
    return []
  }
}

//Записывает историю в память браузера
function writeHistory(key: string, items: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items))
  } catch {
    //Память недоступна: история просто не сохранится
  }
}

export function useSearchHistory() {
  const userId = useCurrentUser()?.id ?? 'guest'
  const key = `liner.search-history:${userId}`
  const [history, setHistory] = useState(() => readHistory(key))
  const [loadedKey, setLoadedKey] = useState(key)

  //Сменился пользователь: сразу показываем его историю, а не чужую
  if (loadedKey !== key) {
    setLoadedKey(key)
    setHistory(readHistory(key))
  }

  //Добавляет запрос в начало списка
  const add = useCallback((query: string) => {
    const text = query.trim()
    if (!text) return

    //Убираем повтор и недописанные варианты: «que» не нужен, если есть «queen»
    const rest = readHistory(key).filter(
      (item) => !text.toLowerCase().startsWith(item.toLowerCase()),
    )
    const next = [text, ...rest].slice(0, MAX_ITEMS)
    writeHistory(key, next)
    setHistory(next)
  }, [key])

  //Очищает всю историю
  const clear = useCallback(() => {
    writeHistory(key, [])
    setHistory([])
  }, [key])

  return { history, add, clear }
}