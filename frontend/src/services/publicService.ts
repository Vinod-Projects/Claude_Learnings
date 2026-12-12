import api from '@/lib/api'
import type { PublicForm, PublicResponseCreated, PublicResponseRequest } from '@/types/api'

export const publicService = {
  /** GET /public/forms/:publicId — 404 unknown, 410 inactive. No auth needed. */
  async getForm(publicId: string): Promise<PublicForm> {
    const { data } = await api.get<PublicForm>(`/public/forms/${encodeURIComponent(publicId)}`)
    return data
  },

  /** POST /public/forms/:publicId/responses — 201 with the form's thank-you message. */
  async submit(publicId: string, payload: PublicResponseRequest): Promise<PublicResponseCreated> {
    const { data } = await api.post<PublicResponseCreated>(
      `/public/forms/${encodeURIComponent(publicId)}/responses`,
      payload,
    )
    return data
  },
}

export default publicService
