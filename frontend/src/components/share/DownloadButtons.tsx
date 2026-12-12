import { Download, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useDownloadQr } from '@/hooks/useShare'
import type { QrFormat, ShareInfo } from '@/types/api'

export interface DownloadButtonsProps {
  info: ShareInfo | undefined
  onPrint: () => void
  printDisabled?: boolean
}

/** Download PNG / SVG and print the QR card. */
export function DownloadButtons({ info, onPrint, printDisabled }: DownloadButtonsProps) {
  const download = useDownloadQr(info)
  const pendingFormat = download.isPending ? download.variables : undefined

  const button = (format: QrFormat, label: string) => (
    <Button
      type="button"
      variant="outline"
      className="h-10 px-4"
      disabled={!info || download.isPending}
      aria-busy={pendingFormat === format || undefined}
      onClick={() => download.mutate(format)}
    >
      <Download aria-hidden="true" />
      {pendingFormat === format ? 'Downloading…' : label}
    </Button>
  )

  return (
    <div className="flex flex-wrap gap-2">
      {button('png', 'Download PNG')}
      {button('svg', 'Download SVG')}
      <Button
        type="button"
        className="h-10 bg-indigo-600 px-4 text-white hover:bg-indigo-700"
        onClick={onPrint}
        disabled={printDisabled}
      >
        <Printer aria-hidden="true" />
        Print QR card
      </Button>
    </div>
  )
}

export default DownloadButtons
