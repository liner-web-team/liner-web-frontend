// Преобразование ошибок HTTP, сети и таймаутов в единый формат.

import axios from 'axios'

import type { ErrorResponse } from '../../types/api-error'

export class HttpError extends Error {
  readonly statusCode: number | null
  readonly code: string

  constructor(
    statusCode: number | null,
    code: string,
    message: string,
  ) {
    super(message)

    this.name = 'HttpError'
    this.statusCode = statusCode
    this.code = code
  }
}

function isErrorResponse(data: unknown): data is ErrorResponse {
  return (
    typeof data === 'object' &&
    data !== null &&
    'statusCode' in data &&
    typeof data.statusCode === 'number' &&
    'code' in data &&
    typeof data.code === 'string' &&
    'message' in data &&
    typeof data.message === 'string'
  )
}

export function normalizeHttpError(error: unknown): HttpError {
  if (error instanceof HttpError) {
    return error
  }

  if (axios.isAxiosError<unknown>(error)) {
    if (error.response) {
      const { status, data } = error.response

      if (isErrorResponse(data)) {
        return new HttpError(status, data.code, data.message)
      }

      return new HttpError(
        status,
        'HTTP_ERROR',
        'Server request failed.',
      )
    }

    if (
      error.code === 'ECONNABORTED' ||
      error.code === 'ETIMEDOUT'
    ) {
      return new HttpError(
        null,
        'TIMEOUT',
        'Request timed out.',
      )
    }

    if (error.code === 'ERR_CANCELED') {
      return new HttpError(
        null,
        'REQUEST_CANCELED',
        'Request was canceled.',
      )
    }

    if (error.code === 'ERR_NETWORK') {
      return new HttpError(
        null,
        'NETWORK_ERROR',
        'Unable to connect to the server.',
      )
    }
  }

  return new HttpError(
    null,
    'UNKNOWN_ERROR',
    'An unexpected error occurred.',
  )
}