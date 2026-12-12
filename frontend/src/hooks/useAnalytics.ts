import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { analyticsService } from '@/services/analyticsService'
import type { AnalyticsParams } from '@/types/api'

export const analyticsKeys = {
  all: ['analytics'] as const,
  overview: (params: AnalyticsParams) => [...analyticsKeys.all, 'overview', params] as const,
  trends: (params: AnalyticsParams) => [...analyticsKeys.all, 'trends', params] as const,
  topics: (params: AnalyticsParams) => [...analyticsKeys.all, 'topics', params] as const,
  recentNegative: (params: AnalyticsParams, limit: number) =>
    [...analyticsKeys.all, 'recent-negative', params, limit] as const,
  forms: () => [...analyticsKeys.all, 'forms'] as const,
}

const STALE_TIME = 30_000

export function useAnalyticsOverview(params: AnalyticsParams, enabled = true) {
  return useQuery({
    queryKey: analyticsKeys.overview(params),
    queryFn: () => analyticsService.getOverview(params),
    placeholderData: keepPreviousData,
    staleTime: STALE_TIME,
    enabled,
  })
}

export function useAnalyticsTrends(params: AnalyticsParams, enabled = true) {
  return useQuery({
    queryKey: analyticsKeys.trends(params),
    queryFn: () => analyticsService.getTrends(params),
    placeholderData: keepPreviousData,
    staleTime: STALE_TIME,
    enabled,
  })
}

export function useAnalyticsTopics(params: AnalyticsParams, enabled = true) {
  return useQuery({
    queryKey: analyticsKeys.topics(params),
    queryFn: () => analyticsService.getTopics(params),
    placeholderData: keepPreviousData,
    staleTime: STALE_TIME,
    enabled,
  })
}

export function useRecentNegative(params: AnalyticsParams, limit = 5, enabled = true) {
  return useQuery({
    queryKey: analyticsKeys.recentNegative(params, limit),
    queryFn: () => analyticsService.getRecentNegative({ ...params, limit }),
    placeholderData: keepPreviousData,
    staleTime: STALE_TIME,
    enabled,
  })
}

/** The user's forms, for the dashboard selector and empty states. */
export function useDashboardForms() {
  return useQuery({
    queryKey: analyticsKeys.forms(),
    queryFn: () => analyticsService.listForms(),
    staleTime: STALE_TIME,
  })
}
