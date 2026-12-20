# AetherOps — Autonomous Multi-Agent AI Operating Platform

AetherOps is an enterprise multi-agent AI platform uniting a streaming orchestrator chatbot, Agent Studio, RAG knowledge retrieval with document-level RBAC citations, sandboxed Virtual OS execution management (tuned for an initial **1 GB RAM Linux VM**), a Data Analytics CSV profiler, Microsoft Power BI integration studio, and human-in-the-loop governance.

## Key Capabilities

1. **Overview Dashboard** — KPI tiles, daily token consumption and execution charts, attached VM status, pending approvals queue, and recent security ledger.
2. **AI Chatbot & Multi-Agent Orchestrator** — Live SSE streaming via the server-side `@google/genai` Interactions API (`gemini-helium` / `gemini-3.5-flash-lite`), 8 modes (`auto`, `chat`, `rag`, `single-agent`, `multi-agent`, `code`, `analytics`, `powerbi`), expandable execution activity trace, verifiable KB citations, file attachment, and inline Approval Cards.
3. **Agent Studio, Marketplace & Workflow Builder** — Persistent CRUD, versioning, tool/KB binding, token budgets, 12 predefined specialist agents, and multi-agent pipeline composition.
4. **LLM Providers & Tool Registry** — Unified server-side model adapter with connectivity testing, budgets, timeouts, and 16 schema-documented tools.
5. **Server Management & Execution Monitor** — Manual VM registration with preflight checks, conservative 1 GB RAM headroom enforcement (`ops-vm-01`), command policy blocklists, approval interrupts, and cancellation.
6. **Knowledge Bases, Data Sources & RAG Playground** — File/text ingestion, deterministic duplicate detection, overlapping section-aware chunking, prompt-injection sanitization, hybrid BM25 + vector retrieval, and role-simulated RBAC filtering.
7. **Data Analytics & Power BI Studio** — Client-side CSV parsing and statistical profiling (missingness, duplicates, min/mean/max/median), distribution charts, memory-safe Python/SQL/DAX generation, semantic model explorer, and approval-gated refresh requests.
8. **Governance & Security** — Approval Centre, searchable Audit Logs with CSV export, Usage & Billing, 6-role RBAC User Management, Emergency **Stop All Agents** button, and Settings readiness checks.

## Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4 (dual Light/Dark theme), Recharts, Lucide Icons.
- **Backend**: Express + TypeScript (`server.ts`) hosting `/api/v1/*` routes and server-side Gemini API calls.
- **Persistence & Auth**: Firebase Firestore (hardened `firestore.rules` with RBAC, ownership, and schema checks) + Firebase Google Authentication.
  - *Note*: Cloud SQL quota limit was exceeded for this project, so the live applet uses Firestore while retaining `docs/postgres_schema.sql` and `docker-compose.yml` for external PostgreSQL deployments.
- **Deployment Blueprints**:
  - `docker-compose.yml` — External PostgreSQL, Redis, Qdrant, and control-plane deployment.
  - `worker/execution_worker.py` — Restricted execution worker for 1 GB RAM Linux VMs.
  - `docs/postgres_schema.sql` — Normalized multi-tenant relational schema.
  - `docs/langgraph_orchestrator.py` — LangGraph supervisor routing reference.

## Configuration

Copy `.env.example` to `.env` for local/self-hosted deployments. Never commit real credentials.
- `GEMINI_API_KEY` — Configured externally in AI Studio Secrets for live Gemini streaming.
- Optional external providers: `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OLLAMA_BASE_URL`.
- Optional Power BI Entra ID: `POWERBI_TENANT_ID`, `POWERBI_CLIENT_ID`, `POWERBI_CLIENT_SECRET`.
- Optional external infrastructure: `POSTGRES_*`, `REDIS_URL`, `QDRANT_URL`, `EXECUTION_WORKER_TOKEN`.

## Verification

Run unit tests for security policies, RAG retrieval, and data profiling:
```bash
npx --yes tsx --test src/lib/securityPolicy.test.ts src/lib/ragEngine.test.ts src/lib/dataProfiler.test.ts
```
