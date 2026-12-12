import { Copy, Inbox, ListOrdered, MessageSquareText, MoreHorizontal, Pencil, QrCode, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { formatRelativeTime, pluralize } from '@/components/forms/format'
import { StatusBadge } from '@/components/forms/StatusBadge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { GlassCard } from '@/components/ui/GlassCard'
import type { FormSummary } from '@/types/api'

export interface FormCardProps {
  form: FormSummary
  onDuplicate: (form: FormSummary) => void
  onDelete: (form: FormSummary) => void
  duplicating?: boolean
}

export function FormCard({ form, onDuplicate, onDelete, duplicating }: FormCardProps) {
  return (
    <GlassCard padding="none" className="flex h-full flex-col">
      <div className="flex items-start justify-between gap-3 p-5 pb-3">
        <div className="min-w-0 space-y-1.5">
          <StatusBadge active={form.is_active} />
          <h3 className="truncate text-base font-semibold text-slate-900" title={form.title}>
            <Link to={`/forms/${form.id}/edit`} className="hover:text-indigo-700 hover:underline">
              {form.title}
            </Link>
          </h3>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`More actions for ${form.title}`}>
              <MoreHorizontal aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem asChild>
              <Link to={`/forms/${form.id}/edit`}>
                <Pencil aria-hidden="true" /> Edit
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to={`/forms/${form.id}/share`}>
                <QrCode aria-hidden="true" /> Share
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem asChild>
              <Link to={`/forms/${form.id}/responses`}>
                <Inbox aria-hidden="true" /> Responses
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem disabled={duplicating} onSelect={() => onDuplicate(form)}>
              <Copy aria-hidden="true" /> Duplicate
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => onDelete(form)}>
              <Trash2 aria-hidden="true" /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <dl className="grid grid-cols-2 gap-3 px-5 pb-4 text-sm">
        <div className="flex items-center gap-1.5 text-slate-600">
          <ListOrdered className="size-4 text-slate-400" aria-hidden="true" />
          <dt className="sr-only">Questions</dt>
          <dd>{pluralize(form.question_count, 'question')}</dd>
        </div>
        <div className="flex items-center gap-1.5 text-slate-600">
          <MessageSquareText className="size-4 text-slate-400" aria-hidden="true" />
          <dt className="sr-only">Responses</dt>
          <dd>{pluralize(form.response_count, 'response')}</dd>
        </div>
        <div className="col-span-2 text-xs text-slate-500">
          <dt className="inline">Last response: </dt>
          <dd className="inline">
            {form.last_response_at ? (
              <time dateTime={form.last_response_at} title={new Date(form.last_response_at).toLocaleString()}>
                {formatRelativeTime(form.last_response_at)}
              </time>
            ) : (
              'none yet'
            )}
          </dd>
        </div>
      </dl>

      <div className="mt-auto flex flex-wrap gap-2 border-t border-slate-100 px-5 py-3">
        <Button asChild variant="outline" size="sm">
          <Link to={`/forms/${form.id}/edit`}>
            <Pencil aria-hidden="true" /> Edit
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to={`/forms/${form.id}/share`}>
            <QrCode aria-hidden="true" /> Share
          </Link>
        </Button>
        <Button asChild variant="ghost" size="sm">
          <Link to={`/forms/${form.id}/responses`}>
            <Inbox aria-hidden="true" /> Responses
          </Link>
        </Button>
      </div>
    </GlassCard>
  )
}

export default FormCard
