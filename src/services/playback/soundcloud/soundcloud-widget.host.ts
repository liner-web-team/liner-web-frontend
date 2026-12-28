//Управление DOM-контейнером встроенного проигрывателя SoundCloud.

export interface SoundCloudWidgetHost {
  attach(element: HTMLElement): () => void

  getHost(): HTMLElement | null
}

export function createSoundCloudWidgetHost(): SoundCloudWidgetHost {
  let currentHost: HTMLElement | null = null
  let revision = 0

  //Регистрация контейнера проигрывателя.
  function attach(element: HTMLElement): () => void {
    const currentRevision = ++revision

    currentHost = element

    return () => {
      if (currentRevision === revision) {
        currentHost = null
      }
    }
  }

  //Получение активного контейнера проигрывателя.
  function getHost(): HTMLElement | null {
    return currentHost
  }

  return {
    attach,
    getHost,
  }
}