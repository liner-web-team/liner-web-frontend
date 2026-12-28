// Сохранённые песни у каждого аккаунта свои.
import { useEffect } from 'react'
import { act, cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { PlayerProvider, usePlayer } from '../../../src/providers/player.context'

const seen: { player?: ReturnType<typeof usePlayer> } = {}
function Probe() {
  const player = usePlayer()
  useEffect(() => { seen.player = player })
  return null
}
const player = () => seen.player!

const renderFor = (userId: string) =>
  render(<PlayerProvider userId={userId}><Probe /></PlayerProvider>)

describe('PlayerProvider library', () => {
  afterEach(() => {
    cleanup()
    localStorage.clear()
  })

  it('keeps saved songs separate for each account', () => {
    renderFor('anna')
    act(() => player().toggleLibrary('s1'))
    expect(player().library).toEqual(['s1'])
    cleanup()

    renderFor('max')
    expect(player().library).toEqual([])
    cleanup()

    renderFor('anna')
    expect(player().library).toEqual(['s1'])
  })
})
