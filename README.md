# BriefReady

**Evidence-Grounded Requirements Intelligence Platform**

BriefReady turns one pasted natural-language client project request (from chat or email) into an editable project brief, a confirmed deliverables checklist, and a prioritised list of clarification questions—without presenting assumptions as facts.

> [!NOTE]
> **Current Status**: **BriefReady `v2.2.0`** released (Final Hackathon Release — Phases 0–6B). Live end-to-end deployment verified across **Vercel** (`https://briefready-chi-amber.vercel.app`) and **Render** (`https://briefready-feo3.onrender.com`) using **Adaption (`qwen4-35b-a3b`)**. Previous stable baselines preserved at tags `v2.1.0`, `v2.0.0`, and `v0.1.0-round2`. See [docs/release_notes_v2.2.md](./docs/release_notes_v2.2.md), [docs/final_submission_v2.2.md](./docs/final_submission_v2.2.md), and [docs/phase5f_release_readiness.md](./docs/phase5f_release_readiness.md) for actual evaluation metrics and limitations.

## Live Public Deployment

- **Frontend (Vercel Hobby)**: https://briefready-chi-amber.vercel.app
- **Backend API (Render Free Docker Web Service)**: https://briefready-feo3.onrender.com
- **Health Check**: https://briefready-feo3.onrender.com/api/v1/health
- **Hosted AI Provider**: Adaption (`qwen4-35b-a3b`)
- **Free-Tier Cold Start Note**: Render Free Web Services spin down after 15 minutes of inactivity; the first request after idle may take 30–50 seconds. The frontend is configured with `VITE_API_TIMEOUT_MS=75000` and displays a cold-start notice after 10 seconds.

---

## Why BriefReady?

Freelancers and small teams frequently receive informal project requests such as:
> *"Build a modern website with booking functionality. Need it ASAP."*

Guessing what "modern", "booking", or "ASAP" means—or silently inventing page counts, content ownership, and budgets—leads to scope creep, unpaid rework, and mismatched expectations.

BriefReady enforces an **evidence-first workflow**:
1. **Preserve the original request** verbatim alongside the review.
2. **Extract & classify** atomic requirements into `Confirmed`, `Unclear`, or `Missing`.
3. **Verify exact source quotes** before any item can enter confirmed scope.
4. **Generate an editable brief & checklist** using confirmed details only, marking unresolved fields as `"To be confirmed"`.
5. **Prioritise client questions** (`P1` / `P2` / `P3`) so teams resolve the highest-impact decisions first.
6. **Operate standalone** with zero required client-tool integrations.

---

## Planned Architecture & Tech Stack

- **Frontend**: React, TypeScript, Vite, Tailwind CSS, shadcn/ui
- **Backend**: Python, FastAPI, Pydantic (stateless modular monolith)
- **AI & NLP**: Configurable hosted LLM provider adapter + deterministic NLP rules + Pydantic & exact-quote validation gate
- **Configuration**: Bundled JSON/YAML project requirement profiles
- **Storage**: Browser/session state and optional local drafts (no persistent server-side client request history by default)
- **Testing**: Pytest, Vitest, Playwright
- **Deployment**: Docker, GitHub, CI/CD

---

## Documentation Index

| Document | Purpose |
|---|---|
| [AGENTS.md](./AGENTS.md) | Engineering principles, scope rules, and contributor/agent guidelines |
| [docs/product_requirements.md](./docs/product_requirements.md) | Tiered requirements (Mandatory, Round 2 MVP, Round 3, Production, Future) |
| [docs/feature_catalog.md](./docs/feature_catalog.md) | Detailed breakdown of the 8 core modules and Round 3/future features |
| [docs/architecture.md](./docs/architecture.md) | System architecture, pipeline stages, data flow, and technical decisions |
| [docs/api_contracts.md](./docs/api_contracts.md) | REST API endpoints, Pydantic/TypeScript schemas, and error contracts |
| [docs/development_plan.md](./docs/development_plan.md) | Phase-wise implementation roadmap, dependencies, and risk register |
| [docs/security.md](./docs/security.md) | Threat model, prompt-injection defense, privacy, and credential policy |
| [docs/evaluation_plan.md](./docs/evaluation_plan.md) | Success metrics, annotation protocol, and pilot testing plan |
| [docs/acceptance_criteria.md](./docs/acceptance_criteria.md) | Verifiable pass/fail criteria per phase and requirement tier |

---

## Local Development Setup (Windows PowerShell)

### A. Native Development

**1. Backend (FastAPI + Python 3.11)**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e ".[dev]"
Copy-Item .env.example .env
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**2. Frontend (React + Vite + TypeScript)** *(in a separate terminal)*
```powershell
cd frontend
npm install
Copy-Item .env.example .env.local
npm run dev
```
Open `http://127.0.0.1:5173` (API docs at `http://127.0.0.1:8000/docs`).

### B. Docker Compose Development
```powershell
docker compose up --build
```
- Frontend: `http://127.0.0.1:3000` (proxies `/api/` internally to `backend:8000`)
- Backend: `http://127.0.0.1:8001/api/v1/health` (override via `BACKEND_HOST_PORT` / `FRONTEND_HOST_PORT`)

### C. Stopping Services
- **Native**: Press `Ctrl+C` in each terminal.
- **Docker**: `docker compose down`

### D. Running Tests & Checks
```powershell
# Backend
cd backend
.\.venv\Scripts\ruff.exe check app tests
.\.venv\Scripts\pytest.exe -v

# Frontend
cd frontend
npm run lint
npm run typecheck
npm test
npm run build
```

---

## Team, Context & Disclosures

- **Team**: Dhurandhar
- **Team Leader**: Krishna Marathe
- **Event**: MeetAndHack Hackathon 2026–27
- **Source Inputs**: [Problem_statement.txt](./Problem_statement.txt) and [BriefRead_Dhurandhar_Krishna_Marathe.pdf](./BriefRead_Dhurandhar_Krishna_Marathe.pdf)
- **Disclosures**: Built using open-source frameworks (FastAPI, Pydantic, React, Vite, Tailwind CSS, Playwright) and AI coding assistance; hosted LLM inference is configurable via `LLM_PROVIDER` (no model weights trained).
