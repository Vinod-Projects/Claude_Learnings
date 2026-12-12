import { ChartColumn, FileText, Plus, QrCode } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChartCard } from '@/components/analytics/ChartCard'
import { DashboardFilters, type DashboardFiltersValue } from '@/components/analytics/DashboardFilters'
import { OverviewStats } from '@/components/analytics/OverviewStats'
import { RecentNegativeList } from '@/components/analytics/RecentNegativeList'
import { SentimentDonut } from '@/components/analytics/SentimentDonut'
import { TopicsBarChart } from '@/components/analytics/TopicsBarChart'
import { TrendChart } from '@/components/analytics/TrendChart'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { PageWrapper } from '@/components/ui/PageWrapper'
import { Skeleton } from '@/components/ui/skeleton'
import {
  useAnalyticsOverview,
  useAnalyticsTopics,
  useAnalyticsTrends,
  useDashboardForms,
  useRecentNegative,
} from '@/hooks/useAnalytics'
import {
  MAX_RANGE_DAYS,
  RANGE_PRESET_DAYS,
  presetRange,
  rangeLengthDays,
} from '@/services/analyticsService'
import type { AnalyticsParams } from '@/types/api'

const CTA_CLASS =
  'h-10 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-5 font-semibold text-white shadow-sm shadow-indigo-500/20 hover:opacity-95'

/** Why the filter value cannot be applied, or null when it is valid. */
function rangeErrorFor(value: DashboardFiltersValue): string | null {
  if (value.preset !== 'custom') return null
  if (!value.customFrom || !value.customTo) return 'Choose both a start and an end date.'
  const days = rangeLengthDays(value.customFrom, value.customTo)
  if (Number.isNaN(days)) return 'Enter valid dates.'
  if (days < 1) return 'The start date must be on or before the end date.'
  if (days > MAX_RANGE_DAYS) return `Pick a range of at most ${MAX_RANGE_DAYS} days.`
  return null
}

function paramsFor(value: DashboardFiltersValue): AnalyticsParams {
  const range =
    value.preset === 'custom'
      ? { date_from: value.customFrom, date_to: value.customTo }
      : presetRange(RANGE_PRESET_DAYS[value.preset])
  return value.formId === undefined ? range : { ...range, form_id: value.formId }
}

function initialFilters(): DashboardFiltersValue {
  const range = presetRange(RANGE_PRESET_DAYS['30d'])
  return { formId: undefined, preset: '30d', customFrom: range.date_from, customTo: range.date_to }
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <Skeleton className="h-14 w-full rounded-2xl" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32 rounded-2xl" />
        ))}
      </div>
      <Skeleton className="h-80 w-full rounded-2xl" />
    </div>
  )
}

export default function DashboardPage() {
  const [filters, setFilters] = useState<DashboardFiltersValue>(initialFilters)
  // Only valid filter values are applied, so an incomplete custom range keeps the last data.
  const [params, setParams] = useState<AnalyticsParams>(() => paramsFor(initialFilters()))
  const [showRating, setShowRating] = useState(false)
  const rangeError = rangeErrorFor(filters)

  const handleFiltersChange = (next: DashboardFiltersValue) => {
    setFilters(next)
    if (!rangeErrorFor(next)) setParams(paramsFor(next))
  }

  const formsQuery = useDashboardForms()
  const forms = formsQuery.data ?? []
  const hasForms = forms.length > 0
  const selectedForms = filters.formId === undefined ? forms : forms.filter((f) => f.id === filters.formId)
  const everHadResponses = selectedForms.some((f) => f.response_count > 0)
  const enabled = hasForms && everHadResponses

  const overview = useAnalyticsOverview(params, enabled)
  const trends = useAnalyticsTrends(params, enabled)
  const topics = useAnalyticsTopics(params, enabled)
  const recent = useRecentNegative(params, 5, enabled)

  const header = <PageHeader title="Dashboard" description="How your customers feel, at a glance." />

  if (formsQuery.isPending) {
    return (
      <PageWrapper>
        {header}
        <DashboardSkeleton />
      </PageWrapper>
    )
  }

  if (formsQuery.isError) {
    return (
      <PageWrapper>
        {header}
        <ErrorState error={formsQuery.error} onRetry={() => void formsQuery.refetch()} />
      </PageWrapper>
    )
  }

  if (!hasForms) {
    return (
      <PageWrapper>
        {header}
        <EmptyState
          icon={FileText}
          title="Create your first feedback form"
          description="Build a short form, share it with a link or QR code, and your customers' sentiment will show up here."
          action={
            <Button asChild className={CTA_CLASS}>
              <Link to="/forms/new">
                <Plus className="size-4" aria-hidden="true" />
                Create a form
              </Link>
            </Button>
          }
        />
      </PageWrapper>
    )
  }

  const shareTarget = selectedForms[0] ?? forms[0]
  const analyticsError = overview.error ?? trends.error ?? topics.error ?? recent.error

  return (
    <PageWrapper>
      {header}
      <DashboardFilters forms={forms} value={filters} onChange={handleFiltersChange} rangeError={rangeError} />

      {!everHadResponses ? (
        <EmptyState
          icon={QrCode}
          title="No responses yet"
          description="Share your form with customers. As soon as feedback arrives, ratings, NPS and sentiment appear here."
          action={
            <Button asChild className={CTA_CLASS}>
              <Link to={`/forms/${shareTarget.id}/share`}>
                <QrCode className="size-4" aria-hidden="true" />
                Share “{shareTarget.title}”
              </Link>
            </Button>
          }
        />
      ) : analyticsError ? (
        <ErrorState
          error={analyticsError}
          onRetry={() => {
            void overview.refetch()
            void trends.refetch()
            void topics.refetch()
            void recent.refetch()
          }}
        />
      ) : (
        <>
          <OverviewStats overview={overview.data} loading={overview.isPending} />

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <ChartCard
              title="Responses over time"
              description="Per day, stacked by sentiment"
              loading={trends.isPending}
              skeletonClassName="h-72"
              className="lg:col-span-2"
              action={
                <label className="flex shrink-0 cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                  <input
                    type="checkbox"
                    className="size-3.5 accent-indigo-600"
                    checked={showRating}
                    onChange={(e) => setShowRating(e.target.checked)}
                  />
                  Show avg rating
                </label>
              }
            >
              {trends.data && <TrendChart points={trends.data.points} showRating={showRating} />}
            </ChartCard>

            <ChartCard title="Sentiment" description="AI-analysed responses" loading={overview.isPending} skeletonClassName="h-44">
              {overview.data && <SentimentDonut counts={overview.data.sentiment_counts} />}
            </ChartCard>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <ChartCard title="Top topics" description="What customers mention most" loading={topics.isPending}>
              {topics.data &&
                (topics.data.topics.length > 0 ? (
                  <TopicsBarChart topics={topics.data.topics} />
                ) : (
                  <EmptyState
                    icon={ChartColumn}
                    title="No topics yet"
                    description="Topics are extracted from written feedback once it has been analysed."
                    className="py-10"
                  />
                ))}
            </ChartCard>

            <ChartCard title="Recent negative feedback" description="Latest 5 in this period" loading={recent.isPending}>
              {recent.data && <RecentNegativeList items={recent.data} />}
            </ChartCard>
          </div>
        </>
      )}
    </PageWrapper>
  )
}
