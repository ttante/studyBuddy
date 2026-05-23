# studyBuddy — Build Tickets

Tickets are grouped by phase and epic. Each phase is independently shippable.

**Types:** `Story` = user-facing feature · `Task` = technical work · `Chore` = config/infra

**Testing policy:** Every ticket requires tests written before implementation (TDD). A ticket is not done until its tests pass and overall coverage does not drop. Acceptance criteria map 1:1 to test cases. See the Testing Strategy section of `plan.md` for tooling, coverage targets, and workflow.

---

## Phase 1 — Core Pipeline
> Text paste → study pack. No auth. Proves the full pipeline end-to-end.

---

### Epic 1.0 — Test Infrastructure
> Set up the test harness before writing any feature code. Nothing else in Phase 1 starts until this is done.

---

**TICKET-093 · Chore · Vitest setup (server/, worker/, shared/)**
Configure Vitest across the Node monorepo packages with TypeScript support, v8 coverage reporter, and a CI-friendly coverage threshold.
- [ ] `pnpm test` runs all tests across server/, worker/, shared/ from the monorepo root
- [ ] `pnpm test --coverage` generates a per-package coverage report and a combined summary
- [ ] Coverage threshold set to 80% lines/branches; CI fails if coverage drops below the previous commit (ratchet enforced via artifact comparison)
- [ ] `--watch` mode works for the TDD inner loop (`pnpm --filter worker test --watch`)
- [ ] Test environment configured with Node built-ins available (no jsdom needed for server/worker)
- [ ] Vitest aliases match the TypeScript path aliases in each `tsconfig.json`

---

**TICKET-094 · Chore · pytest setup (ai-service/)**
Configure pytest with asyncio support, httpx test client for FastAPI, and coverage reporting.
- [ ] `pytest --cov=. --cov-report=term-missing` runs from `ai-service/` and covers all modules
- [ ] `pytest-asyncio` configured for async route handlers
- [ ] `httpx.AsyncClient` fixture available for endpoint tests — no real HTTP server required
- [ ] `pyproject.toml` or `pytest.ini` defines test paths, asyncio mode, and coverage thresholds (85%)
- [ ] hypothesis installed and importable in test files

---

**TICKET-095 · Chore · Test database + factory helpers**
Provide an isolated test database and typed factory builders for every DB entity so integration tests can set up state in one line.
- [ ] A `studybuddy_test` database exists and has the full Drizzle schema applied (`pnpm db:migrate` targets it via `DATABASE_URL_TEST`)
- [ ] Each integration test suite wraps in a DB transaction that rolls back after; no test leaves data behind and no cleanup code is needed
- [ ] Factory helpers in `shared/test/factories.ts` for: `user`, `studyPack`, `transcript`, `chunk`, `output`, `llmCall`, `promptTemplate`, `modelRegistry`
- [ ] Each factory accepts a partial override and fills in sensible defaults (e.g. `createStudyPack({ title: "test" })`)
- [ ] `seedBaseData()` helper seeds one active `model_registry` row and one active `prompt_template` per output type — called once per suite

---

**TICKET-096 · Chore · MSW mock setup for Node tests**
Configure MSW (Mock Service Worker) as the HTTP interception layer for integration tests so tests never make real calls to the LLM or AI service.
- [ ] MSW server configured in `shared/test/mocks/` with handlers for: `POST /v1/chat/completions` (LM Studio), `POST /embed`, `POST /chunk`, `POST /rerank`, `POST /qa-transcript`, `POST /transcribe`
- [ ] Default handlers return minimal valid responses (e.g. `/embed` returns a `[[0, 0, ...]]` 768-dim array, `/v1/chat/completions` returns a valid JSON string for the requested output type)
- [ ] Tests can override specific handlers per-test to simulate failures, slow responses, or circuit-breaker conditions
- [ ] MSW server starts before each test file and resets handlers between tests

---

**TICKET-097 · Task · Unit tests — quality module**
Full test coverage for `ruleCheck.ts` and `schemas.ts` — the most critical modules in the system. Written test-first for every rule and schema.
- [ ] Every rule in `ruleCheck` has a passing test and a failing test — minimum, maximum, duplicate detection, invalid references
- [ ] Zod schema validation tested for all 8 output types: valid input passes, each missing/wrong field fails with a meaningful error string
- [ ] Property-based tests (fast-check) for count-boundary rules: generated arrays of length 0 through 30 are checked against the correct pass/fail boundary for each output type
- [ ] Mutation score ≥ 85% on `quality/` after Stryker run
- [ ] 100% line and branch coverage

---

**TICKET-098 · Task · Unit tests — retrieval module**
Test the RRF merge logic and per-output-type query routing in isolation.
- [ ] RRF merge: given two ranked lists with overlapping IDs, output is correctly fused, deduplicated, and limited to top-20
- [ ] RRF math: scores verified against manual calculation for small inputs
- [ ] Query routing: each of the 8 output types produces the correct query string
- [ ] `formatted_transcript` routes to `allChunksInOrder`, not hybrid search
- [ ] Property-based tests: RRF with randomly generated ranked lists never produces duplicates and never exceeds the limit

---

**TICKET-099 · Task · Playwright E2E setup + golden path test**
Configure Playwright for the React client and implement the core golden path test so we know the full app works end-to-end.
- [ ] Playwright configured to run against `http://localhost:5173` (Vite dev server)
- [ ] A `docker-compose.test.yml` or test setup script starts Postgres, Redis, the API server, and the worker process before Playwright runs
- [ ] Golden path test: paste text → submit → SSE stream receives all 8 section events → all 8 section tabs render content
- [ ] Error path test: submit text over 100k chars → UI shows the 400 error message
- [ ] Tests are isolated: each test creates a fresh study pack and does not depend on prior test state

---

