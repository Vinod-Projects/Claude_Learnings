# MicroSaaS Template

> **Clone. Define. Build.** Full-stack SaaS in minutes.

---

## Quick Start

```bash
# 1. Clone
git clone https://github.com/manojkanur/MicroSaaS-Template-Private.git my-saas
cd my-saas

# 2. Define your product
# Edit INITIAL.md with your product details

# 3. Generate blueprint
/generate-prp INITIAL.md

# 4. Build with parallel agents
/execute-prp PRPs/[name]-prp.md
```

---

## What You Get

- FastAPI backend with JWT + Google OAuth
- React frontend with modern UI (Framer Motion)
- PostgreSQL database with migrations
- Docker + CI/CD ready
- 80%+ test coverage

---

## How It Works

```
INITIAL.md → /generate-prp → PRP blueprint → /execute-prp → Full App

Phase 1 (Parallel):
├─ DATABASE-AGENT  → Models + migrations
├─ BACKEND-AGENT   → API structure
├─ FRONTEND-AGENT  → React setup
└─ DEVOPS-AGENT    → Docker + CI

Phase 2 (Per Module):
├─ Backend endpoints
└─ Frontend pages

Phase 3 (Parallel):
├─ TEST-AGENT      → 80%+ coverage
└─ REVIEW-AGENT    → Security audit
```

---

## Files

| File | Purpose |
|------|---------|
| `INITIAL.md` | Define your product |
| `CLAUDE.md` | Project rules |
| `skills/*.md` | Code patterns (5 files) |
| `agents/*.md` | Agent definitions |
| `.claude/commands/` | Custom commands |

---

## Skills (5 files)

| Skill | Contains |
|-------|----------|
| `BACKEND.md` | FastAPI + JWT + OAuth + Errors |
| `FRONTEND.md` | React + UI Kit + API integration |
| `DATABASE.md` | SQLAlchemy + Alembic |
| `TESTING.md` | pytest + Vitest |
| `DEPLOYMENT.md` | Docker + GitHub Actions |

---

## Commands

| Command | Description |
|---------|-------------|
| `/setup-project` | Interactive wizard |
| `/generate-prp` | Create implementation blueprint |
| `/execute-prp` | Build with parallel agents |

---

## Tech Stack

- **Backend:** FastAPI + Python 3.11+
- **Frontend:** React + TypeScript + Vite
- **Database:** PostgreSQL + SQLAlchemy
- **Auth:** JWT + Google OAuth
- **UI:** Chakra UI or Tailwind + Framer Motion
- **Deploy:** Docker + GitHub Actions

---

## Example

```bash
# Define an invoice SaaS in INITIAL.md:
# - Module: Invoices (CRUD)
# - Module: Clients (CRUD)
# - Module: Dashboard

/generate-prp INITIAL.md
# Creates PRPs/invoice-saas-prp.md

/execute-prp PRPs/invoice-saas-prp.md
# 4 agents build in parallel
# ~20-30 minutes for complete app
```

---

## Output Structure

```
my-saas/
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── models/
│   │   ├── routers/
│   │   ├── services/
│   │   └── auth/
│   ├── alembic/
│   └── tests/
├── frontend/
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── hooks/
│       └── services/
├── docker-compose.yml
└── .github/workflows/
```

---

## Run Locally

```bash
# Backend
cd backend
pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload

# Frontend
cd frontend
npm install
npm run dev

# Docker
docker-compose up -d
```

---

## FeedbackHub - Running locally

FeedbackHub is a FastAPI backend (`backend/`), a React + Vite frontend (`frontend/`), and PostgreSQL in production. Locally you can run it without Docker on SQLite, or as a full stack with Docker Compose.

### Option A: without Docker (SQLite)

**Backend** (Python 3.12):

```bash
cd backend
python -m venv .venv
# Windows:      .venv\Scripts\activate
# macOS/Linux:  source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env            # Windows: copy .env.example .env
alembic upgrade head            # creates backend/feedbackhub.db
uvicorn app.main:app --reload   # http://localhost:8000  (docs at /docs, health at /health)
```

Checks: `ruff check .`, `mypy app`, `pytest --cov=app --cov-fail-under=80`.

**Frontend** (Node 22+), in a second terminal:

```bash
cd frontend
npm install
npm run dev                     # http://localhost:5173
```

The frontend calls `VITE_API_URL` (default `http://localhost:8000`). To change it, create `frontend/.env` with `VITE_API_URL=...`.

### Option B: with Docker

```bash
cp backend/.env.example backend/.env   # optional, but needed for secrets / the Claude key
docker compose up --build
```

