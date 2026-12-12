import { Lightbulb } from 'lucide-react'

const TIPS: { title: string; body: string }[] = [
  { title: 'Tables and counters', body: 'A table tent or counter stand catches customers while they wait.' },
  { title: 'Receipts and bills', body: 'Print the QR on receipts or the bill folder, right after the experience.' },
  { title: 'Doors and windows', body: 'Place it at eye level by the exit so people can scan on the way out.' },
  { title: 'Packaging and flyers', body: 'Add it to takeaway bags, invoices or thank-you cards.' },
  { title: 'Email and social', body: 'Share the link itself in newsletters, follow-up emails and bios.' },
]

/** Where to place QR codes for the best response rate. */
export function ShareTips() {
  return (
    <section aria-labelledby="share-tips-heading" className="space-y-4">
      <h2 id="share-tips-heading" className="flex items-center gap-2 text-base font-semibold text-foreground">
        <Lightbulb className="size-4 text-amber-500" aria-hidden="true" />
        Where to place your QR code
      </h2>
      <ul className="space-y-3">
        {TIPS.map((tip) => (
          <li key={tip.title} className="text-sm">
            <span className="font-medium text-foreground">{tip.title}.</span>{' '}
            <span className="text-muted-foreground">{tip.body}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Scans from the QR code are tagged as “QR” in your responses, so you can compare them with link visits.
        Print at least 3 cm wide and test a scan before you print in bulk.
      </p>
    </section>
  )
}

export default ShareTips
