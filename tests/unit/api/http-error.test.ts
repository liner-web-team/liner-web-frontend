// Unit-тесты централизованной обработки HTTP-ошибок.

import { AxiosError, AxiosHeaders } from 'axios'
import { describe, expect, it } from 'vitest'

import {
  HttpError,
  normalizeHttpError,
} from '../../../src/api/clients/http-error'

describe('HTTP Error', () => {
  it('normalizes a Backend error response', () => {
    const config = {
      headers: new AxiosHeaders(),
    }

    const error = new AxiosError(
      'Unauthorized',
      'ERR_BAD_REQUEST',
      config,
      undefined,
      {
        status: 401,
        statusText: 'Unauthorized',
        data: {
          statusCode: 401,
          code: 'UNAUTHORIZED',
          message: 'Unauthorized',
        },
        headers: {},
        config,
      },
    )

    expect(normalizeHttpError(error)).toMatchObject({
      name: 'HttpError',
      statusCode: 401,
      code: 'UNAUTHORIZED',
      message: 'Unauthorized',
    })
  })

  it('normalizes an unexpected HTTP response', () => {
    const config = {
      headers: new AxiosHeaders(),
    }

    const error = new AxiosError(
      'Server error',
      'ERR_BAD_RESPONSE',
      config,
      undefined,
      {
        status: 500,
        statusText: 'Internal Server Error',
        data: 'Unexpected response',
        headers: {},
        config,
      },
    )

    expect(normalizeHttpError(error)).toMatchObject({
      statusCode: 500,
      code: 'HTTP_ERROR',
    })
  })

  it('normalizes a network error', () => {
    const error = new AxiosError(
      'Network Error',
      'ERR_NETWORK',
    )

    expect(normalizeHttpError(error)).toMatchObject({
      statusCode: null,
      code: 'NETWORK_ERROR',
    })
  })

  it('normalizes a timeout error', () => {
    const error = new AxiosError(
      'Timeout',
      'ECONNABORTED',
    )

    expect(normalizeHttpError(error)).toMatchObject({
      statusCode: null,
      code: 'TIMEOUT',
    })
  })

  it('normalizes a canceled request', () => {
    const error = new AxiosError(
      'Canceled',
      'ERR_CANCELED',
    )

    expect(normalizeHttpError(error)).toMatchObject({
      statusCode: null,
      code: 'REQUEST_CANCELED',
    })
  })

  it('normalizes an unknown error', () => {
    expect(
      normalizeHttpError(new Error('Unexpected error')),
    ).toMatchObject({
      statusCode: null,
      code: 'UNKNOWN_ERROR',
    })
  })

  it('preserves an existing HttpError', () => {
    const error = new HttpError(
      403,
      'FORBIDDEN',
      'Forbidden',
    )

    expect(normalizeHttpError(error)).toBe(error)
  })
})