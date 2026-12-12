# FeedbackHub - Shared Build Contract

> Every agent reads this before writing code. It overrides the generic examples in `skills/*.md` where they differ.
> Root: `C:\Users\sande\Downloads\Vinod\AI Learnings\Claude_learnings`

---

## 1. Local environment (Windows)

- **Python:** `backend\.venv\Scripts\python.exe` (3.12, all of `backend/requirements-dev.txt` already installed). Run tools as `.venv\Scripts\python.exe -m pytest`, `-m ruff`, `-m mypy`, `-m alembic` from `backend\`. Do not create another venv. If you truly need a new package, add it to `requirements.txt`, install it into this venv, and say so in your report.
- **Node:** v26 in `C:\Program Files\nodejs`. New shells may not have it on PATH: prepend it (`$env:Path = "C:\Program Files\nodejs;" + $env:Path` in PowerShell, or `export PATH="/c/Program Files/nodejs:$PATH"` in bash).
- **No Docker and no PostgreSQL** are installed. Write Docker/Postgres config, but run everything locally on **SQLite**. Never start long-running servers (uvicorn, vite dev) in the foreground; if you must smoke-test, start it in the background and stop it.
- All code must run on **both PostgreSQL (prod) and SQLite (local/tests)**.

## 2. Backend conventions

- SQLAlchemy **2.0 typed style**: `class Base(DeclarativeBase)`, `Mapped[...]`, `mapped_column(...)`. Sync `Session`.
- Route handlers that use the DB are plain `def` (FastAPI runs them in a threadpool). Only the sentiment Claude call is async.
- JSON columns: `JSON().with_variant(JSONB(), "postgresql")` (export as `JSONType` from `app/models/base.py`).
- Enums: Python `str, enum.Enum` + `sa.Enum(MyEnum, native_enum=False, length=20, values_callable=lambda e: [m.value for m in e])`.
- Timestamps: timezone-aware UTC (`DateTime(timezone=True)`, `server_default=func.now()`); in Python use `datetime.now(timezone.utc)`.
- Every API route is under `/api/v1`. Errors: `{"detail": "message"}` (FastAPI default), including 429 (`Too many requests. Please try again later.` + `Retry-After` seconds) and 413 (`Request body too large`, bodies > 64 KiB). 404 (never 403) for another user's resources.
- Use `logging`, never `print()`. Never log feedback text, passwords, or tokens.
- JWT: **PyJWT** (`import jwt`), HS256. Passwords: **`bcrypt`** package directly (`bcrypt.hashpw/checkpw`), not passlib.
- Rate limiting: `slowapi`; the shared `limiter` lives in `app/rate_limit.py`, keyed by client IP; disabled when `settings.RATE_LIMIT_ENABLED` is false (tests may toggle it).

### `app/config.py` - `settings` fields (pydantic-settings, reads `.env`)
| Field | Type | Default |
|-------|------|---------|
| ENVIRONMENT | str | "development" |
| DATABASE_URL | str | "sqlite:///./feedbackhub.db" |
| SECRET_KEY | str | "dev-only-secret-change-me-in-production-0123456789" |
| ALGORITHM | str | "HS256" |
| ACCESS_TOKEN_EXPIRE_MINUTES | int | 30 |
| REFRESH_TOKEN_EXPIRE_DAYS | int | 7 |
| IP_HASH_SALT | str | "dev-salt-change-me" |
| PUBLIC_APP_URL | str | "http://localhost:5173" |
| CORS_ORIGINS | list[str] (comma-separated in env) | ["http://localhost:5173", "http://localhost:3000"] |
| ANTHROPIC_API_KEY | str \| None | None |
| ANTHROPIC_MODEL | str | "claude-opus-5-5" |
| RATE_LIMIT_ENABLED | bool | True |
| SENTIMENT_MAX_CONCURRENCY | int (≥1) | 4 (max concurrent Claude calls per process) |
| SENTIMENT_DAILY_LIMIT_PER_USER | int (≥0) | 500 (Claude analyses per account per UTC day; beyond it → `skipped` with rating-derived label) |

### `app/database.py` - exports `engine`, `SessionLocal`, `Base`, `get_db`
SQLite: `connect_args={"check_same_thread": False}` and a `connect` event that runs `PRAGMA foreign_keys=ON`.

### File ownership
| File(s) | Owner |
|---------|-------|
| `app/database.py`, `app/models/*`, `alembic/*`, `alembic.ini` | DATABASE-AGENT |
| `app/main.py`, `app/config.py`, `app/dependencies.py`, `app/exceptions.py`, `app/rate_limit.py`, package `__init__.py` files, router stubs | BACKEND foundation, then each module agent owns **only its own** router/schema/service files |
| `app/routers/auth.py`, `app/schemas/auth.py`, `app/services/auth_service.py`, `app/auth/*` | Auth module |
| `app/routers/forms.py`, `app/schemas/form.py`, `app/services/form_service.py`, `app/services/form_templates.py` | Forms module |
| `app/routers/share.py`, `app/schemas/share.py`, `app/services/qr_service.py` | Sharing module |
| `app/routers/public.py`, `app/routers/responses.py`, `app/schemas/response.py`, `app/services/response_service.py` | Collect module |
| `app/services/sentiment_service.py`, `app/schemas/sentiment.py`, `app/tasks.py` | Sentiment module |
| `app/routers/analytics.py`, `app/schemas/analytics.py`, `app/services/analytics_service.py` | Analytics module |

`main.py` includes every router from the start (stubs return nothing yet), so module agents never edit `main.py`.

## 3. API contract (JSON is snake_case everywhere; frontend types use the same names)

### Auth
- `POST /auth/register` `{email, password (8-128 chars and ≤72 bytes UTF-8), full_name?}` → 201 `TokenPair` (5/minute)
- `POST /auth/login` `{email, password}` (JSON body, not form) → `TokenPair`; 401 on bad creds
- `POST /auth/refresh` `{refresh_token}` → `TokenPair` (old one revoked atomically; presenting a revoked token revokes all of the user's refresh tokens → 401; 30/minute)
- `POST /auth/logout` `{refresh_token}` → 204
- `GET /auth/me` → `User`; `PUT /auth/me` `{full_name?, current_password?, new_password? (8-128 chars, ≤72 bytes)}` → `User` (a password change revokes all refresh tokens)
- `TokenPair` = `{access_token, refresh_token, token_type: "bearer", user: User}`
- `User` = `{id, email, full_name, created_at}`
- Auth header: `Authorization: Bearer <access_token>`. Dependency: `get_current_user` in `app/dependencies.py`.

### Forms
- `QuestionType` = `"rating" | "nps" | "short_text" | "long_text" | "single_choice" | "multi_choice"`
- `Question` = `{id, position, type, label, help_text, required, options: string[] | null}`
- `QuestionInput` = same without `id` (`id` optional: when given and it belongs to the form, the question is updated in place, else created)
- `Form` = `{id, public_id, title, description, thank_you_message, is_active, collect_contact, created_at, updated_at, questions: Question[]}`
- `FormSummary` = `{id, public_id, title, is_active, created_at, updated_at, question_count, response_count, last_response_at}`
- `GET /forms` → `FormSummary[]` (newest first)
- `POST /forms` `{title, description?, thank_you_message?, collect_contact?, template?: "blank"|"restaurant"|"retail"|"service"|"event", questions?: QuestionInput[]}` → 201 `Form` (template questions used when `questions` omitted)
- `GET /forms/{id}` → `Form`
- `PUT /forms/{id}` `{title, description, thank_you_message, is_active, collect_contact, questions: QuestionInput[]}` → `Form`. Questions removed from the list are deleted if they have no answers, else archived (`is_archived=true`, hidden everywhere except old answers).
- `DELETE /forms/{id}` → 204; `POST /forms/{id}/duplicate` → 201 `Form` (title + " (copy)")
- Limits: title 1-120, description ≤500, thank_you_message ≤300 (default "Thank you for your feedback!"), 1-20 questions, label 1-200, choice options 2-10 each 1-100 chars, options must be null for non-choice types.

### Sharing
- `GET /forms/{id}/share` → `{public_url, qr_png_url, qr_svg_url}` (`public_url` = `{PUBLIC_APP_URL}/f/{public_id}`; QR URLs are absolute API URLs built from the request base URL)
- `GET /forms/{id}/qr?format=png|svg&scale=1..20 (default 10)` → image bytes, encodes `{public_url}?src=qr`, `Content-Disposition: attachment; filename="feedbackhub-{public_id}.{ext}"`. Requires auth (frontend fetches it as a blob with the token).

### Public + responses
- `GET /public/forms/{public_id}` → `PublicForm` = `{public_id, title, description, collect_contact, questions: Question[]}` (non-archived only); 404 unknown; 410 inactive.
- `POST /public/forms/{public_id}/responses` `{answers: [{question_id, value_text?, value_number?, value_choices?}], respondent_name?, respondent_email?, source?: "qr"|"link", website?: string}` → 201 `{thank_you_message}`. 10/minute per IP per form. `website` non-empty = honeypot → return 201 but store nothing. 422 on invalid answers (missing required, wrong type, rating outside 1-5, nps outside 0-10, unknown option, text > 2000 chars for long_text / 200 for short_text).
- `SentimentLabel` = `"positive"|"neutral"|"negative"|"mixed"`; `SentimentStatus` = `"pending"|"completed"|"failed"|"skipped"`
- `ResponseSummary` = `{id, form_id, form_title, submitted_at, source, respondent_name, sentiment_status, sentiment_label, sentiment_score, sentiment_summary, rating: number|null, nps: number|null, excerpt: string|null}` (`rating`/`nps` = first such answer; `excerpt` = first 140 chars of first text answer)
- `ResponseDetail` = ResponseSummary + `{respondent_email, key_topics: string[]|null, analyzed_at, answers: [{question_id, question_label, question_type, value_text, value_number, value_choices}]}`
- `GET /forms/{id}/responses?page=1&page_size=20(≤100)&sentiment=&date_from=&date_to=&min_rating=&q=` → `{items: ResponseSummary[], total, page, page_size}` (newest first; `q` searches text answers, case-insensitive)
- `GET /responses/{id}` → `ResponseDetail`; `DELETE /responses/{id}` → 204
- `POST /responses/{id}/analyze` → 202 `ResponseDetail` (status reset to pending, task queued; 5/minute). 409 `Analysis already in progress` when the response is `pending` and either its analysis is running in this process or it was submitted < 5 minutes ago and never analysed.

### Analytics (all optional query params: `form_id`, `date_from`, `date_to` as ISO dates; default last 30 days incl. today, all my forms)
- `GET /analytics/overview` → `{total_responses, avg_rating: number|null, nps: number|null, positive_pct: number|null, sentiment_counts: {positive, neutral, negative, mixed, unanalyzed}, responses_change_pct: number|null}` (`change` vs. the previous period of equal length; null when previous = 0)
- `GET /analytics/trends` → `{points: [{date, responses, positive, neutral, negative, mixed, avg_rating}]}` one point per day, zero-filled
- `GET /analytics/topics` → `{topics: [{topic, count, positive, neutral, negative, mixed}]}` top 10 by count
- `GET /analytics/recent-negative?limit=5` → `ResponseSummary[]`
- NPS = round(100 × (promoters 9-10 − detractors 0-6) / nps answers). `avg_rating` rounded to 2 dp.

## 4. Frontend conventions

- Vite + React 18/19 + TS strict, React Router v6+, TanStack Query, axios, Tailwind v4 (`@tailwindcss/vite`), shadcn/ui (components in `src/components/ui/`), lucide-react, Recharts, react-hook-form + zod, @dnd-kit for reordering, sonner for toasts.
- Path alias `@/` → `src/`. API base: `import.meta.env.VITE_API_URL` (default `http://localhost:8000`) + `/api/v1`.
- Tokens in `localStorage` (`fh_access`, `fh_refresh`); axios interceptor refreshes once on 401 then logs out.
- All API types live in `src/types/api.ts` (generated from section 3 by the foundation agent). Each module has `src/services/<module>Service.ts` and `src/hooks/use<Module>.ts` (TanStack Query).
- Route → page file (foundation creates placeholders; module agents replace only their own):

| Route | File | Module | Layout |
|-------|------|--------|--------|
| /login | pages/auth/LoginPage.tsx | Auth | public |
| /register | pages/auth/RegisterPage.tsx | Auth | public |
| /profile | pages/auth/ProfilePage.tsx | Auth | app |
| /forms | pages/forms/FormsListPage.tsx | Forms | app |
| /forms/new | pages/forms/NewFormPage.tsx | Forms | app |
| /forms/:id/edit | pages/forms/FormBuilderPage.tsx | Forms | app |
| /forms/:id/share | pages/share/SharePage.tsx | Sharing | app |
| /forms/:id/responses | pages/responses/ResponsesPage.tsx | Collect | app |
| /responses/:id | pages/responses/ResponseDetailPage.tsx | Collect | app |
| /f/:publicId | pages/public/PublicFormPage.tsx | Collect | bare |
| /f/:publicId/thanks | pages/public/ThanksPage.tsx | Collect | bare |
| /dashboard (and / redirect) | pages/dashboard/DashboardPage.tsx | Analytics | app |
| /settings | pages/settings/SettingsPage.tsx | Analytics | app |

- Shared UI that every module may use (foundation creates): `components/layout/AppLayout.tsx` (sidebar: Dashboard, Forms, Settings; user menu with Profile/Logout), `components/auth/ProtectedRoute.tsx`, `components/common/SentimentBadge.tsx`, `components/common/EmptyState.tsx`, `components/common/PageHeader.tsx`, `components/common/LoadingState.tsx`, `components/common/ErrorState.tsx`, plus the modern components from `skills/FRONTEND.md` (GlassCard, GradientButton, PageWrapper, AnimatedList) restyled for Tailwind.
- Visual direction: clean, calm SaaS; neutral background, one indigo/violet accent, generous spacing; the public form is mobile-first (375px) with large tap targets.
