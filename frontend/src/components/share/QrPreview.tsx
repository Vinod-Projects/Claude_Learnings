import { QrCode } from 'lucide-react'
import { QrImage } from '@/components/share/QrImage'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

export interface QrPreviewProps {
  blob: Blob | undefined
  isLoading: boolean
  isError: boolean
  onRetry: () => void
}

/** On-screen QR preview with loading and error states. */
export function QrPreview({ blob, isLoading, isError, onRetry }: QrPreviewProps) {
  return (
    <div className="flex aspect-square w-full max-w-64 items-center justify-center rounded-2xl border border-border bg-white p-3 shadow-sm">
      {blob ? (
        <QrImage blob={blob} alt="QR code linking to the public feedback form" className="size-full" />
      ) : isLoading ? (
        <Skeleton className="size-full rounded-xl" aria-label="Loading QR code" />
      ) : isError ? (
        <div role="alert" className="flex flex-col items-center gap-3 text-center text-sm text-muted-foreground">
          <QrCode className="size-8 text-muted-foreground/60" aria-hidden="true" />
          Could not load the QR code.
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : null}
    </div>
  )
}

export default QrPreview
