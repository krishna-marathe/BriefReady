# Deployment Guide & Cloud Hosting Comparison — BriefReady

## 1. Cloud Hosting Comparison (Stateless Round 2 Architecture)

| Platform Option | Free Tier | Python / FastAPI & Docker | React / Vite SPA | Public HTTPS | Cold Start / Limitations | Expected Cost |
|---|---|---|---|---|---|---|
| **Option A (Recommended): Vercel (FE) + Render (BE)** | Yes (Hobby / Free Web Service) | Yes (`render.yaml` Docker runtime) | Yes (`vercel.json` + global CDN) | Yes (automatic) | Render free tier spins down after ~15m idle (~30–50s cold wake); `1` worker keeps in-memory rate limiters accurate | **\$0/mo** (MVP) |
| **Option B: Cloudflare Pages (FE) + Render (BE)** | Yes | Yes (Render Docker) | Yes (Cloudflare Pages) | Yes (automatic) | Same Render free cold start; requires manual SPA fallback config | **\$0/mo** (MVP) |
| **Option C: Fly.io (FE + BE)** | Free allowance (requires card) | Yes (Docker) | Yes (Nginx container) | Yes | Requires credit card on file even for free tier | **\$0–\$5/mo** |
| **Option D: Railway (FE + BE)** | Trial only (expires) | Yes | Yes | Yes | Free trial expires; Hobby plan ~\$5/mo | **~\$5/mo** |

### Recommended Architecture: **Vercel (Frontend SPA) + Render (Backend Docker)**
- **Why**: Zero-cost eligible, automatic HTTPS on both origins, zero database/Kubernetes complexity, native GitHub auto-deploy, and built-in environment secret managers.
- **Configs included**:
  - Frontend: `frontend/vercel.json` + `frontend/.env.production.example`
  - Backend: `render.yaml` + `backend/Dockerfile` + `backend/.env.production.example`

---

## 2. Step-by-Step Public Deployment (Option A)

### Step 1 — Deploy Backend on Render
1. Create a new **Blueprint** or **Web Service** in Render connected to `https://github.com/krishna-marathe/BriefReady` (branch `master`).
2. Render reads `render.yaml` (`rootDir: backend`, `runtime: docker`, `healthCheckPath: /api/v1/health`, `numInstances: 1`).
3. Set the two `sync: false` secrets in Render Dashboard:
   - `LLM_API_KEY` = your Adaption API key
   - `ALLOWED_ORIGINS` = `https://<your-vercel-domain>.vercel.app` (update after Step 2)
4. Verify `GET https://<your-render-service>.onrender.com/api/v1/health` returns `{"status": "ok"}`.

### Step 2 — Deploy Frontend on Vercel
1. Import `https://github.com/krishna-marathe/BriefReady` in Vercel with **Root Directory** = `frontend`.
2. Set build environment variable:
   - `VITE_API_BASE_URL` = `https://<your-render-service>.onrender.com`
   - `VITE_API_TIMEOUT_MS` = `75000` (accommodates Render free-tier cold start + Adaption inference)
3. Deploy. Vercel uses `frontend/vercel.json` for SPA rewrites and security headers.
4. Copy the live Vercel URL into Render's `ALLOWED_ORIGINS` and redeploy/save Render env.

---

## 3. Environment Variables Reference

### Backend (`backend/.env.production.example`)
- `ENVIRONMENT=production`, `ENABLE_DOCS=false`, `TRUSTED_PROXY_HEADERS=true`
- `ALLOWED_ORIGINS=https://your-briefready-frontend.vercel.app` (wildcard `*` rejected at startup)
- `LLM_PROVIDER=adaption`, `LLM_MODEL=qwen4-35b-a3b`, `LLM_API_KEY=<secret>`
- `LLM_TIMEOUT_SECONDS=25`, `REQUEST_TIMEOUT_SECONDS=40`, `LLM_MAX_RPM=20`, `ANALYSIS_RATE_LIMIT_PER_MINUTE=20`

### Frontend (`frontend/.env.production.example`)
- `VITE_API_BASE_URL=https://your-briefready-api.onrender.com`
- `VITE_API_TIMEOUT_MS=45000`

---

## 4. External-Device Verification Checklist (Post-Deployment)

Run these checks from a separate device (phone + laptop on external network) against the live public URL:

1. **HTTPS & TLS**: Confirm padlock / valid HTTPS certificate on both frontend and backend URLs.
2. **SPA Routing**: Open `https://<frontend>/workspace`, `/help`, and `/privacy` directly and refresh (F5) — no `404`.
3. **Connectivity**: Landing page shows `BriefReady API v0.1.0 (OK)` and `8 domain profiles loaded`.
4. **Consent & Privacy**: `Analyze Request` button is disabled until hosted-processing checkbox is checked; pasting a fake `sk-...` key returns `422 HIGH_SEVERITY_SENSITIVE_DATA`.
5. **Live Analysis**: Submit `"Build a modern three-page website with a contact form. Client will provide the logo. Add booking if the budget allows. No payment gateway. Need it ASAP."` and verify `Confirmed`, `Unclear`, `Missing`, `"To be confirmed"` sections, deliverables checklist, and `P1`/`P2` questions.
6. **Edit, Copy & Drafts**: Edit a brief section (`User Edited` badge appears), copy brief/questions, save & reopen a local draft, then delete it.
7. **Mobile Viewport**: Verify on mobile (`~360px`) with zero horizontal scroll.
