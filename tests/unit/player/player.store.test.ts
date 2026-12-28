//Модульные тесты глобального хранилища состояния плеера.

import { describe, expect, it, vi } from 'vitest'

import { createPlayerStore } from '../../../src/store/player.store'

import type {
    IPlayerEngine,
    PlayerStateListener,
} from '../../../src/interfaces/player-engine.interface'

import type { PlayerState } from '../../../src/types/player-state'

//Подготовка тестового механизма воспроизведения.
function createTestEngine() {
    let state: PlayerState = {
        trackId: null,
        status: 'idle',
        position: 0,
        duration: 0,
        volume: 1,
        error: null,
    }

    const listeners = new Set<PlayerStateListener>()

    const unsubscribe = vi.fn()

    const engine = {
        getState: vi.fn<IPlayerEngine['getState']>(() => state),

        load: vi.fn<IPlayerEngine['load']>()
            .mockResolvedValue(undefined),

        play: vi.fn<IPlayerEngine['play']>()
            .mockResolvedValue(undefined),

        pause: vi.fn<IPlayerEngine['pause']>(),
        reset: vi.fn<IPlayerEngine['reset']>(),

        seek: vi.fn<IPlayerEngine['seek']>(),

        setVolume: vi.fn<IPlayerEngine['setVolume']>(),

        subscribe: vi.fn<IPlayerEngine['subscribe']>((listener) => {
            listeners.add(listener)

            return () => {
                listeners.delete(listener)
                unsubscribe()
            }
        }),

        dispose: vi.fn<IPlayerEngine['dispose']>(() => {
            state = {
                trackId: null,
                status: 'idle',
                position: 0,
                duration: 0,
                volume: state.volume,
                error: null,
            }

            listeners.forEach((listener) => listener(state))

            listeners.clear()
        }),
    }

    //Имитация изменения состояния механизма воспроизведения.
    function updateState(patch: Partial<PlayerState>): void {
        state = { ...state, ...patch }

        listeners.forEach((listener) => listener(state))
    }

    return {
        engine,
        updateState,
        unsubscribe,
    }
}

describe('Player Store', () => {
    it('uses the initial state of the player engine', () => {
        const { engine } = createTestEngine()

        const store = createPlayerStore(engine)

        expect(store.getState().playback).toEqual(
            engine.getState(),
        )
    })

    it('synchronizes state when connected', () => {
        const { engine, updateState } = createTestEngine()

        const store = createPlayerStore(engine)

        updateState({
            volume: 0.5,
        })

        const disconnect = store.getState().connect()

        expect(store.getState().playback.volume).toBe(0.5)

        disconnect()
    })

    it('receives playback state updates from the engine', () => {
        const { engine, updateState } = createTestEngine()

        const store = createPlayerStore(engine)

        const disconnect = store.getState().connect()

        updateState({
            trackId: 'sc:2080701555',
            status: 'playing',
            position: 45,
            duration: 123.533,
        })

        expect(store.getState().playback).toMatchObject({
            trackId: 'sc:2080701555',
            status: 'playing',
            position: 45,
            duration: 123.533,
        })

        disconnect()
    })

    it('delegates track loading to the engine', async () => {
        const { engine } = createTestEngine()

        const store = createPlayerStore(engine)

        await store.getState().load('sc:2080701555')

        expect(engine.load).toHaveBeenCalledWith(
            'sc:2080701555',
        )
    })

    it('delegates playback controls to the engine', async () => {
        const { engine } = createTestEngine()

        const store = createPlayerStore(engine)

        await store.getState().play()

        store.getState().pause()
        store.getState().seek(45)
        store.getState().setVolume(0.5)

        expect(engine.play).toHaveBeenCalledOnce()
        expect(engine.pause).toHaveBeenCalledOnce()
        expect(engine.seek).toHaveBeenCalledWith(45)
        expect(engine.setVolume).toHaveBeenCalledWith(0.5)
    })

    it('propagates playback errors', async () => {
        const { engine } = createTestEngine()

        const store = createPlayerStore(engine)

        const error = new Error('Playback failed')

        engine.load.mockRejectedValueOnce(error)

        await expect(
            store.getState().load('sc:2080701555'),
        ).rejects.toBe(error)
    })

    it('unsubscribes and disposes the engine on disconnect', () => {
        const {
            engine,
            updateState,
            unsubscribe,
        } = createTestEngine()

        const store = createPlayerStore(engine)

        const disconnect = store.getState().connect()

        updateState({
            trackId: 'sc:2080701555',
            status: 'playing',
            volume: 0.4,
        })

        disconnect()

        expect(unsubscribe).toHaveBeenCalledOnce()
        expect(engine.dispose).toHaveBeenCalledOnce()

        expect(store.getState().playback).toMatchObject({
            trackId: null,
            status: 'idle',
            volume: 0.4,
        })

        updateState({ status: 'playing' })

        expect(store.getState().playback.status).toBe('idle')
    })

    it('supports reconnecting after disconnect', () => {
        const { engine, updateState } = createTestEngine()

        const store = createPlayerStore(engine)

        const firstDisconnect = store.getState().connect()

        firstDisconnect()

        const secondDisconnect = store.getState().connect()

        updateState({
            status: 'ready',
            trackId: 'sc:2080701555',
        })

        expect(store.getState().playback).toMatchObject({
            status: 'ready',
            trackId: 'sc:2080701555',
        })

        expect(engine.subscribe).toHaveBeenCalledTimes(2)

        secondDisconnect()
    })
    it('delegates playback reset to the engine', () => {
        const { engine } = createTestEngine()

        const store = createPlayerStore(engine)

        store.getState().reset()

        expect(engine.reset).toHaveBeenCalledOnce()
        expect(engine.dispose).not.toHaveBeenCalled()
    })
})