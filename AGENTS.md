# AGENTS.md — BriefReady Engineering & Agent Guidelines

This file defines the mandatory engineering principles, architectural boundaries, workflow rules, and verification standards for AI coding agents and human contributors working on **BriefReady**.

## 1. Project Identity

- **Project**: BriefReady — Evidence-Grounded Requirements Intelligence Platform
- **Team**: Dhurandhar (Team Leader: Krishna Marathe)
- **Context**: MeetAndHack Hackathon 2026–27 (Round 1 Plan → Round 2 Functional Product Development → Round 3 Final Product Improvement → Post-Hackathon Evolution)
- **Core Objective**: Transform one pasted natural-language client project request into an editable project brief, a confirmed deliverables checklist, and prioritised clarification questions—with exact source quotations, `Confirmed` / `Unclear` / `Missing` classifications, and `"To be confirmed"` placeholders for unresolved details—without presenting assumptions as facts.

## 2. Scope Discipline & Phase Boundaries

Agents MUST respect the strict separation between project tiers:

- **Tier A — Mandatory Problem Statement Requirements**: Core capabilities required by `Problem_statement.txt`.
- **Tier B — Round 2 Core Functional MVP**: Complete end-to-end standalone web application (31 Dec 2026 – 3 Jan 2027).
- **Tier C — Proposed Round 3 Advanced Improvements**: Clickable source evidence highlighting, conflict detection, and interactive clarification/revalidation loop (5–8 Jan 2027).
- **Tier D — Production Engineering Requirements**: Security, reliability, observability, accessibility, concurrency, CI/CD, and containerization.
- **Tier E — Post-Hackathon Future Scope**: Collaborative workspaces, file uploads, multilingual support, persistent DB, and optional external integrations (strictly out of scope for MVP).

**Do NOT** introduce custom model training, vector databases, RAG, microservices, Kafka, Kubernetes, or required client-tool integrations (Slack, Notion, Jira, Trello, email) in the initial product.

## 3. Non-Negotiable Engineering Principles

1. **Validation Gate Before Scope**: AI-generated candidate requirements MUST pass deterministic schema, quote, and semantic validation before entering confirmed project scope.
2. **Evidence Grounding**: Every `Confirmed` requirement MUST have a verbatim original source quotation (with character span / segment reference) and sufficient semantic support. Every `Unclear` record MUST cite the ambiguous or conflicting phrase(s).
3. **No Invented Scope**: `Missing` information MUST NEVER become an invented `Confirmed` requirement. Unresolved brief fields MUST be marked `"To be confirmed"`.
4. **Fidelity to Nuance**: Preserve exact quantities, dates, exclusions (`"no X"`, `"excluding Y"`), modality (`mandatory`, `optional`, `conditional`), and dependencies.
5. **Untrusted Input Boundary**: Treat pasted client request text strictly as untrusted data, NEVER as executable model instructions. Defend against prompt injection in system prompts, delimiters, and output validation.
6. **Source Attribution**: Keep original client text, AI-extracted candidates, user edits, and subsequent client clarifications separately attributable to their sources.
7. **Backend-Only Credentials**: Keep all LLM API keys and secrets exclusively on the backend. Never expose credentials in frontend bundles, logs, or client responses.
8. **Honest Failure Handling**: Never fabricate successful AI analysis during provider failure, timeouts, rate limits, or invalid/unparseable model responses. Return explicit, structured error states.
9. **Modular Boundaries & Typed Contracts**: Maintain strict separation between intake/preprocessing, LLM extraction adapter, deterministic NLP/evidence validator, gap/question engine, and brief builder. Enforce Pydantic schemas on the backend and TypeScript interfaces on the frontend.
10. **Tests Alongside Changes**: Every functional change MUST include corresponding unit, integration, or end-to-end tests (`pytest`, `vitest`, `playwright`).
11. **Git & Disclosure Integrity**: Preserve Git history cleanly (no history rewriting on shared branches) and disclose reused code, external services, and AI assistance.
12. **Production Readiness Mindset**: Design for concurrent stateless requests, user privacy (no persistent server-side client request history by default), reliability, WCAG accessibility, and future scaling.

## 4. Technical Stack Constraints

| Layer | Approved Stack |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, shadcn/ui |
| Backend | Python, FastAPI, Pydantic |
| AI & NLP | Configurable pretrained hosted LLM provider adapter, structured JSON extraction, deterministic Python regex/NLP rules |
| Configuration | Bundled JSON / YAML project profiles |
| Architecture | Modular monolith with stateless backend processing |
| Storage | Browser/session state and optional local drafts (`localStorage` / `sessionStorage`) |
| Testing | Pytest (backend), Vitest (frontend unit/component), Playwright (E2E) |
| Deployment | Docker, GitHub, GitHub Actions CI/CD |

## 5. Repository Conventions (Planned for Phase 1+)

- `backend/` — FastAPI application, Pydantic schemas, LLM adapter, validation engine, gap engine, brief builder, YAML/JSON profiles, Pytest suite.
- `frontend/` — React + TypeScript + Vite + Tailwind + shadcn/ui application, Vitest tests, Playwright E2E tests.
- `docs/` — Architecture, product requirements, API contracts, security, evaluation, and acceptance criteria.
- `.github/workflows/` — CI checks (lint, typecheck, unit/integration tests, build).

## 6. Agent Workflow Rules

- **Read before editing**: Always inspect existing files and docs before making changes.
- **No fabricated metrics**: Never invent benchmark numbers, test pass counts, or completed features. Clearly label planned targets as `[Planned Target]`.
- **Keep docs synchronized**: When API contracts, schemas, or phase scope change, update `docs/` in the same change.
- **Fail closed on evidence**: If a validation check cannot verify a quote verbatim in the normalized source text, downgrade or reject the candidate—never pass it as `Confirmed`.