### Epic 1.1 — Infrastructure

---

**TICKET-001 · Chore · Docker Compose baseline**
Stand up Postgres (pgvector/pg16), Redis (AOF enabled), PgBouncer, Nginx, Prometheus, and Grafana via Docker Compose.
- [ ] `docker compose up -d` starts all services cleanly
- [ ] Postgres has `vector` and `pgcrypto` extensions available
- [ ] Redis starts with `appendonly yes` and `appendfsync everysec`
- [ ] PgBouncer proxies connections to Postgres on port 5433

---

**TICKET-002 · Chore · Node.js API server scaffold**
Create the `server/` project: Express + TypeScript, `tsconfig.json`, env validation via Zod (`config.ts`), basic request-id middleware, and a `GET /ping` health route.
- [ ] `pnpm dev` starts server with hot reload (tsx watch)
- [ ] All env vars validated at startup; missing required vars crash with a clear message
- [ ] Every request gets a `X-Request-ID` header injected

---

**TICKET-003 · Chore · Worker process scaffold**
Create the `worker/` project as a separate Node.js entry point (`worker/src/index.ts`). Registers BullMQ workers and handles `SIGTERM` gracefully.
- [ ] `pnpm dev` in `worker/` starts the worker process separately from the API
- [ ] On `SIGTERM`: stops accepting new jobs, waits up to 30s for in-flight jobs to finish, then exits
- [ ] Shares DB client and queue definitions with `server/` via a shared internal package or symlink

---

**TICKET-004 · Chore · BullMQ queue setup**
Define the three queues (`ingest`, `transcription`, `generation`) with retry policies and a Dead Letter Queue (DLQ) handler.
- [ ] `ingest`: concurrency 5, 3 retries with exponential backoff
- [ ] `transcription`: concurrency 1 (global), 2 retries, 30s fixed delay
- [ ] `generation`: concurrency 3, 3 retries with exponential backoff
- [ ] Jobs exhausting all retries write to the `dlq` DB table with full payload + error + traceback

---

**TICKET-005 · Chore · Drizzle schema and initial migration**
Define all DB tables in `schema.ts` and run the first migration. Seed `model_registry` with Llama 3.1 8B and seed `prompt_templates` with v1 templates for all 8 output types.
- [ ] All tables from the plan exist in Postgres after `pnpm db:migrate`
- [ ] HNSW indexes exist on `chunks.embedding` and `embeddings.embedding`
- [ ] GIN full-text index exists on `chunks.content`
- [ ] `prompt_templates` has an active v1 template for each output type
- [ ] `model_registry` has a row for `llama-3.1-8b-instruct`

---

**TICKET-006 · Chore · Python AI service scaffold**
Create `ai-service/` with FastAPI, structlog JSON logging, Prometheus metrics, and a `GET /health` endpoint.
- [ ] `uvicorn main:app --port 8000 --reload` starts the service
- [ ] `/health` returns `{ "status": "ok", "device": "cuda" | "cpu" }`
- [ ] `/metrics` returns Prometheus text format
- [ ] Service logs in structured JSON with `request_id` from `X-Request-ID` header

---

### Epic 1.2 — Ingest Pipeline (Text)

---

**TICKET-007 · Task · Semantic chunking endpoint**
Implement `POST /chunk` in the AI service. Splits transcript text at cosine-similarity topic boundaries, merges small chunks to 200–400 tokens.
- [ ] Returns ordered array of `{ content, token_count }` objects
- [ ] Adjacent-sentence similarity drop below `CHUNK_SIMILARITY_THRESHOLD` (0.75) triggers a boundary
- [ ] Chunks are never split mid-sentence

---

**TICKET-008 · Task · Embedding endpoint**
Implement `POST /embed` in the AI service using `sentence-transformers` (`all-mpnet-base-v2`). Model loaded once at startup, not per request.
- [ ] Accepts `{ "texts": [...] }`, returns `{ "embeddings": [[...], ...] }` (768-dim)
- [ ] Batches requests to the model efficiently
- [ ] GPU-accelerated when `DEVICE=cuda`

---

**TICKET-009 · Task · POST /ingest endpoint (text)**
Express route that accepts pasted text, validates input size (max 100k chars), creates a `study_pack` + `job` record, emits a `pending` status event, and enqueues the ingest job.
- [ ] Returns `{ packId, jobId }` immediately (does not wait for generation)
- [ ] Rejects input over 100k characters with a 400
- [ ] `study_pack` and `job` rows exist in DB after the request

---

**TICKET-010 · Task · Ingest worker**
BullMQ worker that handles text input: saves transcript to DB, calls `/chunk`, stores chunks with embeddings, runs topic extraction pre-pass, then enqueues 8 generation jobs.
- [ ] Transcript + chunks saved to DB before any generation jobs are enqueued
- [ ] Topic extraction LLM call returns `{ "topics": [...] }` and is stored as an `llm_calls` row
- [ ] 8 generation jobs enqueued (one per output type) with topic list attached as job data
- [ ] Heartbeat written to `jobs.heartbeat_at` every 30s

---

**TICKET-011 · Task · LLM client with circuit breaker**
Service (`llm.ts`) wrapping the OpenAI-compatible client pointed at LM Studio. Includes opossum circuit breaker: trips after 3 failures in 10s, half-opens after 30s.
- [ ] `chat()` function accepts model, prompt, temperature, max_tokens
- [ ] Circuit breaker state changes logged and emitted as `circuit_breaker_state` metric
- [ ] Timeout of 120s per request; counted as failure by circuit breaker

---

**TICKET-012 · Task · Hybrid search + retrieval**
`retrieval.ts` in the worker: queries pgvector (cosine) and Postgres tsvector (full-text) separately, merges results with Reciprocal Rank Fusion, returns top-20 candidates.
- [ ] Both queries scoped to the correct `study_pack_id`
- [ ] RRF merge produces a single ranked list with no duplicates
- [ ] Retrieval strategy (query string) differs per output type per the plan

