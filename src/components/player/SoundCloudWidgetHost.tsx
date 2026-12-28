//Контейнер SoundCloud Widget и управление жизненным циклом Player Engine.

import { useEffect, useRef } from 'react'

import { dependencies } from '../../config/dependencies'
import { usePlayerStore } from '../../store/player.store'

export default function SoundCloudWidgetHost() {
  const hostRef = useRef<HTMLDivElement>(null)

  const connect = usePlayerStore((state) => state.connect)

  useEffect(() => {
    const host = hostRef.current

    if (!host) {
      return
    }

    const detach = dependencies.soundCloudWidgetHost.attach(host)

    const disconnect = connect()

    return () => {
      try {
        disconnect()
      } finally {
        detach()
      }
    }
  }, [connect])

  return (
    <div
      ref={hostRef}
      className="ln-soundcloud-widget"
    />
  )
}