import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HttpError } from '../../../src/api/clients/http-error'
import type { RecordPlaybackEventRequest } from '../../../src/types/playback-api'

const mocks = vi.hoisted(() => ({
  recordEvent: vi.fn(),
  callback: { current: undefined as ((event: RecordPlaybackEventRequest) => void) | undefined },
}))
vi.mock('../../../src/services/auth/auth.service', () => ({ authService: {} }))
vi.mock('../../../src/services/catalog/catalog.service', () => ({ catalogService: {} }))
vi.mock('../../../src/services/playback/playback.service', () => ({ playbackService: { recordEvent: mocks.recordEvent } }))
vi.mock('../../../src/services/playback/soundcloud/soundcloud-widget.host', () => ({ createSoundCloudWidgetHost: () => ({ getHost: vi.fn() }) }))
vi.mock('../../../src/services/playback/playback-adapter.factory', () => ({ createPlaybackAdapterFactory: () => ({}) }))
vi.mock('../../../src/services/player/player-engine', () => ({ createPlayerEngine: (options: { onPlaybackEvent: (event: RecordPlaybackEventRequest) => void }) => {
  mocks.callback.current = options.onPlaybackEvent
  return {}
} }))

import { setPlaybackAccessTokenProvider, setPlaybackSessionProvider } from '../../../src/config/dependencies'

const event: RecordPlaybackEventRequest = {
  playbackSessionId: 'playback-1', listeningSessionId: 'listening-1',
  trackId: 'sc:123', playedDurationMs: 5000, completionRate: 0.1,
}
const unauthorized = () => new HttpError(401, 'UNAUTHORIZED', 'Expired')
//Дожидается завершения неблокирующей отправки.
const flush = () => new Promise<void>(resolve => setTimeout(resolve, 0))
//Вызывает зарегистрированный обработчик события плеера.
function send() {
  const callback = mocks.callback.current
  if (!callback) throw new Error('Playback event handler was not registered')
  callback(event)
}

describe('Playback event session refresh', () => {
  let token: string | null
  let revision: number
  const refresh = vi.fn<() => Promise<boolean>>()
  beforeEach(() => {
    token = 'old-token'
    revision = 1
    mocks.recordEvent.mockReset().mockResolvedValue(undefined)
    refresh.mockReset().mockImplementation(async () => { token = 'new-token'; return true })
    setPlaybackAccessTokenProvider(() => token)
    setPlaybackSessionProvider({ getRevision: () => revision, refresh })
  })
  it('sends successfully without refresh', async () => {
    send(); await flush()
    expect(mocks.recordEvent).toHaveBeenCalledExactlyOnceWith(event, 'old-token')
    expect(refresh).not.toHaveBeenCalled()
  })
  it('refreshes and retries after 401', async () => {
    mocks.recordEvent.mockRejectedValueOnce(unauthorized())
    send(); await flush()
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(mocks.recordEvent).toHaveBeenCalledTimes(2)
    expect(mocks.recordEvent).toHaveBeenLastCalledWith(event, 'new-token')
  })
  it('uses a token already refreshed by another request', async () => {
    mocks.recordEvent.mockImplementationOnce(async () => { token = 'new-token'; throw unauthorized() })
    send(); await flush()
    expect(refresh).not.toHaveBeenCalled()
    expect(mocks.recordEvent).toHaveBeenLastCalledWith(event, 'new-token')
    expect(mocks.recordEvent).toHaveBeenCalledTimes(2)
  })
  it('does not retry after failed refresh', async () => {
    mocks.recordEvent.mockRejectedValueOnce(unauthorized())
    refresh.mockResolvedValue(false)
    send(); await flush()
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(mocks.recordEvent).toHaveBeenCalledTimes(1)
  })
  it('does not refresh after logout during initial request', async () => {
    mocks.recordEvent.mockImplementationOnce(async () => { revision++; token = null; throw unauthorized() })
    send(); await flush()
    expect(refresh).not.toHaveBeenCalled()
    expect(mocks.recordEvent).toHaveBeenCalledTimes(1)
  })
  it('does not retry after account changes during refresh', async () => {
    mocks.recordEvent.mockRejectedValueOnce(unauthorized())
    refresh.mockImplementation(async () => { revision++; token = 'other-user-token'; return true })
    send(); await flush()
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(mocks.recordEvent).toHaveBeenCalledTimes(1)
  })
  it('does not loop on a second 401', async () => {
    mocks.recordEvent.mockRejectedValue(unauthorized())
    send(); await flush()
    expect(refresh).toHaveBeenCalledTimes(1)
    expect(mocks.recordEvent).toHaveBeenCalledTimes(2)
  })
  it('does not retry a network failure', async () => {
    mocks.recordEvent.mockRejectedValueOnce(new HttpError(null, 'NETWORK_ERROR', 'Offline'))
    send(); await flush()
    expect(refresh).not.toHaveBeenCalled()
    expect(mocks.recordEvent).toHaveBeenCalledTimes(1)
  })
  it('preserves the original event and playback session identifier', async () => {
    mocks.recordEvent.mockRejectedValueOnce(unauthorized())
    send(); await flush()
    expect(mocks.recordEvent.mock.calls[0]?.[0]).toBe(event)
    expect(mocks.recordEvent.mock.calls[1]?.[0]).toBe(event)
    expect(mocks.recordEvent).toHaveBeenCalledTimes(2)
  })
})
