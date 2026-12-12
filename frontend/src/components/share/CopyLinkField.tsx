import { Check, Copy, ExternalLink } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCopyLink } from '@/hooks/useShare'

export interface CopyLinkFieldProps {
  url: string
}

/** Read-only public link with Copy and Open buttons. */
export function CopyLinkField({ url }: CopyLinkFieldProps) {
  const copy = useCopyLink()
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (!copied) return
    const timer = window.setTimeout(() => setCopied(false), 2000)
    return () => window.clearTimeout(timer)
  }, [copied])

  const handleCopy = () => {
    copy.mutate(url, { onSuccess: () => setCopied(true) })
  }

  return (
    <div className="space-y-2">
      <label htmlFor="public-link" className="text-sm font-medium text-foreground">
        Public link
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id="public-link"
          value={url}
          readOnly
          onFocus={(e) => e.currentTarget.select()}
          className="h-10 font-mono text-sm"
          aria-label="Public form link"
        />
        <div className="flex gap-2">
          <Button
            type="button"
            onClick={handleCopy}
            disabled={copy.isPending}
            className="h-10 flex-1 bg-indigo-600 px-4 text-white hover:bg-indigo-700 sm:flex-none"
          >
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy link'}
          </Button>
          <Button asChild variant="outline" className="h-10 flex-1 px-4 sm:flex-none">
            <a href={url} target="_blank" rel="noopener noreferrer">
              <ExternalLink aria-hidden="true" />
              Open form
            </a>
          </Button>
        </div>
      </div>
    </div>
  )
}

export default CopyLinkField
