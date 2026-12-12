import api from '@/lib/api'
import type { Form, FormCreateRequest, FormSummary, FormUpdateRequest } from '@/types/api'

export const formsService = {
  /** GET /forms — my forms, newest first, with counts. */
  async list(): Promise<FormSummary[]> {
    const { data } = await api.get<FormSummary[]>('/forms')
    return data
  },

  /** GET /forms/:id — form with its active questions in order. */
  async get(id: number): Promise<Form> {
    const { data } = await api.get<Form>(`/forms/${id}`)
    return data
  },

  /** POST /forms — template questions are used when `questions` is omitted. */
  async create(payload: FormCreateRequest): Promise<Form> {
    const { data } = await api.post<Form>('/forms', payload)
    return data
  },

  /** PUT /forms/:id — updates fields and replaces the question list. */
  async update(id: number, payload: FormUpdateRequest): Promise<Form> {
    const { data } = await api.put<Form>(`/forms/${id}`, payload)
    return data
  },

  /** DELETE /forms/:id — deletes the form and all of its responses. */
  async remove(id: number): Promise<void> {
    await api.delete(`/forms/${id}`)
  },

  /** POST /forms/:id/duplicate — copy with " (copy)" suffix and a new public id. */
  async duplicate(id: number): Promise<Form> {
    const { data } = await api.post<Form>(`/forms/${id}/duplicate`)
    return data
  },
}

export default formsService
