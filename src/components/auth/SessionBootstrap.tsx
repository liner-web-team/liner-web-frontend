//Не открывает маршруты до окончания восстановления сессии.

import type { ReactNode } from 'react'
import { useAuthStore } from '../../store/auth.store'

export default function SessionBootstrap({ children }: { children: ReactNode }) {
  const isRestoringSession = useAuthStore((state) => state.isRestoringSession)

  if (isRestoringSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-bg-canvas p-6 text-center">
        <p className="text-sm font-medium text-text-primary" role="status">
          Restoring session…
        </p>
      </main>
    )
  }

  return children
}