---

**TICKET-013 · Task · Generation worker — all 8 output types**
BullMQ generation worker: fetches prompt template, runs hybrid retrieval, calls LLM, runs Stage 4 (rule checks) and Stage 1 (Zod schema validation) of the quality pipeline, writes output + quality_score rows. Output types: `formatted_transcript`, `summary`, `glossary`, `flashcards`, `mcq`, `saq`, `misconceptions`, `concept_map`.
- [ ] `formatted_transcript` uses all chunks in sequential order (not topic-retrieval); produces `{ sections: [{ title, timestamp_start, timestamp_end, prose, key_points }] }`
- [ ] All other 7 output types use topic-based hybrid retrieval per the plan's retrieval strategy table
- [ ] Failed schema validation retries with error hint appended (max 3 attempts)
- [ ] `llm_calls` row written before the LLM call (status: pending) and updated after (success/failed)
- [ ] Output upserted to `outputs` table; `pack_summaries` updated
- [ ] Heartbeat every 30s

---

**TICKET-014 · Task · SSE job stream**
`GET /jobs/:id/stream` — Express SSE endpoint. Worker pushes section-complete events to Redis Pub/Sub; API subscribes and forwards to the client.
- [ ] Client receives an event each time a section completes (includes `type`, `status`, `progress`)
- [ ] Stream closes automatically when pack reaches `done` or `error`
- [ ] Connection cleans up Redis subscription on client disconnect

---

**TICKET-015 · Task · Pack status event sourcing**
Every state transition writes a row to `pack_status_events`. Current status = last event for the pack. Workers never update `study_packs` directly.
- [ ] `GET /packs/:id` derives status from `pack_status_events` not a mutable column
- [ ] Concurrent generation workers completing sections don't produce conflicting status updates

---

### Epic 1.3 — React Frontend (Phase 1)

---

**TICKET-016 · Chore · React + Vite scaffold**
Create `client/` with Vite, TypeScript, React, Zustand for state, and typed API fetch wrappers.
- [ ] `pnpm dev` starts Vite dev server on port 5173
- [ ] API base URL configured via env var
- [ ] Basic routing in place (home, pack view)

---

**TICKET-017 · Story · Text input form**
As a user, I can paste text into a form and submit it to create a study pack.
- [ ] Submit button disabled while a job is in progress
- [ ] On submit: calls `POST /ingest`, navigates to the pack view
- [ ] Shows a character count; warns if approaching the 100k limit

---

**TICKET-018 · Story · Live generation progress**
As a user, I can see each section appear as it finishes generating — I don't wait for all 8.
- [ ] `useJobStream` hook consumes the SSE stream from `/jobs/:id/stream`
- [ ] Each section tab shows a spinner until its event arrives, then renders the content
- [ ] Overall progress bar reflects how many of 8 sections are complete

---

**TICKET-019 · Story · Transcript tab — raw + formatted**
As a user, I can read the raw transcript and toggle to the AI-formatted version with section headings and key-point bullets.
- [ ] Toggle switch between "Raw" and "Formatted" views within the same tab
- [ ] Raw: plain scrollable text
- [ ] Formatted: sections with title, prose paragraph, and 3–5 bullet key points
- [ ] Formatted view appears as soon as that section's SSE event arrives; raw is always available immediately after ingest

---

**TICKET-020 · Story · Summary tab**
As a user, I can read an AI-generated prose summary of the source content.
- [ ] Renders markdown from `outputs.content.markdown`
- [ ] Graceful loading and error states

---

**TICKET-021 · Story · Glossary tab**
As a user, I can browse a list of key terms and their definitions.
- [ ] Renders as a definition list or card grid
- [ ] Terms are alphabetically sortable

---

**TICKET-022 · Story · Flashcards tab**
As a user, I can flip through flashcards with a click-to-reveal animation.
- [ ] Cards render front face by default; click flips to reveal the back
- [ ] Next/Previous navigation between cards
- [ ] Card count shown (e.g. "3 / 12")

---

**TICKET-023 · Story · Multiple-choice quiz tab**
As a user, I can answer multiple-choice questions and see whether I was right, with an explanation.
- [ ] Selecting an option locks the answer and reveals correct/incorrect state
- [ ] Explanation text shown after answering
- [ ] Score summary shown after all questions are answered

---

**TICKET-024 · Story · Short-answer questions tab**
As a user, I can read short-answer questions and reveal the sample answer when ready.
- [ ] Sample answer hidden behind a "Show answer" button
- [ ] Questions listed with clear numbering

---

**TICKET-025 · Story · Misconception checks tab**
As a user, I can see common misconceptions about the topic and why they're wrong.
- [ ] Each item shows the misconception and its correction
- [ ] Rendered as a two-column card or expandable list

---

**TICKET-026 · Story · Concept map tab (basic)**
As a user, I can view an interactive node graph of how the key concepts relate to each other.
- [ ] Renders with React Flow
- [ ] Nodes are draggable; graph is pannable and zoomable
- [ ] Edge labels show the relationship type

---

---

## Phase 2 — Auth + YouTube + File Inputs
> Add user accounts, YouTube transcription, and all file input types. Add security hardening.

---

### Epic 2.1 — Authentication

---

**TICKET-027 · Task · Auth routes**
Implement `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`.
- [ ] Register: bcrypt hash (cost 12), create user, return access token (15m) + refresh token (7d)
- [ ] Login: verify hash, return tokens; reject with 401 on mismatch
- [ ] Refresh: validate token hash against `refresh_tokens` table, rotate (old revoked, new issued)
- [ ] Logout: revoke refresh token row

---

