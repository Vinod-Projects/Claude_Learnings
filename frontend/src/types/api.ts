/**
 * FeedbackHub API types — mirror of PRPs/feedbackhub-contracts.md section 3.
 * JSON is snake_case everywhere; field names here match the wire format exactly.
 * IDs are numbers; timestamps/dates are ISO-8601 strings.
 */

/* ------------------------------------------------------------------ */
/* Common                                                             */
/* ------------------------------------------------------------------ */

/** ISO-8601 datetime string, e.g. "2026-12-12T10:00:00Z". */
export type ISODateTime = string
/** ISO date string, e.g. "2026-12-12". */
export type ISODate = string

/** FastAPI 422 validation error item. */
export interface ValidationErrorItem {
  loc: (string | number)[]
  msg: string
  type: string
}

/** Error body: `{"detail": "message"}` or FastAPI 422 `{"detail": [...]}`. */
export interface ApiErrorBody {
  detail: string | ValidationErrorItem[]
}

export interface Paginated<T> {
  items: T[]
  total: number
  page: number
  page_size: number
}

/* ------------------------------------------------------------------ */
/* Auth                                                               */
/* ------------------------------------------------------------------ */

export interface User {
  id: number
  email: string
  full_name: string | null
  created_at: ISODateTime
}

export interface TokenPair {
  access_token: string
  refresh_token: string
  token_type: 'bearer'
  user: User
}

export interface RegisterRequest {
  email: string
  /** 8-128 characters. */
  password: string
  full_name?: string | null
}

export interface LoginRequest {
  email: string
  password: string
}

export interface RefreshRequest {
  refresh_token: string
}

export interface LogoutRequest {
  refresh_token: string
}

export interface UpdateMeRequest {
  full_name?: string | null
  current_password?: string
  new_password?: string
}

/* ------------------------------------------------------------------ */
/* Forms                                                              */
/* ------------------------------------------------------------------ */

export type QuestionType =
  | 'rating'
  | 'nps'
  | 'short_text'
  | 'long_text'
  | 'single_choice'
  | 'multi_choice'

export const QUESTION_TYPES: readonly QuestionType[] = [
  'rating',
  'nps',
  'short_text',
  'long_text',
  'single_choice',
  'multi_choice',
] as const

export type FormTemplate = 'blank' | 'restaurant' | 'retail' | 'service' | 'event'

export interface Question {
  id: number
  position: number
  type: QuestionType
  label: string
  help_text: string | null
  required: boolean
  /** Choice types only (2-10 options); null for every other type. */
  options: string[] | null
}

/**
 * Question payload for create/update. When `id` is given and belongs to the
 * form the question is updated in place, otherwise a new one is created.
 */
export interface QuestionInput {
  id?: number
  position: number
  type: QuestionType
  label: string
  help_text: string | null
  required: boolean
  options: string[] | null
}

export interface Form {
  id: number
  public_id: string
  title: string
  description: string | null
  thank_you_message: string
  is_active: boolean
  collect_contact: boolean
  created_at: ISODateTime
  updated_at: ISODateTime
  questions: Question[]
}

export interface FormSummary {
  id: number
  public_id: string
  title: string
  is_active: boolean
  created_at: ISODateTime
  updated_at: ISODateTime
  question_count: number
  response_count: number
  last_response_at: ISODateTime | null
}

export interface FormCreateRequest {
  title: string
  description?: string | null
  thank_you_message?: string
  collect_contact?: boolean
  template?: FormTemplate
  questions?: QuestionInput[]
}

export interface FormUpdateRequest {
  title: string
  description: string | null
  thank_you_message: string
  is_active: boolean
  collect_contact: boolean
  questions: QuestionInput[]
}

/* ------------------------------------------------------------------ */
/* Sharing                                                            */
/* ------------------------------------------------------------------ */

export interface ShareInfo {
  public_url: string
  qr_png_url: string
  qr_svg_url: string
}

export type QrFormat = 'png' | 'svg'

/* ------------------------------------------------------------------ */
/* Public form + responses                                            */
/* ------------------------------------------------------------------ */

export interface PublicForm {
  public_id: string
  title: string
  description: string | null
  collect_contact: boolean
  questions: Question[]
}

export type ResponseSource = 'qr' | 'link'

export interface AnswerInput {
  question_id: number
  value_text?: string | null
  value_number?: number | null
  value_choices?: string[] | null
}

export interface PublicResponseRequest {
  answers: AnswerInput[]
  respondent_name?: string | null
  respondent_email?: string | null
  source?: ResponseSource
  /** Honeypot — must stay empty for real submissions. */
  website?: string
}

export interface PublicResponseCreated {
  thank_you_message: string
}

export type SentimentLabel = 'positive' | 'neutral' | 'negative' | 'mixed'
export type SentimentStatus = 'pending' | 'completed' | 'failed' | 'skipped'

export const SENTIMENT_LABELS: readonly SentimentLabel[] = [
  'positive',
  'neutral',
  'negative',
  'mixed',
] as const

export interface ResponseSummary {
  id: number
  form_id: number
  form_title: string
  submitted_at: ISODateTime
  source: ResponseSource | null
  respondent_name: string | null
  sentiment_status: SentimentStatus
  sentiment_label: SentimentLabel | null
  sentiment_score: number | null
  sentiment_summary: string | null
  /** First rating answer (1-5), if any. */
  rating: number | null
  /** First NPS answer (0-10), if any. */
  nps: number | null
  /** First 140 chars of the first text answer. */
  excerpt: string | null
}

export interface ResponseAnswer {
  question_id: number
  question_label: string
  question_type: QuestionType
  value_text: string | null
  value_number: number | null
  value_choices: string[] | null
}

export interface ResponseDetail extends ResponseSummary {
  respondent_email: string | null
  key_topics: string[] | null
  analyzed_at: ISODateTime | null
  answers: ResponseAnswer[]
}

export interface ResponseListParams {
  page?: number
  /** ≤ 100, default 20. */
  page_size?: number
  sentiment?: SentimentLabel
  date_from?: ISODate
  date_to?: ISODate
  min_rating?: number
  q?: string
}

export type ResponseList = Paginated<ResponseSummary>

/* ------------------------------------------------------------------ */
/* Analytics                                                          */
/* ------------------------------------------------------------------ */

export interface AnalyticsParams {
  form_id?: number
  date_from?: ISODate
  date_to?: ISODate
}

export interface SentimentCounts {
  positive: number
  neutral: number
  negative: number
  mixed: number
  unanalyzed: number
}

export interface AnalyticsOverview {
  total_responses: number
  avg_rating: number | null
  nps: number | null
  positive_pct: number | null
  sentiment_counts: SentimentCounts
  responses_change_pct: number | null
}

export interface TrendPoint {
  date: ISODate
  responses: number
  positive: number
  neutral: number
  negative: number
  mixed: number
  avg_rating: number | null
}

export interface AnalyticsTrends {
  points: TrendPoint[]
}

export interface TopicStat {
  topic: string
  count: number
  positive: number
  neutral: number
  negative: number
  mixed: number
}

export interface AnalyticsTopics {
  topics: TopicStat[]
}

export interface RecentNegativeParams extends AnalyticsParams {
  limit?: number
}
