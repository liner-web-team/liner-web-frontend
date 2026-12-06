// Интеграционные тесты главного экрана (SCRUM-162).
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import HomePage from '../../../src/pages/HomePage'
import { PlayerProvider } from '../../../src/providers/player.context'

// Same order and names as Liner desktop (Wave hero on top); Friends is an extra web section
const SECTIONS = [
  'Wave', 'Your Mixes', 'Listening right now', 'Jump back in',
  'Most listened of all time', 'Most saved', 'Friends are listening',
]

function renderHome(url = '/') {
  render(
    <MemoryRouter initialEntries={[url]}>
      <PlayerProvider>
        <HomePage />
      </PlayerProvider>
    </MemoryRouter>,
  )
}

/** Lets every simulated section request finish. */
async function finishLoading() {
  await act(async () => { vi.advanceTimersByTime(2000) })
}

describe('HomePage', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // jsdom has no audio playback; the player calls pause() on unmount
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('shows all sections in desktop order and labels the data as demo', async () => {
    renderHome()
    await finishLoading()

    for (const title of SECTIONS) {
      expect(screen.getByRole('heading', { level: 2, name: title })).toBeInTheDocument()
    }
    const order = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent?.trim())
    expect(order).toEqual(SECTIONS)
    expect(screen.getByText('Demo data')).toBeInTheDocument()
  })

  it('shows loading skeletons before data arrives', () => {
    renderHome()
    expect(screen.getAllByLabelText(/Loading/).length).toBeGreaterThan(0)
  })

  it('renders mixes, the chart and friend activity', async () => {
    renderHome()
    await finishLoading()

    expect(screen.getByRole('button', { name: /Play Daily Mix 1/ })).toBeInTheDocument()
    expect(screen.getAllByRole('listitem').length).toBeGreaterThanOrEqual(8)
    expect(screen.getAllByText('Listening now').length).toBeGreaterThan(0)
  })

  it('switches the Wave mood from the settings button', async () => {
    renderHome()
    await finishLoading()

    expect(screen.getByRole('button', { name: 'Play My Wave' })).toBeInTheDocument()
    expect(screen.queryByRole('radio', { name: 'Calm' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Wave settings' }))
    fireEvent.click(screen.getByRole('radio', { name: 'Calm' }))
    expect(screen.getByRole('radio', { name: 'Calm' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('button', { name: 'Play Calm Wave' })).toBeInTheDocument()
  })

  it('shows an empty state in every section for ?demo=empty', async () => {
    renderHome('/?demo=empty')
    await finishLoading()

    expect(screen.getByText('Nothing played yet')).toBeInTheDocument()
    expect(screen.getByText('No mixes yet')).toBeInTheDocument()
    expect(screen.getByText('Wave isn’t ready yet')).toBeInTheDocument()
    expect(screen.getByText('Nothing trending yet')).toBeInTheDocument()
    expect(screen.getByText('No listening history yet')).toBeInTheDocument()
    expect(screen.getByText('No saved songs yet')).toBeInTheDocument()
    expect(screen.getByText('No friend activity')).toBeInTheDocument()
  })

  it('shows an error with retry in every section for ?demo=error', async () => {
    renderHome('/?demo=error')
    await finishLoading()

    expect(screen.getAllByRole('alert')).toHaveLength(SECTIONS.length)
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(SECTIONS.length)
  })
})
