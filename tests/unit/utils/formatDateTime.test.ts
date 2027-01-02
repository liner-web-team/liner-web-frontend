import { describe, expect, it } from 'vitest'

import { formatDateTime } from '../../../src/utils/formatDateTime'

describe('formatDateTime', () => {
  const timestamp = '2027-01-02T22:30:00.000Z'

  it('formats the original UTC date and time', () => {
    const result = formatDateTime(timestamp, 'en-GB', 'UTC')

    expect(result).toContain('2 Jan 2027')
    expect(result).toContain('22:30')
  })

  it('converts time zones across the date boundary', () => {
    const result = formatDateTime(timestamp, 'en-GB', 'Europe/Kyiv')

    expect(result).toContain('3 Jan 2027')
    expect(result).toContain('00:30')
  })

  it.each(['', 'invalid-date', null, undefined])(
    'returns null for invalid or missing date: %s',
    (value) => {
      expect(formatDateTime(value, 'en-GB', 'UTC')).toBeNull()
    },
  )
})