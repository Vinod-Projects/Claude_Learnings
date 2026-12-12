import api from '@/lib/api'
import type { Form, QrFormat, ShareInfo } from '@/types/api'

/** Highest scale the API accepts; used for downloads so printed codes stay crisp. */
export const DOWNLOAD_QR_SCALE = 20

export const shareService = {
  /** GET /forms/{id}/share — public link and absolute QR image URLs. */
  async getShareInfo(formId: number | string): Promise<ShareInfo> {
    const { data } = await api.get<ShareInfo>(`/forms/${formId}/share`)
    return data
  },

  /** GET /forms/{id} — used for the page/print-card title. */
  async getForm(formId: number | string): Promise<Form> {
    const { data } = await api.get<Form>(`/forms/${formId}`)
    return data
  },

  /**
   * Fetch a QR image as a Blob. `url` is one of the absolute URLs from ShareInfo;
   * going through `api` attaches the bearer token (the QR endpoint requires auth).
   */
  async fetchQrBlob(url: string): Promise<Blob> {
    const { data } = await api.get<Blob>(url, { responseType: 'blob' })
    return data
  },

  /** Copy text to the clipboard, with a textarea fallback for non-secure contexts. */
  async copyToClipboard(text: string): Promise<void> {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return
    }
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    textarea.remove()
    if (!ok) throw new Error('Copy failed')
  },
}

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */

/** Return `url` with its `scale` query parameter set. */
export function withQrScale(url: string, scale: number): string {
  const parsed = new URL(url)
  parsed.searchParams.set('scale', String(scale))
  return parsed.toString()
}

/** "https://app.example.com/f/abc123" → "app.example.com/f/abc123" (for print). */
export function shortUrl(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/\/+$/, '')
}

/** Public id from a public URL ("…/f/abc123" → "abc123"). */
export function publicIdFromUrl(publicUrl: string): string {
  const match = /\/f\/([^/?#]+)/.exec(publicUrl)
  return match ? match[1] : 'form'
}

/** Same filename the API sends in Content-Disposition. */
export function qrFilename(publicUrl: string, format: QrFormat): string {
  return `feedbackhub-${publicIdFromUrl(publicUrl)}.${format}`
}

/** Save a Blob to disk via a temporary object URL. */
export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  // Give the browser a moment to start the download before revoking.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export default shareService
