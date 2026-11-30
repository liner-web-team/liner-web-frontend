// Проверка доступности Liner Web Backend.

import { httpClient } from '../clients/http-client'

interface HealthResponse {
  status: 'ok'
}

export async function getHealth(): Promise<HealthResponse> {
  const response = await httpClient.get<HealthResponse>('/health')

  return response.data
}