**TICKET-028 · Task · JWT middleware**
`auth.ts` middleware verifies the `Authorization: Bearer` access token on all protected routes. Injects `req.user` with `{ id, email, role }`.
- [ ] Returns 401 for missing, expired, or malformed tokens
- [ ] `user_id` available to all downstream route handlers and logged on every request

---

**TICKET-029 · Task · Auth rate limiting**
Apply `express-rate-limit` to auth endpoints: 5 login/register attempts per IP per minute.
- [ ] Rate limit headers returned in response
- [ ] 429 response with retry-after on breach

---

**TICKET-030 · Task · Helmet.js + CORS**
Add Helmet.js for HTTP security headers and configure CORS to whitelist only `http://localhost:5173` and the production origin.
- [ ] CSP, HSTS, X-Frame-Options, X-Content-Type-Options set on all responses
- [ ] CORS rejects requests from non-whitelisted origins with a 403

---

**TICKET-031 · Story · Auth UI**
As a user, I can register for an account and log in. My session persists across page refreshes.
- [ ] Login and register forms with validation
- [ ] Access token stored in memory; refresh token in an httpOnly cookie
- [ ] Silent refresh: access token auto-renewed using the refresh token before expiry
- [ ] Redirect to login on 401

---

**TICKET-032 · Task · Scope all resources to user_id**
Ensure every DB query in pack and job routes includes a `WHERE user_id = req.user.id` filter.
- [ ] User A cannot read, modify, or delete User B's packs
- [ ] All ingest + generation jobs inherit the creating user's `user_id`

---

### Epic 2.2 — YouTube Transcription

---

**TICKET-033 · Task · AI service: faster-whisper + yt-dlp**
Implement `POST /transcribe` in the Python service. Downloads audio with yt-dlp, transcribes with faster-whisper with `word_timestamps=True`, returns plain text + word-level confidence data + duration + language.
- [ ] yt-dlp extracts audio as mp3 to `/tmp`; temp file deleted after transcription regardless of success/failure
- [ ] Returns `{ transcript, duration_seconds, language, word_count, words: [{ word, start_ms, end_ms, probability }] }`
- [ ] `words` array contains every token with millisecond timestamps and Whisper probability scores
- [ ] GPU-accelerated when `DEVICE=cuda`

---

**TICKET-034 · Task · YouTube duration guard**
Before downloading, check the video's duration with yt-dlp metadata fetch. Reject if > 4 hours.
- [ ] Returns a clear error message if video exceeds limit
- [ ] No audio downloaded for rejected videos

---

**TICKET-035 · Task · Transcription worker**
BullMQ worker on the `transcription` queue (global concurrency 1). Calls `/transcribe`, stores transcript, emits status event.
- [ ] Only one transcription runs at a time across all worker instances
- [ ] Heartbeat written every 30s during download + transcription
- [ ] Transcript stored in DB before returning control to ingest worker

---

**TICKET-036 · Story · YouTube URL input**
As a user, I can paste a YouTube URL and have the audio automatically transcribed and turned into a study pack.
- [ ] URL input field with basic YouTube URL validation
- [ ] UI shows "Transcribing…" status while Whisper runs
- [ ] Video title auto-populated as the pack title if available

---

### Epic 2.2b — Transcription QA

---

**TICKET-089 · Task · Transcription QA schema migration**
Add `raw_content` column to `transcripts` and create the `correction_log` table.
- [ ] `transcripts.raw_content TEXT` stores the original Whisper output; never overwritten after the QA pass
- [ ] `correction_log` table exists with columns: `id`, `transcript_id`, `original_word`, `replacement`, `reason`, `confidence`, `timestamp_ms`, `char_offset`, `char_length`, `applied`, `created_at`
- [ ] `reason` check constraint limits values to `'semantic_incoherence'`, `'linguistic_incoherence'`, `'user_edit'`
- [ ] Index on `(transcript_id, original_word)` for popover lookups

---

