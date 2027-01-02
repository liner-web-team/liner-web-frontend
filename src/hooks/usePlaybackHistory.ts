// Получает персональную историю с поддержкой пагинации.

import { useInfiniteQuery } from '@tanstack/react-query'
import { dependencies } from '../config/dependencies'
import { useAuthStore } from '../store/auth.store'
import { HttpError } from '../api/clients/http-error'

const PAGE_SIZE = 30

// Проверяет принадлежность запроса текущей пользовательской сессии.
function assertCurrentSession(
  userId: string | null,
  sessionRevision: number,
) {
  const state = useAuthStore.getState()

  if (
    !userId ||
    state.user?.id !== userId ||
    state.sessionRevision !== sessionRevision ||
    state.isSigningOut ||
    state.isRestoringSession
  ) {
    throw new HttpError(null, 'REQUEST_CANCELED', 'Session changed.')
  }
}

export function usePlaybackHistory() {
  const userId = useAuthStore((state) => state.user?.id ?? null)
  const sessionRevision = useAuthStore((state) => state.sessionRevision)
  const isRestoringSession = useAuthStore((state) => state.isRestoringSession)
  const isSigningOut = useAuthStore((state) => state.isSigningOut)

  const enabled =
    userId !== null && !isRestoringSession && !isSigningOut

  const query = useInfiniteQuery({
    queryKey: ['playback-history', userId, sessionRevision],
    enabled,
    initialPageParam: null as string | null,

    queryFn: async ({ pageParam, signal }) => {
      assertCurrentSession(userId, sessionRevision)

      const response = await dependencies.playbackHistoryService.getHistory(
        {
          limit: PAGE_SIZE,
          ...(pageParam !== null && { cursor: pageParam }),
        },
        signal,
      )

      assertCurrentSession(userId, sessionRevision)

      return response
    },

    getNextPageParam: (lastPage) =>
      lastPage.nextCursor ?? undefined,
  })

  return {
    ...query,
    items: enabled
      ? query.data?.pages.flatMap((page) => page.items) ?? []
      : [],
  }
}