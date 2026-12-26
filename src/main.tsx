// Точка входа Liner Web Frontend: инициализация React и подключение маршрутизации.

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { router } from './routes/router'
import { useAuthStore } from './store/auth.store'
import './index.css'

//Срабатывает один раз при запуске: возвращает пользователя после перезагрузки
void useAuthStore.getState().restoreSession()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
