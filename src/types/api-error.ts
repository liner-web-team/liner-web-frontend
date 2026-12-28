// Контракт ответа об ошибке Liner Web Backend.

export interface ErrorResponse {
  statusCode: number
  code: string
  message: string
}