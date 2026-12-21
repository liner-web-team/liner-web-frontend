//Управляемая модель общей браузерной сессии для тестов нескольких вкладок.

import type {
  AuthSessionCoordinator,
  AuthSessionMarker,
  AuthSessionMessage,
} from '../../src/services/auth/auth-session-coordinator'

function isSameSessionMarker(a: AuthSessionMarker | null, b: AuthSessionMarker | null): boolean {
  return a !== null && b !== null && a.id === b.id && a.version === b.version
}

type Peer = {
  onMessage?: (message: AuthSessionMessage) => void
  onMarkerChange?: (marker: AuthSessionMarker | null) => void
}

export function createCoordinatorHub() {
  let marker: AuthSessionMarker | null = null
  let queue: Promise<unknown> = Promise.resolve()
  const peers = new Set<Peer>()
  let droppedSnapshotVersion: number | null = null

  //Выполняет операции последовательно, моделируя Web Locks.
  function runExclusive<T>(operation: () => Promise<T>): Promise<T> {
    const next = queue.then(operation)
    queue = next.catch(() => undefined)
    return next
  }

  //Создаёт независимый экземпляр координатора одной вкладки.
  function create(): AuthSessionCoordinator {
    const peer: Peer = {}
    peers.add(peer)

    return {
      getMarker: () => marker,

      setMarker: (next) => {
        marker = next

        for (const other of peers) {
          if (other !== peer) {
            queueMicrotask(() => other.onMarkerChange?.(marker))
          }
        }
      },

      runExclusive,

      publish: (message) => {
        if (!isSameSessionMarker(marker, message.marker)) return

        if (message.type === 'session' &&
          droppedSnapshotVersion === message.marker.version) {
          droppedSnapshotVersion = null
          return
        }

        for (const other of peers) {
          if (other !== peer) {
            queueMicrotask(() => {
              if (isSameSessionMarker(marker, message.marker)) {
                other.onMessage?.(message)
              }
            })
          }
        }
      },

      subscribe: (onMessage, onMarkerChange) => {
        peer.onMessage = onMessage
        peer.onMarkerChange = onMarkerChange
        return () => {
          delete peer.onMessage
          delete peer.onMarkerChange
        }
      },

      dispose: () => { peers.delete(peer) },
    }
  }

  return {
    create,
    getMarker: () => marker,
    dropNextSnapshot: (version: number) => {
      droppedSnapshotVersion = version
    },
  }
}
