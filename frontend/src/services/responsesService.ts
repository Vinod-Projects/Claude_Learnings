import api from '@/lib/api'
import type { ResponseDetail, ResponseList, ResponseListParams } from '@/types/api'

/** Drop empty filter values so they are not sent as `?q=`. */
function cleanParams(params: ResponseListParams): ResponseListParams {
  const out: ResponseListParams = {}
  for (const [key, value] of Object.entries(params) as [keyof ResponseListParams, unknown][]) {
    if (value !== undefined && value !== null && value !== '') {
      ;(out as Record<string, unknown>)[key] = value
    }
  }
  return out
}

export const responsesService = {
  /** GET /forms/:formId/responses — paginated, newest first. */
  async list(formId: number, params: ResponseListParams = {}): Promise<ResponseList> {
    const { data } = await api.get<ResponseList>(`/forms/${formId}/responses`, {
      params: cleanParams(params),
    })
    return data
  },

  /** GET /responses/:id */
  async get(id: number): Promise<ResponseDetail> {
    const { data } = await api.get<ResponseDetail>(`/responses/${id}`)
    return data
  },

  /** DELETE /responses/:id */
  async remove(id: number): Promise<void> {
    await api.delete(`/responses/${id}`)
  },

  /** POST /responses/:id/analyze — resets sentiment to pending and re-queues analysis. */
  async reanalyze(id: number): Promise<ResponseDetail> {
    const { data } = await api.post<ResponseDetail>(`/responses/${id}/analyze`)
    return data
  },
}

export default responsesService
