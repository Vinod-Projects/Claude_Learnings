# INITIAL.md - FeedbackHub Product Definition

> Build feedback forms, share them by QR code, collect customer reviews, and let AI sort them by sentiment.

---

## PRODUCT

**Name:** FeedbackHub

**Description:** A customer feedback SaaS for small businesses (cafés, salons, clinics, shops, event organisers). An owner builds a short feedback form, prints or shares its QR code, and customers answer on their phone without signing up. Every response is analysed by AI for sentiment and key topics, and a dashboard shows how customers feel over time.

**Target User:** Small business owners and managers who want honest customer feedback without paying for an enterprise survey tool.

**Type:** SaaS

---

## TECH STACK

| Layer | Choice |
|-------|--------|
| Backend | FastAPI + Python 3.11+ |
| Frontend | React + TypeScript + Vite |
| Database | PostgreSQL + SQLAlchemy 2.0 + Alembic |
| Auth | JWT (email/password, bcrypt) |
| UI | Tailwind CSS + shadcn/ui |
| AI | Claude API (`anthropic` Python SDK) |
| QR codes | `segno` (PNG + SVG) |
| Charts | Recharts |
| Payments | None (post-MVP) |

---

## MODULES

### Module 1: Authentication (Built-in)

**Models:** User, RefreshToken

**Endpoints:**
- POST /api/v1/auth/register, /auth/login, /auth/refresh, /auth/logout
- GET /api/v1/auth/me, PUT /api/v1/auth/me

**Pages:** /login, /register, /profile

---

### Module 2: Forms (feedback form builder)

**Description:** Create and edit feedback forms with rating, NPS, text and choice questions.

**Models:**
```
Form:
  - id, user_id (FK), public_id (unique, URL-safe, 10 chars)
  - title, description, thank_you_message
  - is_active: bool, collect_contact: bool
  - created_at, updated_at
Question:
  - id, form_id (FK), position: int
  - type: rating | nps | short_text | long_text | single_choice | multi_choice
  - label, help_text, required: bool, options: JSON (choices)
```

**Endpoints:**
```
GET    /api/v1/forms                  - List my forms (with response counts)
POST   /api/v1/forms                  - Create form (optionally from a template)
GET    /api/v1/forms/{id}             - Get form with questions
PUT    /api/v1/forms/{id}             - Update form + replace question list
DELETE /api/v1/forms/{id}             - Delete form
POST   /api/v1/forms/{id}/duplicate   - Duplicate form
```

**Pages:**
```
/forms            - List
/forms/new        - Create (pick a template or start blank)
/forms/{id}/edit  - Builder with live mobile preview
```

---

### Module 3: Sharing & QR Codes

**Description:** Each form gets a public link and a downloadable QR code.

**Endpoints:**
```
GET /api/v1/forms/{id}/share              - Public URL + QR URLs
GET /api/v1/forms/{id}/qr?format=png|svg  - QR image (link carries ?src=qr)
```

**Pages:**
```
/forms/{id}/share - Copy link, download PNG/SVG, printable QR card
```

---

### Module 4: Collect Reviews (public form + responses)

**Description:** Customers fill in the form without an account; owners browse responses.

**Models:**
```
Response:
  - id, form_id (FK), source: qr | link
  - respondent_name, respondent_email (optional)
  - ip_hash, submitted_at
  - sentiment fields (see Module 5)
Answer:
  - id, response_id (FK), question_id (FK)
  - value_text, value_number, value_choices: JSON
```

**Endpoints:**
```
GET    /api/v1/public/forms/{public_id}            - Public form (no auth)
POST   /api/v1/public/forms/{public_id}/responses  - Submit (no auth, rate limited)
GET    /api/v1/forms/{id}/responses                - List (paginated, filters)
GET    /api/v1/responses/{id}                      - Response detail
DELETE /api/v1/responses/{id}                      - Delete response
```

**Pages:**
```
/f/{public_id}         - Public mobile-first form
/f/{public_id}/thanks  - Thank-you screen
/forms/{id}/responses  - Responses table with filters
/responses/{id}        - Response detail
```

---

### Module 5: AI Sentiment Analysis

**Description:** Every response with free text is classified by Claude in the background.

**Fields on Response:**
```
sentiment_status: pending | completed | failed | skipped
sentiment_label: positive | neutral | negative | mixed
sentiment_score: float (-1.0 .. 1.0)
sentiment_summary: text (one sentence)
key_topics: JSON (up to 5 short topics, e.g. "wait time", "staff")
analyzed_at
```

**Endpoints:**
```
POST /api/v1/responses/{id}/analyze - Re-run analysis
```

---

### Module 6: Analytics Dashboard

**Endpoints:**
```
GET /api/v1/analytics/overview?form_id&from&to - Totals, avg rating, NPS, sentiment split
GET /api/v1/analytics/trends?form_id&from&to   - Responses and sentiment per day
GET /api/v1/analytics/topics?form_id&from&to   - Top topics with sentiment
```

**Pages:** /dashboard, /settings

---

## MVP SCOPE

Must Have:
- [x] User registration/login
- [ ] Form builder (rating, NPS, text, choice questions)
- [ ] Public form link + QR code download
- [ ] Anonymous response collection
- [ ] AI sentiment + topics on each response
- [ ] Analytics dashboard (totals, NPS, sentiment, trend, topics)

Post-MVP:
- Email alerts for negative feedback
- CSV export
- Plans and payments
- Custom branding (logo, colours)
- Forgot-password flow (needs an email service)

---

## ACCEPTANCE CRITERIA

- [ ] Users can register and log in; protected routes redirect to /login
- [ ] Users can create, edit, duplicate and delete forms
- [ ] Each form has a working public link and a scannable QR code (PNG + SVG)
- [ ] Anyone can submit a form without an account; inactive forms reject submissions
- [ ] Responses with text get a sentiment label, score, summary and topics within a minute
- [ ] Dashboard shows totals, average rating, NPS, sentiment split, trend and top topics
- [ ] Users only ever see their own forms and responses
- [ ] 80%+ backend test coverage
- [ ] Docker builds successfully

---

## RUN

```bash
/generate-prp INITIAL.md
/execute-prp PRPs/feedbackhub-prp.md
```
