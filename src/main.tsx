// Точка входа Liner Web Frontend: инициализация React и подключение маршрутизации.

import { StrictMode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { router } from './routes/router'
import SessionBootstrap from './components/auth/SessionBootstrap'
import { useAuthStore } from './store/auth.store'
import './index.css'

// Создаёт общий клиент серверных данных.
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
    },
  },
})

// Удаляет кеш истории предыдущей авторизованной сессии.
useAuthStore.subscribe((state, previous) => {
  if (
    state.user?.id !== previous.user?.id ||
    state.sessionRevision !== previous.sessionRevision
  ) {
    queryClient.removeQueries({
      queryKey: [
        'playback-history',
        previous.user?.id ?? null,
        previous.sessionRevision,
      ],
    })
  }
})

//Запускает восстановление один раз до монтирования маршрутов.
void useAuthStore.getState().restoreSession()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <SessionBootstrap>
      <RouterProvider router={router} />
      </SessionBootstrap>
    </QueryClientProvider>
  </StrictMode>,
)
