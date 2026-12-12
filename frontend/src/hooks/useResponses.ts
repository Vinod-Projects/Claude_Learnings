import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { publicService } from '@/services/publicService'
import { responsesService } from '@/services/responsesService'
import type {
  PublicResponseRequest,
  ResponseDetail,
  ResponseList,
  ResponseListParams,
  ResponseSummary,
} from '@/types/api'

/** Poll interval (list) while any response is still being analyzed. */
export const PENDING_POLL_MS = 5_000
/** Poll interval for a single pending response. */
export const DETAIL_POLL_MS = 2_000
/**
 * A response pending longer than this is treated as stuck: polling stops (the backend
 * sweeps stuck analyses) and the UI suggests Re-analyze instead of spinning forever.
 */
export const STUCK_PENDING_MS = 10 * 60_000

/** When this tab last re-queued analysis per response id (resets the "stuck" clock). */
const reanalyzedAt = new Map<number, number>()

/** Epoch ms when the current pending analysis started (submit time, or a later local re-analyze). */
export function pendingSince(r: Pick<ResponseSummary, 'id' | 'submitted_at'>): number {
  const submitted = Date.parse(r.submitted_at)
  return Math.max(Number.isNaN(submitted) ? 0 : submitted, reanalyzedAt.get(r.id) ?? 0)
}

/** True while analysis is pending and has not been pending for longer than STUCK_PENDING_MS. */
export function isActivelyPending(
  r: Pick<ResponseSummary, 'id' | 'submitted_at' | 'sentiment_status'>,
  now: number = Date.now(),
): boolean {
  return r.sentiment_status === 'pending' && now - pendingSince(r) <= STUCK_PENDING_MS
}

/**
 * True once a pending response has been pending for more than STUCK_PENDING_MS.
 * Re-renders by itself when that moment passes (no Date.now() during render).
 */
export function useIsStuckPending(r: ResponseSummary | undefined): boolean {
  const deadline = r && r.sentiment_status === 'pending' ? pendingSince(r) + STUCK_PENDING_MS : null
  const [expired, setExpired] = useState<number | null>(null)
  useEffect(() => {
    if (deadline === null) return
    const timer = window.setTimeout(() => setExpired(deadline), Math.max(0, deadline - Date.now()))
    return () => window.clearTimeout(timer)
  }, [deadline])
  return deadline !== null && expired === deadline
}

export const responseKeys = {
  all: ['responses'] as const,
  list: (formId: number, params: ResponseListParams) => ['responses', 'list', formId, params] as const,
  lists: ['responses', 'list'] as const,
  detail: (id: number) => ['responses', 'detail', id] as const,
  publicForm: (publicId: string) => ['public-form', publicId] as const,
}

function isValidId(id: number | undefined): id is number {
  return id !== undefined && Number.isFinite(id) && id > 0
}

/** Paginated list; refetches every 5 s while any visible row is (recently) pending analysis. */
export function useResponses(formId: number | undefined, params: ResponseListParams) {
  return useQuery({
    queryKey: responseKeys.list(formId ?? 0, params),
    queryFn: () => responsesService.list(formId as number, params),
    enabled: isValidId(formId),
    placeholderData: keepPreviousData,
    refetchInterval: (query) => {
      const data = query.state.data as ResponseList | undefined
      return data?.items.some((r) => isActivelyPending(r)) ? PENDING_POLL_MS : false
    },
  })
}

/** One response; polls every 2 s while its analysis is pending (until it looks stuck). */
export function useResponse(id: number | undefined) {
  return useQuery({
    queryKey: responseKeys.detail(id ?? 0),
    queryFn: () => responsesService.get(id as number),
    enabled: isValidId(id),
    refetchInterval: (query) => {
      const data = query.state.data as ResponseDetail | undefined
      return data && isActivelyPending(data) ? DETAIL_POLL_MS : false
    },
  })
}

export function useDeleteResponse() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => responsesService.remove(id),
    onSuccess: (_data, id) => {
      queryClient.removeQueries({ queryKey: responseKeys.detail(id) })
      void queryClient.invalidateQueries({ queryKey: responseKeys.lists })
      void queryClient.invalidateQueries({ queryKey: ['forms'], exact: true })
    },
  })
}

export function useReanalyzeResponse() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) => responsesService.reanalyze(id),
    onSuccess: (detail) => {
      reanalyzedAt.set(detail.id, Date.now())
      queryClient.setQueryData(responseKeys.detail(detail.id), detail)
      void queryClient.invalidateQueries({ queryKey: responseKeys.lists })
    },
  })
}

/** Public form for respondents (no auth). */
export function usePublicForm(publicId: string | undefined) {
  return useQuery({
    queryKey: responseKeys.publicForm(publicId ?? ''),
    queryFn: () => publicService.getForm(publicId as string),
    enabled: Boolean(publicId),
    staleTime: 60_000,
  })
}

export function useSubmitResponse(publicId: string) {
  return useMutation({
    mutationFn: (payload: PublicResponseRequest) => publicService.submit(publicId, payload),
  })
}
