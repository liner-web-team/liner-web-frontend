// Точка входа Liner Web Frontend: инициализация React и подключение маршрутизации.

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { router } from './routes/router'
import SessionBootstrap from './components/auth/SessionBootstrap'
import { useAuthStore } from './store/auth.store'
import './index.css'

//Запускает восстановление один раз до монтирования маршрутов.
void useAuthStore.getState().restoreSession()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SessionBootstrap>
      <RouterProvider router={router} />
    </SessionBootstrap>
  </StrictMode>,
)
