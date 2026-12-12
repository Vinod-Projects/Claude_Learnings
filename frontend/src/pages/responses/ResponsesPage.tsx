import { MessageSquareText, SearchX, Share2 } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { PageHeader } from '@/components/common/PageHeader'
import { FilterBar } from '@/components/responses/FilterBar'
import {
  filtersFromSearchParams,
  filtersToSearchParams,
  hasActiveFilters,
  type ResponseFilters,
} from '@/components/responses/filters'
import { Pagination } from '@/components/responses/Pagination'
import { ResponsesTable } from '@/components/responses/ResponsesTable'
import { Button } from '@/components/ui/button'
import { PageWrapper } from '@/components/ui/PageWrapper'
import { useForm } from '@/hooks/useForms'
import { useResponses } from '@/hooks/useResponses'
import { getErrorStatus } from '@/lib/api'

const PAGE_SIZE = 20

export default function ResponsesPage() {
  const params = useParams<{ id: string }>()
  const formId = Number(params.id)
  const [searchParams, setSearchParams] = useSearchParams()
  const { filters, page } = useMemo(() => filtersFromSearchParams(searchParams), [searchParams])

  const [filterBarKey, setFilterBarKey] = useState(0)
  const formQuery = useForm(formId)
  const responses = useResponses(formId, { ...filters, page, page_size: PAGE_SIZE })

  const setFilters = useCallback(
    (next: ResponseFilters) => setSearchParams(filtersToSearchParams(next, 1), { replace: true }),
    [setSearchParams],
  )
  const setPage = (next: number) => {
    setSearchParams(filtersToSearchParams(filters, next))
    window.scrollTo?.({ top: 0, behavior: 'smooth' })
  }

  const sharePath = `/forms/${formId}/share`
  const title = formQuery.data?.title ?? responses.data?.items[0]?.form_title ?? 'Responses'
  const notFound = getErrorStatus(responses.error) === 404 || getErrorStatus(formQuery.error) === 404
  const filtered = hasActiveFilters(filters)

  let body
  if (notFound) {
    body = (
      <EmptyState
        icon={SearchX}
        title="Form not found"
        description="This form does not exist or you do not have access to it."
        action={
          <Button asChild variant="outline">
            <Link to="/forms">Back to forms</Link>
          </Button>
        }
      />
    )
  } else if (responses.isLoading) {
    body = <LoadingState variant="skeleton" rows={5} label="Loading responses" />
  } else if (responses.isError) {
    body = <ErrorState error={responses.error} onRetry={() => void responses.refetch()} />
  } else if (responses.data && responses.data.items.length === 0) {
    body = filtered ? (
      <EmptyState
        icon={SearchX}
        title="No matching responses"
        description="Try a different search or clear the filters."
        action={
          <Button
            variant="outline"
            onClick={() => {
              setFilters({})
              setFilterBarKey((k) => k + 1)
            }}
          >
            Clear filters
          </Button>
        }
      />
    ) : (
      <EmptyState
        icon={MessageSquareText}
        title="No responses yet"
        description="Share your form link or print the QR code to start collecting feedback."
        action={
          <Button asChild>
            <Link to={sharePath}>
              <Share2 aria-hidden="true" />
              Share this form
            </Link>
          </Button>
        }
      />
    )
  } else if (responses.data) {
    body = (
      <div className="space-y-4">
        <ResponsesTable items={responses.data.items} />
        <Pagination
          page={responses.data.page}
          pageSize={responses.data.page_size}
          total={responses.data.total}
          onPageChange={setPage}
        />
      </div>
    )
  }

  return (
    <PageWrapper>
      <PageHeader
        title={title}
        description={
          responses.data
            ? `${responses.data.total} response${responses.data.total === 1 ? '' : 's'}${filtered ? ' match your filters' : ''}`
            : 'Customer responses'
        }
        backTo="/forms"
        backLabel="All forms"
        actions={
          <Button asChild variant="outline">
            <Link to={sharePath}>
              <Share2 aria-hidden="true" />
              Share
            </Link>
          </Button>
        }
      />
      {!notFound && <FilterBar key={filterBarKey} value={filters} onChange={setFilters} />}
      {body}
    </PageWrapper>
  )
}
