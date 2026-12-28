/**
 * Bridge between the dashboard and your auth store (src/store/auth.store.ts).
 */
import { useAuthStore } from '../store/auth.store'

export function useIsAuthenticated(): boolean {
  return useAuthStore((s) => Boolean(s.user))
}

//Возвращает асинхронную операцию безопасного выхода.
export function useSignOut(): () => Promise<boolean> {
  return useAuthStore((s) => s.signOut)
}

export function useCurrentUser() {
  return useAuthStore((s) => s.user)
}
