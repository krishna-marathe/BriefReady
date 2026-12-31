# Deployment Guide — BriefReady (Round 2 Preparation)

## 1. Deployment Architecture

BriefReady consists of two services:
1. **Frontend (`frontend/`)**: Static React + Vite SPA served via Nginx (container) or static CDN (e.g., Vercel, Netlify, Cloudflare Pages).
2. **Backend (`backend/`)**: Stateless FastAPI + Uvicorn ASGI service requiring Python 3.11+.

> [!IMPORTANT]
> Do not publicly deploy BriefReady as a completed AI product until live hosted LLM credentials (`LLM_PROVIDER`, `LLM_MODEL`, `LLM_API_KEY`) have been configured and verified with live smoke tests.

---

## 2. Environment Variables

### Backend (`backend/.env`)
| Variable | Required | Default | Notes |
|---|---|---|---|
| `ENVIRONMENT` | Yes | `development` | Set `production` in live deployments (disables `/docs` unless `ENABLE_DOCS=true`) |
| `ALLOWED_ORIGINS` | Yes | `http://localhost:5173,...` | Explicit origin allowlist; never use `*` in production |
| `LLM_PROVIDER` | For `/analyze` | `""` | `adaption` (primary), `openai`, `gemini`, or `ollama` (local) |
| `LLM_MODEL` | For `/analyze` | `""` | Verified model ID (e.g. `qwen4-35b-a3b` on Adaption) |
| `LLM_API_KEY` | Hosted providers | `""` | Backend-only secret (not required for local `ollama`) |
| `LLM_TIMEOUT_SECONDS` | No | `25` | Upstream LLM call timeout |
| `REQUEST_TIMEOUT_SECONDS` | No | `40` | Total backend analysis deadline |
| `LLM_MAX_CONCURRENT_REQUESTS` | No | `5` | Bounded concurrency semaphore |
| `LLM_MAX_RPM` | No | `20` | Global outbound provider RPM budget across concurrent requests |
| `ANALYSIS_RATE_LIMIT_PER_MINUTE` | No | `20` | In-process per-IP limit (use Redis/gateway for multi-instance) |
| `TRUSTED_PROXY_HEADERS` | No | `false` | Set `true` only behind a trusted reverse proxy |

### Frontend (`frontend/.env.local` / build args)
| Variable | Required | Default | Notes |
|---|---|---|---|
| `VITE_API_BASE_URL` | Yes | `http://127.0.0.1:8000` | Use `same-origin` in Docker (Nginx proxies `/api/` to `backend:8000`) |
| `VITE_API_TIMEOUT_MS` | No | `45000` | Exceeds backend `40s` analysis deadline so `504` responses surface cleanly |

---

## 3. Hosting & Security Checklist

1. **HTTPS**: Terminate TLS at the reverse proxy / CDN / cloud load balancer.
2. **Health Checks**: Configure platform health checks against `GET /api/v1/health` (expected `200 OK`, `{"status": "ok"}`).
3. **Resource Limits**: Enforce container memory/CPU limits and keep `MAX_REQUEST_BODY_BYTES=65536` and `MAX_PROJECT_REQUEST_CHARS=20000`.
4. **SPA Routing**: Ensure static hosting rewrites unknown routes (`/workspace`, `/help`, `/privacy`) to `/index.html` (already configured in `frontend/Dockerfile` Nginx config).
5. **Docker Compose**:
   ```powershell
   docker compose config
   docker compose up --build
   ```
   Stop with `docker compose down`.

---

## 4. Troubleshooting

- **`503 PROVIDER_NOT_CONFIGURED`**: `LLM_PROVIDER`, `LLM_MODEL`, or `LLM_API_KEY` is missing on the backend.
- **CORS errors in browser**: Verify `ALLOWED_ORIGINS` on the backend matches the exact frontend origin (scheme + host + port).
- **429 `RATE_LIMITED`**: In-process per-IP limit reached; wait 60s or adjust `ANALYSIS_RATE_LIMIT_PER_MINUTE`.
