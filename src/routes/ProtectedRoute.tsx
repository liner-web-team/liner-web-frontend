//Защита приватных маршрутов и отображение состояния завершения сессии.

import { Navigate, Outlet } from 'react-router'
import { useIsAuthenticated, useSignOut } from '../hooks/useAuth'
import { useAuthStore } from '../store/auth.store'

export default function ProtectedRoute() {
  const isAuthenticated = useIsAuthenticated()
  const isSigningOut = useAuthStore((state) => state.isSigningOut)
  const signOutError = useAuthStore((state) => state.signOutError)
  const signOut = useSignOut()
  const restoring = useAuthStore((state) => state.restoring)

  //Пока проверяется сохранённая сессия, показываем загрузку, а не страницу входа
  if (restoring && !isAuthenticated) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-bg-canvas p-6 text-center">
        <p className="text-sm font-medium text-text-primary" role="status">
          Checking your session…
        </p>
      </main>
    )
  }


  //Скрывает защищённые страницы до завершения Logout.
  if (isSigningOut) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-bg-canvas p-6 text-center">
        <p className="text-sm font-medium text-text-primary" role="status">
          Signing out…
        </p>
      </main>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  //Предлагает повторить выход, если сервер не подтвердил отзыв сессии.
  if (signOutError) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bg-canvas p-6 text-center">
        <p className="text-sm text-text-primary" role="alert">
          {signOutError}
        </p>
        <button
          type="button"
          className="rounded-lg bg-btn-primary-bg px-5 py-2 font-medium text-btn-primary-text"
          onClick={() => { void signOut() }}
        >
          Try again
        </button>
      </main>
    )
  }

  return <Outlet />
}
