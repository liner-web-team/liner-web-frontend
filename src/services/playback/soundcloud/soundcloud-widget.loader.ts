//Динамическая загрузка официального SoundCloud Widget SDK.

import type { SoundCloudWidgetApi } from '../../../types/soundcloud-widget'

const SDK_URL = 'https://w.soundcloud.com/player/api.js'
const SDK_TIMEOUT = 15_000

type SoundCloudWindow = Window & {
  SC?: SoundCloudWidgetApi
}

let loadingPromise: Promise<SoundCloudWidgetApi> | null = null

//Получение загруженного SoundCloud SDK.
function getWidgetApi(): SoundCloudWidgetApi | undefined {
  const api = (window as SoundCloudWindow).SC

  return typeof api?.Widget === 'function' ? api : undefined
}

//Загрузка SDK с защитой от повторных запросов.
export function loadSoundCloudWidgetApi(): Promise<SoundCloudWidgetApi> {
  const existingApi = getWidgetApi()

  if (existingApi) {
    return Promise.resolve(existingApi)
  }

  if (loadingPromise) {
    return loadingPromise
  }

  loadingPromise = new Promise<SoundCloudWidgetApi>((resolve, reject) => {
    const script = document.createElement('script')

    script.src = SDK_URL
    script.async = true

    //Очистка обработчиков и таймера.
    function cleanup(): void {
      window.clearTimeout(timeout)

      script.onload = null
      script.onerror = null
    }

    //Обработка неудачной загрузки SDK.
    function fail(message: string): void {
      cleanup()
      script.remove()

      reject(new Error(message))
    }

    const timeout = window.setTimeout(() => {
      fail('SoundCloud Widget SDK loading timed out')
    }, SDK_TIMEOUT)

    script.onload = () => {
      const api = getWidgetApi()

      if (!api) {
        fail('SoundCloud Widget API is unavailable')
        return
      }

      cleanup()

      resolve(api)
    }

    script.onerror = () => {
      fail('Failed to load SoundCloud Widget SDK')
    }

    document.head.appendChild(script)
  }).catch((error: unknown) => {
    loadingPromise = null

    throw error
  })

  return loadingPromise
}