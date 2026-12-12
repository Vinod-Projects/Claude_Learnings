import { CirclePause } from 'lucide-react'
import { useParams } from 'react-router-dom'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { PageHeader } from '@/components/common/PageHeader'
import { CopyLinkField } from '@/components/share/CopyLinkField'
import { DownloadButtons } from '@/components/share/DownloadButtons'
import { PrintableQrCard } from '@/components/share/PrintableQrCard'
import { QrPreview } from '@/components/share/QrPreview'
import { ShareTips } from '@/components/share/ShareTips'
import { GlassCard } from '@/components/ui/GlassCard'
import { PageWrapper } from '@/components/ui/PageWrapper'
import { useQrBlob, useShareForm, useShareInfo } from '@/hooks/useShare'
import { getErrorStatus } from '@/lib/api'

export default function SharePage() {
  const { id } = useParams<{ id: string }>()
  const info = useShareInfo(id)
  const form = useShareForm(id)
  const qr = useQrBlob(info.data?.qr_png_url)

  const title = form.data?.title ?? 'Share form'

  if (info.isPending || form.isPending) {
    return (
      <PageWrapper width="4xl">
        <PageHeader title="Share form" backTo="/forms" backLabel="Back to forms" />
        <LoadingState label="Loading share options…" />
      </PageWrapper>
    )
  }

  if (info.isError) {
    const notFound = getErrorStatus(info.error) === 404
    return (
      <PageWrapper width="4xl">
        <PageHeader title="Share form" backTo="/forms" backLabel="Back to forms" />
        <ErrorState
          title={notFound ? 'Form not found' : 'Could not load share options'}
          error={notFound ? undefined : info.error}
          message={notFound ? 'This form does not exist or you do not have access to it.' : undefined}
          onRetry={notFound ? undefined : () => void info.refetch()}
        />
      </PageWrapper>
    )
  }

  const share = info.data

  return (
    <>
      <PageWrapper width="4xl" className="print:hidden">
        <PageHeader
          title={title}
          description="Share this form with a link or a printable QR code."
          backTo="/forms"
          backLabel="Back to forms"
        />

        {form.data && !form.data.is_active && (
          <div
            role="status"
            className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
          >
            <CirclePause className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            This form is paused. People who open the link or scan the QR code will see that it is
            not accepting responses. Turn it back on in the form editor.
          </div>
        )}

        <GlassCard hoverable={false} className="space-y-6">
          <CopyLinkField url={share.public_url} />
        </GlassCard>

        <div className="grid gap-6 md:grid-cols-5">
          <GlassCard hoverable={false} className="space-y-5 md:col-span-3">
            <div>
              <h2 className="text-base font-semibold text-foreground">QR code</h2>
              <p className="text-sm text-muted-foreground">
                Download it for print or digital use, or print a ready-made card.
              </p>
            </div>
            <div className="flex justify-center sm:justify-start">
              <QrPreview
                blob={qr.data}
                isLoading={qr.isPending}
                isError={qr.isError}
                onRetry={() => void qr.refetch()}
              />
            </div>
            <DownloadButtons info={share} onPrint={() => window.print()} printDisabled={!qr.data} />
          </GlassCard>

          <GlassCard hoverable={false} className="md:col-span-2">
            <ShareTips />
          </GlassCard>
        </div>
      </PageWrapper>

      <PrintableQrCard title={form.data?.title ?? 'Feedback'} publicUrl={share.public_url} blob={qr.data} />
    </>
  )
}
