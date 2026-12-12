import { QrImage } from '@/components/share/QrImage'
import { shortUrl } from '@/services/shareService'

export interface PrintableQrCardProps {
  title: string
  publicUrl: string
  blob: Blob | undefined
}

/**
 * Table-tent style card that only appears when printing.
 * Hidden on screen; `print:fixed inset-0` lifts it out of the app layout padding.
 */
export function PrintableQrCard({ title, publicUrl, blob }: PrintableQrCardProps) {
  return (
    <div
      data-testid="printable-qr-card"
      className="hidden bg-white print:fixed print:inset-0 print:flex print:items-center print:justify-center"
    >
      <div className="flex w-[12cm] flex-col items-center rounded-3xl border-2 border-indigo-950 px-10 py-12 text-center text-indigo-950 [print-color-adjust:exact]">
        <p className="text-sm font-semibold tracking-[0.2em] uppercase text-indigo-700">We value your feedback</p>
        <h2 className="mt-3 text-3xl leading-tight font-bold break-words">{title}</h2>
        <div className="my-8 size-[8cm]">
          {blob && <QrImage blob={blob} alt={`QR code for ${title}`} className="size-full" />}
        </div>
        <p className="text-2xl font-semibold">Scan to share your feedback</p>
        <p className="mt-3 font-mono text-sm break-all text-indigo-900/80">{shortUrl(publicUrl)}</p>
      </div>
    </div>
  )
}

export default PrintableQrCard
