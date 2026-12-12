import { useMutation, useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getErrorMessage } from '@/lib/api'
import {
  DOWNLOAD_QR_SCALE,
  qrFilename,
  saveBlob,
  shareService,
  withQrScale,
} from '@/services/shareService'
import type { QrFormat, ShareInfo } from '@/types/api'

export const shareKeys = {
  all: ['share'] as const,
  info: (formId: string) => [...shareKeys.all, 'info', formId] as const,
  form: (formId: string) => [...shareKeys.all, 'form', formId] as const,
  qr: (url: string) => [...shareKeys.all, 'qr', url] as const,
}

/** Public link + QR URLs for a form. */
export function useShareInfo(formId: string | undefined) {
  return useQuery({
    queryKey: shareKeys.info(formId ?? ''),
    queryFn: () => shareService.getShareInfo(formId as string),
    enabled: Boolean(formId),
  })
}

/** The form itself (title, active state) for the share page. */
export function useShareForm(formId: string | undefined) {
  return useQuery({
    queryKey: shareKeys.form(formId ?? ''),
    queryFn: () => shareService.getForm(formId as string),
    enabled: Boolean(formId),
  })
}

/** QR image Blob for preview/print (fetched with auth). */
export function useQrBlob(url: string | undefined) {
  return useQuery({
    queryKey: shareKeys.qr(url ?? ''),
    queryFn: () => shareService.fetchQrBlob(url as string),
    enabled: Boolean(url),
    staleTime: 5 * 60_000,
  })
}

/** Download the QR code as PNG or SVG at print quality. */
export function useDownloadQr(info: ShareInfo | undefined) {
  return useMutation({
    mutationFn: async (format: QrFormat) => {
      if (!info) throw new Error('Share link is not ready yet')
      const base = format === 'png' ? info.qr_png_url : info.qr_svg_url
      const blob = await shareService.fetchQrBlob(withQrScale(base, DOWNLOAD_QR_SCALE))
      saveBlob(blob, qrFilename(info.public_url, format))
      return format
    },
    onSuccess: (format) => toast.success(`QR code downloaded (${format.toUpperCase()})`),
    onError: (err) => toast.error(getErrorMessage(err, 'Could not download the QR code')),
  })
}

/** Copy a link to the clipboard with toast feedback. */
export function useCopyLink() {
  return useMutation({
    mutationFn: (text: string) => shareService.copyToClipboard(text),
    onSuccess: () => toast.success('Link copied to clipboard'),
    onError: () => toast.error('Could not copy the link. Select it and copy manually.'),
  })
}