**TICKET-090 · Task · AI service: POST /qa-transcript endpoint**
Implement the full transcription QA pipeline in the Python service: dual-signal anomaly detection, candidate generation, correction scoring, and corrected transcript output.
- [ ] Accepts `{ transcript, words: [{ word, start_ms, end_ms, probability }], topics, pack_id }`
- [ ] Stage 2a — sentence context check: run a masked LM (distilBERT or similar) over each sentence; for each word position, if the transcribed word has low fill-mask probability (i.e. it's not what the model expects given the surrounding words), flag it with `reason: 'linguistic_incoherence'` — this catches words that don't fit the sentence
- [ ] Stage 2b — video subject check: compute a contextual embedding for each word in its sentence (using the bi-encoder already loaded for chunking); compare each word's embedding against the video's topic centroid (derived from the `topics` field); flag words whose embedding is distant from the topic centroid with `reason: 'semantic_incoherence'` — this catches words that don't belong in this video's subject matter at all
- [ ] Either signal firing independently is sufficient to flag a word as a correction candidate; the `reason` stored reflects which signal fired (or both)
- [ ] High-confidence Whisper words that still fail either check are flagged — these are the systematic errors a confidence filter alone would miss
- [ ] Stage 3: generates candidates via phonetic neighbors (CMU Pronouncing Dictionary / Soundex) and nearest-neighbor lookup from topic vocabulary built from the `topics` list
- [ ] Stage 4: scores candidates by how much they improve both signals (re-embed with candidate, re-score against topic centroid and masked LM); only proposes corrections with combined confidence > 0.75
- [ ] Returns `{ corrections: [{ original_word, replacement, reason, confidence, timestamp_ms, char_offset, char_length }], corrected_transcript }`
- [ ] Cross-timestamp validation: if the same word form appears multiple times, majority-vote across instances before flagging
- [ ] Graceful fallback: if detection models unavailable, returns `{ corrections: [], corrected_transcript: transcript }`

---

**TICKET-091 · Task · Transcription QA worker step**
Insert a QA step in the ingest worker between Whisper output and chunking. Calls `/qa-transcript`, persists corrections, stores both raw and corrected transcripts.
- [ ] Runs only for YouTube source packs (text/file inputs have no Whisper word-level data)
- [ ] Stores original Whisper text in `transcripts.raw_content` before applying corrections
- [ ] Calls `POST /qa-transcript` with transcript + word data + topic list from topic extraction pass
- [ ] Inserts all returned corrections into `correction_log` with `applied = true`
- [ ] Stores corrected transcript in `transcripts.content` (used by chunker and all downstream steps)
- [ ] If QA service unavailable or returns no corrections, proceeds with original transcript unchanged
- [ ] Logs correction count and confidence distribution at INFO level

---

**TICKET-092 · Story · Transcript view with correction display**
As a user, I can see where the AI corrected the transcription and choose to accept, edit, or revert each correction.
- [ ] Corrected words or phrases are rendered in amber/orange — visually distinct from normal transcript text
- [ ] Hover or click on a corrected span opens a popover with:
  - The current replacement text
  - A text field to edit the replacement for this instance only
  - A "Apply globally" button to update all corrections for this `original_word` in the pack
  - The original Whisper transcription shown as reference text
  - A "Revert this" button to restore the original for this instance
  - A "Revert all" button to restore the original for every instance of this correction
- [ ] User edits and reverts write a new `correction_log` row with `reason: 'user_edit'`
- [ ] Global apply/revert re-renders the transcript in place without a full page reload
- [ ] Toggle in the transcript header switches between "Corrected" and "Original (Whisper)" views

---

### Epic 2.3 — File Upload

---

**TICKET-037 · Task · File upload endpoint**
`POST /ingest` extended to accept multipart file uploads (multer). File size rejected above 50MB before hitting disk.
- [ ] Accepts PDF, DOCX, TXT, MD files
- [ ] 413 returned for files over 50MB
- [ ] File is deleted from disk after parsing, success or failure

---

**TICKET-038 · Task · MIME validation**
Use `file-type` to read magic bytes of uploaded file. Reject if detected MIME doesn't match allowed list.
- [ ] Rejecting on MIME mismatch returns a 415 with a clear message
- [ ] Extension alone is not trusted — magic bytes check always runs

---

**TICKET-039 · Task · PDF parsing**
Extract text from PDF uploads using `pdf-parse`.
- [ ] Multi-page PDFs produce concatenated plain text
- [ ] Encrypted/password-protected PDFs return a clear error

---

**TICKET-040 · Task · DOCX parsing**
Extract text from Word documents using `mammoth`.
- [ ] Body text extracted; footnotes and headers included
- [ ] Images ignored (text-only extraction)

---

**TICKET-041 · Task · TXT + MD parsing**
Read plain text and Markdown files directly. Strip Markdown syntax for plain text before chunking.
- [ ] Raw text preserved in `transcripts.content`
- [ ] Markdown stripped cleanly (no `##` or `**` in the transcript)

---

**TICKET-042 · Story · File upload UI**
As a user, I can drag-and-drop or click to upload a PDF, DOCX, TXT, or MD file.
- [ ] Accepts drag-and-drop and file picker
- [ ] Shows file name and size before submission
- [ ] Displays a clear error if the file type or size is rejected

---

### Epic 2.4 — Security Hardening

---

**TICKET-043 · Task · Prompt injection sanitization**
Strip known injection markers (`[SYSTEM]`, `[INST]`, `<<SYS>>`, code fences with `system:`) from all user-supplied text before it is embedded in LLM prompts. Log stripped content to audit log.
- [ ] Sanitization runs on pasted text, parsed file content, and transcripts
- [ ] Structural XML isolation (`<user_content>` tags) applied in all prompt templates
- [ ] `injection_attempt` audit log entry written when content is stripped
- [ ] `injection_attempts_total` Prometheus counter incremented

---

**TICKET-044 · Task · Content safety gate**
After generation, before writing to `outputs`, run a moderation LLM call checking for harmful content.
- [ ] Uses `call_type: 'safety'`, temperature 0, max 50 tokens
- [ ] If harmful: output marked `blocked`, `audit_log` entry written, `content_safety_blocks_total` counter incremented
- [ ] Blocked output is never served to the user

---

**TICKET-045 · Task · API rate limiting**
Apply `express-rate-limit` to non-auth routes: 10 pack creations per user per hour; 100 API requests per user per minute.
- [ ] Rate limits enforced per authenticated user ID (not IP)
- [ ] 429 returned with `Retry-After` header

---

**TICKET-046 · Task · Input size limits**
Enforce limits at Nginx (50MB upload, 100k body) and at the application level (max text paste 100k chars, max YouTube duration 4 hours).
- [ ] Nginx returns 413 before the request reaches Express for oversized bodies
- [ ] Text paste limit returns 400 with a clear message from Express

---

---

## Phase 3 — AI Quality Control
> Upgrade the quality pipeline. Better retrieval, self-review, human-like scoring, deduplication, and A/B prompt testing.

---

### Epic 3.1 — Enhanced Retrieval

---

**TICKET-047 · Task · Cross-encoder re-ranking endpoint**
Implement `POST /rerank` in the AI service using `cross-encoder/ms-marco-MiniLM-L-6-v2`. Accepts query + passages, returns ranked indices + scores.
- [ ] Model loaded once at startup
- [ ] Returns `{ ranked_indices, scores }` sorted descending by score
- [ ] GPU-accelerated when available

---

**TICKET-048 · Task · Integrate re-ranking into generation worker**
After hybrid search returns top-20 candidates, call `/rerank` and pass only the top-8 re-ranked chunks to the LLM.
- [ ] `rag_chunks_retrieved` histogram updated per generation call
- [ ] `rerank_duration_ms` histogram updated per call
- [ ] Fallback: if rerank service unavailable, use top-8 from RRF directly

---

### Epic 3.2 — Quality Pipeline Upgrades

---

**TICKET-049 · Task · Self-critique loop (Stage 2a)**
After schema validation passes, run a `self_critique` LLM call that checks the output for duplicates, trivial items, and topic coverage gaps. Patches specific items in a second call if issues found.
- [ ] `call_type: 'self_critique'` logged in `llm_calls`
- [ ] Only items flagged as problematic are patched — no full regeneration
- [ ] Quality score row written for `evaluator: 'self_critique'`

---

**TICKET-050 · Task · LLM-as-judge evaluator (Stage 2b)**
After self-critique, a `judge` LLM call scores the output 0–1 on coverage, accuracy, and clarity against the source chunks. Retries generation with directive feedback if overall < 0.65 (max 2 retries).
- [ ] `call_type: 'judge'` logged in `llm_calls`
- [ ] Score stored in `quality_scores` with `evaluator: 'llm_judge'`, per-dimension breakdown in `details`
- [ ] Retry prompt includes score + evaluator feedback verbatim
- [ ] `quality_score` Prometheus histogram updated

---

**TICKET-051 · Task · Semantic deduplication (Stage 3)**
Embed each generated item (flashcard front, question, glossary term) and compute pairwise cosine similarity. Remove items above the 0.88 threshold, keeping the higher-quality one. Store surviving embeddings in `embeddings` table.
- [ ] Dedup applied to: flashcards, MCQ, SAQ, glossary
- [ ] `quality_scores` row written with `evaluator: 'semantic_dedup'` listing removed items
- [ ] Embeddings stored via pgvector HNSW for future cross-pack queries

---

**TICKET-052 · Story · Quality scores visible in UI**
As a user, I can see a quality score for each section so I know how confident the system is in the output.
- [ ] Score displayed as a badge or bar (e.g. 0.82 / 1.0) on each section tab
- [ ] Tooltip explains what the score means (coverage, accuracy, clarity)
- [ ] Sections marked `degraded` show a warning indicator instead of a score

---

### Epic 3.3 — Adaptive Re-generation

---

**TICKET-053 · Task · Re-generate section endpoint**
`POST /packs/:id/outputs/:type/regenerate` — re-queues a generation job for a single output type, optionally with user feedback.
- [ ] Creates a new `generation` BullMQ job for only the requested output type
- [ ] Feedback string passed as job data and injected into the prompt
- [ ] Previous output overwritten in `outputs` table when new one is ready

---

**TICKET-054 · Task · Intent classification**
When feedback text is provided, a fast `intent_classify` LLM call (temp 0, max 50 tokens) maps it to a structured modification: `increase_difficulty`, `section_filter`, `add_examples`, `reduce_duplication`, or `none`.
- [ ] Prompt modification applied based on classified intent before the generation call
- [ ] `call_type: 'intent_classify'` logged in `llm_calls`
- [ ] Falls back to `none` (no modification) if classification is uncertain

---

**TICKET-055 · Story · Re-generate with feedback**
As a user, I can click re-generate on any section and optionally type what I want changed (e.g. "make the flashcards harder").
- [ ] Re-generate button on each section tab
- [ ] Optional text input for feedback shown on click
- [ ] Section shows a spinner while re-generating; new content replaces old on completion

---

### Epic 3.4 — Prompt Management

---

**TICKET-056 · Task · Prompt template versioning**
`PUT /admin/prompt-templates/:outputType` inserts a new version row (increments version, sets `is_active = true`, deactivates old). Old versions remain in DB.
- [ ] Only users with `role: 'admin'` can call this endpoint
- [ ] Changing a template never deletes the old version
- [ ] Generation worker always fetches the currently active template at job start

---

**TICKET-057 · Task · A/B prompt testing**
When a prompt template has `traffic_split > 0`, route that percentage of generation jobs to the candidate template. Aggregate quality scores per version in `prompt_experiments`.
- [ ] Traffic split decision made per-job using a random draw against `traffic_split`
- [ ] `prompt_experiments.sample_count`, `mean_score_a`, `mean_score_b` updated after each scored job
- [ ] Winner declared (and candidate promoted or discarded) via admin endpoint

---

**TICKET-058 · Task · Prompt regression suite CLI**
`pnpm eval:prompts` script runs a golden test set of reference transcripts through all 8 output types using a candidate template, checks quality scores against thresholds, and reports pass/fail.
- [ ] Test fixtures stored in `worker/src/eval/fixtures/`
- [ ] Script exits non-zero if any output type fails its threshold
- [ ] Results printed as a table: output type, mean score, threshold, pass/fail

---

**TICKET-059 · Task · Model fallback chain**
In `generator.ts`, if the primary prompt fails schema validation 3× on a single job, retry with a simplified fallback prompt (lower temperature, simpler schema). After 2 more failures, mark section `degraded`.
- [ ] Fallback prompt defined per output type in `prompt_templates` with a `fallback: true` flag
- [ ] `quality_failures_total` counter incremented on each fallback invocation
- [ ] Degraded sections surfaced in UI with a warning indicator

---

### Epic 3.5 — Concept Map Polish

---

**TICKET-060 · Task · Two-step concept map generation**
Split concept map generation into two LLM calls: (1) plan node list with descriptions, (2) generate edges given the finalized nodes.
- [ ] Both calls logged separately in `llm_calls`
- [ ] Final output is the merged result: `{ nodes, edges }` conforming to the schema
- [ ] Eliminates inconsistent node IDs and disconnected graphs

---

**TICKET-061 · Story · Concept map polish**
As a user, I can interact with the concept map — zoom, pan, and click nodes to see their description.
- [ ] Node click opens a tooltip or side panel with the node's description
- [ ] Layout uses a force-directed or hierarchical layout (React Flow built-in)
- [ ] Map fits to the viewport on initial load

---

---

## Phase 4 — Governance + Observability
> Full audit trail, data lineage, stale-job detection, structured logging, metrics, and dashboards.

---

### Epic 4.1 — Governance

---

**TICKET-062 · Task · LLM call persistence**
Ensure every LLM call (all `call_type` values) is written to `llm_calls` before the call is made (status: `pending`) and updated after (status: `success` or `failed`). Includes SHA-256 prompt hash.
- [ ] `prompt_hash` computed from the full prompt string before the call
- [ ] `latency_ms`, `prompt_tokens`, `completion_tokens` populated from the API response
- [ ] Failed calls (timeout, circuit open, schema exhausted) marked `failed` with the error message

---

**TICKET-063 · Task · Audit log writer**
`auditLog.ts` service with a single `write({ userId, entityType, entityId, action, payload, ipAddress })` function. All writes are inserts only — never updates.
- [ ] Used by all routes and workers for user and system events
- [ ] Does not block the caller — fire-and-forget insert

---

**TICKET-064 · Task · Instrument user actions**
Call `auditLog.write()` for: register, login, logout, create pack, delete pack, export pack, regenerate section.
- [ ] Each entry includes `user_id`, `entity_type`, `entity_id`, `action`, `ip_address`
- [ ] Audit log entries are present in DB after each action in integration tests

---

**TICKET-065 · Task · Instrument system events**
Call `auditLog.write()` for: job state transitions, circuit breaker state changes, stale-job detections, content safety blocks, injection attempts, quality drift alerts.
- [ ] System events use `user_id: null`
- [ ] All `action` strings are from a defined enum (no free-form strings)

---

**TICKET-066 · Task · Data lineage endpoint**
`GET /packs/:id/lineage` — returns the full provenance graph: source metadata → transcript word count → each LLM call (model, template version, latency, quality score) → current output status.
- [ ] Authorized: only the pack owner or an admin can call this
- [ ] Response is a structured JSON object, not a raw DB dump
- [ ] Useful for debugging why a section has a low quality score

---

### Epic 4.2 — Reliability Operations

---

**TICKET-067 · Task · Stale-job watchdog**
BullMQ `repeat` job runs every 2 minutes. Queries `jobs` for rows where `status` is non-terminal and `heartbeat_at < now() - interval '5 minutes'`. Re-enqueues with `attempt_count + 1`. After 3 stale detections, marks `status: stale` and writes to audit log.
- [ ] Watchdog itself writes a heartbeat to prevent false-positive stale detection of the watchdog
- [ ] Re-enqueued jobs resume from scratch (not mid-pipeline)
- [ ] `stale` status surfaced in UI as a warning

---

**TICKET-068 · Task · Quality drift detection**
Nightly BullMQ `repeat` job computes the 7-day rolling mean quality score per output type. If any drops >10% vs the 30-day baseline, writes a `quality_drift_alert` entry to `audit_log`.
- [ ] Baseline computed from `quality_scores` joined to `outputs` and `study_packs`
- [ ] Alert surfaced as a Grafana alert panel (threshold line on quality score chart)
- [ ] `quality_drift_alert_total` Prometheus counter incremented

---

**TICKET-069 · Task · Token budget tracking**
Materialized view over `llm_calls` computing `SUM(prompt_tokens + completion_tokens)` per `user_id` per day. Refreshed every 5 minutes. Exposed via `GET /users/me/token-usage`.
- [ ] If a single pack exceeds 100k tokens, a `token_budget_alert` entry is written to audit log
- [ ] View refreshes without locking the table

---

**TICKET-070 · Task · Model registry management**
Seed `model_registry` with known models. Add `GET /admin/models` to list and `PUT /admin/models/:name/activate` to switch active model.
- [ ] Generation worker reads the active model from the registry at job start (not from env)
- [ ] Model switch takes effect on the next job without restarting the worker

---

### Epic 4.3 — Observability Stack

---

**TICKET-071 · Task · Pino structured logging with correlation IDs**
Configure Pino in the API and worker. Inject `request_id`, `user_id`, `job_id`, `pack_id` into every log line where available. Propagate `request_id` to the AI service via `X-Request-ID` header.
- [ ] All log lines are valid JSON
- [ ] A single `request_id` can be used to trace a request from Nginx → API → worker → AI service

---

**TICKET-072 · Task · Prometheus metrics — Node**
Implement all 15 metrics from the plan in `metrics.ts` (counters, histograms, gauges). Expose on `GET /metrics`.
- [ ] `llm_call_duration_ms`, `quality_score`, `queue_depth`, `circuit_breaker_state`, `token_usage_total`, and all others from the plan are present
- [ ] Metrics scrape-able by Prometheus with correct label cardinality

---

**TICKET-073 · Task · Prometheus metrics — Python AI service**
Add `prometheus-client` to the AI service. Track `whisper_duration_sec`, `embed_batch_size`, `rerank_duration_ms` on `GET /metrics`.
- [ ] Histograms use appropriate bucket boundaries for each metric
- [ ] Scrape-able by the same Prometheus instance

---

**TICKET-074 · Task · Prometheus scrape config + Grafana provisioning**
Write `infra/prometheus/prometheus.yml` to scrape both Node and Python services. Provision the Grafana dashboard JSON in `infra/grafana/dashboards/studybuddy.json`.
- [ ] All panels from the plan exist in the dashboard (pipeline funnel, LLM latency, quality drift, queue depth, circuit breakers, RAG stats, security events, token usage)
- [ ] Dashboard loads automatically on `docker compose up`

---

**TICKET-075 · Task · OpenTelemetry trace setup**
Initialize OTel in API and worker processes. Instrument Express routes, BullMQ job handlers, DB queries (via Drizzle plugin or manual spans), and LLM calls.
- [ ] Traces include span for: HTTP handler → queue enqueue → worker pickup → LLM call → quality pipeline → DB write
- [ ] Console exporter in dev; OTLP exporter endpoint configurable via env

---

**TICKET-076 · Task · Health endpoints**
`GET /health` (liveness) returns `{ "status": "ok" }`. `GET /health/deep` (readiness) checks Postgres, PgBouncer, Redis, LLM reachability, AI service, circuit breaker states, queue depths, and DLQ size.
- [ ] `/health` always responds 200 as long as the process is alive
- [ ] `/health/deep` returns 503 if any critical dependency is unhealthy
- [ ] DLQ size > 0 causes `status: degraded` (not unhealthy)

---

**TICKET-077 · Task · Bull Board**
Mount `@bull-board/express` at `/admin/queues`. Secured behind `role: admin` JWT check.
- [ ] Queues visible with depth, active, completed, failed job counts
- [ ] DLQ jobs visible and re-queueable from the UI

---

---

## Phase 5 — Library, Export + Polish
> Pack library with search, all export formats, UI polish, and cross-pack features.

---

### Epic 5.1 — Pack Library

---

**TICKET-078 · Task · CQRS pack summaries**
`pack_summaries` table updated by the worker after every section completes (single upsert). `GET /packs` reads from this table only — no joins.
- [ ] Library load is a single indexed scan on `(user_id, updated_at DESC)`
- [ ] Summaries include: title, source type, status, section count, done count, created date

---

**TICKET-079 · Story · Pack library**
As a user, I can browse all my study packs and search by title or source type.
- [ ] Paginated list of packs sorted by most recently updated
- [ ] Search filters results client-side or via `GET /packs?q=`
- [ ] Clicking a pack opens it; shows status badge if still generating

---

**TICKET-080 · Task · Cross-pack semantic dedup notifications**
When a new pack's items are embedded, query `embeddings` for cosine-similar items in the user's other packs (threshold 0.88). If found, surface a non-blocking notification.
- [ ] Notification appears in the UI after pack generation completes
- [ ] Shows which older pack has the similar content
- [ ] Does not block generation or storage of the new pack

---

### Epic 5.2 — Export

---

**TICKET-081 · Task · PDF export**
`GET /packs/:id/export/pdf` — generates a PDF using `pdfmake` with all 8 sections formatted for print.
- [ ] Each section has a heading; concept map rendered as a static image (React Flow screenshot or SVG embed)
- [ ] PDF includes title, source type, and generation date in the header

---

**TICKET-082 · Task · Markdown export**
`GET /packs/:id/export/markdown` — serializes all 8 sections to a single Markdown file.
- [ ] Flashcards rendered as Q/A pairs; MCQ rendered with answer key
- [ ] Concept map rendered as an adjacency list

---

**TICKET-083 · Task · JSON export**
`GET /packs/:id/export/json` — returns the raw `outputs` content for all sections plus the transcript.
- [ ] Response is valid, self-contained JSON
- [ ] Includes metadata: pack title, source type, source URL, generation timestamps

---

**TICKET-084 · Story · Export buttons**
As a user, I can export my study pack as a PDF, Markdown file, or JSON file.
- [ ] Export dropdown in the pack view header
- [ ] File download triggered from the browser
- [ ] Loading state while the export is generated server-side

---

### Epic 5.3 — UI Polish

---

**TICKET-085 · Story · Degraded state UI**
As a user, if some sections fail to generate, I can see the successful sections immediately and know which ones failed.
- [ ] Failed sections show a clear error state with a re-generate button
- [ ] Pack header shows "Partial results" badge when status is `degraded`
- [ ] No content is hidden — all attempted sections are shown in some state

---

**TICKET-086 · Story · Stale pack recovery UI**
As a user, if my pack gets stuck (stale), I see a message explaining what happened and can retry.
- [ ] Stale status shown with a "Something went wrong — retry?" prompt
- [ ] Retry triggers re-enqueueing of pending sections only

---

**TICKET-087 · Story · Token usage indicator**
As a user, I can see how many tokens I've used today in the app header or account settings.
- [ ] Reads from `GET /users/me/token-usage`
- [ ] Displayed as a simple count (e.g. "42,300 tokens used today")

---

**TICKET-088 · Story · Prompt regression CLI (developer tooling)**
As a developer, I can run `pnpm eval:prompts` to validate a new prompt template against the golden test set before activating it.
- [ ] Output is a pass/fail table per output type
- [ ] Non-zero exit code on failure (CI-friendly)
- [ ] At least 3 reference transcripts in the fixture set covering short, medium, and long content

---

---

## Ticket Summary

| Phase | Tickets | Focus |
|---|---|---|
| Phase 1 | 093–099 (infra), 001–026 | Test harness first, then: core pipeline, text → study pack, SSE, all 8 sections |
| Phase 2 | 027–046, 089–092 | Auth, YouTube, transcription QA, file uploads, security hardening |
| Phase 3 | 047–061 | Re-ranking, quality pipeline, A/B prompts, concept map polish |
| Phase 4 | 062–077 | Audit log, lineage, watchdog, metrics, tracing, Grafana |
| Phase 5 | 078–088 | Library, export, degraded state UI, polish |

**Total: 99 tickets across 5 phases and 18 epics.**

**Testing coverage enforced on every ticket:**
- Unit tests (Vitest / pytest) required — written before implementation
- Integration tests required for all processors and routes
- E2E golden path test maintained and passing throughout all phases
- Coverage ratchet: cannot drop below previous PR's coverage
- Mutation tests run on quality/ and retrieval/ on every PR touching those modules