- Frontend (nginx): http://localhost:3000
- API: http://localhost:8000 (`/health`, `/docs`)
- PostgreSQL 16: `localhost:5432`, user/password/db `feedbackhub` (data in the `postgres_data` volume)

The backend container runs `alembic upgrade head` on start. Compose sets `DATABASE_URL`, `PUBLIC_APP_URL=http://localhost:3000` and `CORS_ORIGINS` for you; everything else comes from `backend/.env`.

### VPS deployment behind Traefik

This deployment uses the existing Traefik Docker provider and HTTPS certificate resolver. It requires Docker Compose 2.24.4 or newer, a DNS A record pointing the app hostname to the VPS, and Traefik entrypoint/resolver names matching the values in `.env`.

On the VPS, clone the repository and create `.env` from the example. Set the real hostname and three production secrets; generate each secret locally on the VPS with `openssl rand -hex 32`. Do not commit or share `.env`. Set `TRAEFIK_ENTRYPOINT` and `TRAEFIK_CERT_RESOLVER` to the names configured in Traefik.

The backend and frontend ports are not published to the public host in this mode. Traefik routes `https://APP_DOMAIN/api/*` to FastAPI and other paths to the React app. The API URL, CORS origin, and public share-link URL must all use the same HTTPS hostname.

Create the images and containers, then find the gateway address of the Compose network:

```bash
cp .env.vps.example .env
chmod 600 .env
docker compose -f docker-compose.yml -f docker-compose.vps.yml config --quiet
docker compose -f docker-compose.yml -f docker-compose.vps.yml build
docker compose -f docker-compose.yml -f docker-compose.vps.yml create
docker network inspect feedbackhub_default --format '{{range .IPAM.Config}}{{.Gateway}}{{end}}'
```

Set `FORWARDED_ALLOW_IPS` in `.env` to that gateway address. This is the host-side address Traefik uses to reach the app containers; Uvicorn uses it to accept forwarded client IPs. Then start the stack and inspect its logs:

```bash
docker compose -f docker-compose.yml -f docker-compose.vps.yml up -d
docker compose -f docker-compose.yml -f docker-compose.vps.yml logs --tail=100 backend frontend
```

Verify `https://APP_DOMAIN/` and `https://APP_DOMAIN/health`. Without `ANTHROPIC_API_KEY`, feedback collection still works but sentiment analysis is skipped. The VPS override uses Compose's `!override` tag to remove the base file's published ports; do not omit it when deploying behind Traefik.

Hot-reload dev stack (Vite on http://localhost:5173, uvicorn `--reload`, source mounted):

```bash
docker compose -f docker-compose.dev.yml up --build
```

Stop with `docker compose down` (add `-v` to delete the database volume).

### Environment variables

All backend settings are documented in `backend/.env.example` (the root `.env.example` lists the same plus `VITE_API_URL`):

| Variable | Default | Purpose |
|----------|---------|---------|
| `ENVIRONMENT` | `development` | Runtime environment name |
| `DATABASE_URL` | `sqlite:///./feedbackhub.db` | SQLAlchemy URL; PostgreSQL uses `postgresql+psycopg://...` |
| `SECRET_KEY` | `dev-only-secret-change-me-in-production-0123456789` | JWT signing key - **change in production** |
| `ALGORITHM` | `HS256` | JWT algorithm |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `30` | Access token lifetime |
| `REFRESH_TOKEN_EXPIRE_DAYS` | `7` | Refresh token lifetime |
| `IP_HASH_SALT` | `dev-salt-change-me` | Salt for hashing respondent IPs - **change in production** |
| `PUBLIC_APP_URL` | `http://localhost:5173` | Frontend base URL used in share links and QR codes |
| `CORS_ORIGINS` | `http://localhost:5173,http://localhost:3000` | Comma-separated allowed origins |
| `ANTHROPIC_API_KEY` | *(blank)* | Claude API key for sentiment analysis |
| `ANTHROPIC_MODEL` | `claude-opus-5-5` | Claude model used for analysis |
| `RATE_LIMIT_ENABLED` | `true` | Rate limiting on login and public submissions |
| `VITE_API_URL` | `http://localhost:8000` | Frontend: backend base URL (build time) |

Generate secrets with `python -c "import secrets; print(secrets.token_urlsafe(48))"`. Never commit `.env` files (they are git-ignored).

### Where to put `ANTHROPIC_API_KEY`

Put it in **`backend/.env`**:

```env
ANTHROPIC_API_KEY=sk-ant-...
```

This one file is used both by local uvicorn and by Docker Compose (`env_file: backend/.env`). Restart the backend after changing it. Without a key the app still works: responses are collected, but AI analysis is skipped (`sentiment_status = skipped`, with a label derived from the rating where there is one).
