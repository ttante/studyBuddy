# Lecture-to-Study-Pack Generator — Feature Summary

Paste a YouTube link, upload a file, or drop in some text — the app turns it into a full study pack using a local AI model running on your GPU. No cloud, no API costs.

---

## What Users Can Do

### Getting Content In
- **YouTube URL** — paste a link, the app downloads the audio and transcribes it locally using Whisper
- **Paste text** — copy-paste lecture notes, articles, or any raw text
- **File upload** — upload a PDF, Word doc (.docx), plain text (.txt), or Markdown (.md) file

### Viewing the Transcript
Every study pack shows the source text in two forms, toggled in the UI:

- **Raw transcript** — the exact text from Whisper (or your uploaded file / pasted text). Available immediately after ingest, before any AI generation runs. Never modified.
- **Formatted transcript** — an AI-cleaned version organized into titled sections. Each section has clean prose (filler words and false starts removed) plus 3–5 bullet-point key takeaways. For YouTube sources, each section links back to that timestamp in the video.

Both views are always accessible side-by-side — the formatted version is a reading aid, not a replacement.

### What Gets Generated
For every input, the AI generates all 8 of these sections automatically:

| Section | What it is |
|---|---|
| **Formatted Transcript** | AI-cleaned and sectioned version of the source (raw always preserved) |
| **Summary** | A written overview of the key ideas |
| **Glossary** | Important terms with plain-English definitions |
| **Concept Map** | An interactive node graph showing how ideas connect |
| **Flashcards** | Front/back cards for memorization, with flip animation |
| **Multiple-Choice Quiz** | Questions with 4 options, correct answer, and explanation |
| **Short-Answer Questions** | Open-ended questions with a sample answer |
| **Misconception Checks** | Common wrong assumptions about the topic and why they're wrong |

### Watching It Happen
- As each section finishes generating, it appears in the UI immediately — you don't wait for all 7
- A live progress bar shows which sections are done and which are still in progress
- If a section fails after retries, the rest still appear (partial results are always shown)

### Interacting With Study Packs
- **Concept map** — zoomable, pannable interactive graph (React Flow)
- **Flashcards** — click to flip; animated front/back
- **Quiz mode** — interactive multiple-choice, select an answer and see the explanation
- **Re-generate a section** — click re-generate on any individual section if you're not happy with it
- **Give feedback on re-generation** — type what you want ("make the flashcards harder", "focus on the introduction", "add more examples") and the AI adapts

### Library
- All your study packs are saved to your account and browsable in a library view
- Shows title, source type, how many sections completed, and when it was created

### Export
- Export any study pack as **PDF**, **Markdown**, or **JSON**

### Your Account
- Register and log in with email + password
- All your packs are private to your account
- Sessions use short-lived tokens that auto-refresh — you stay logged in without re-entering your password

### Quality Visibility
- Each section shows its quality score so you know how confident the system is in the output
- Cross-pack alerts: if a newly generated flashcard or question is nearly identical to one you already have from another pack, the app flags it

---

## How It Works Under the Hood

### The AI Stack (all local, no cloud)
- **LLM** — Llama 3.1 8B running in LM Studio on your GPU. Handles all text generation.
- **Whisper** — faster-whisper (large-v3 model) running on your GPU. Transcribes audio from YouTube videos.
- **Embeddings** — sentence-transformers (`all-mpnet-base-v2`) converts text to vectors for search and deduplication.
- **Re-ranker** — a cross-encoder model scores retrieved text chunks for relevance before sending them to the LLM.
- **yt-dlp** — downloads audio from YouTube URLs before Whisper transcribes them.

### Smart Retrieval (RAG Pipeline)
Instead of dumping the full transcript at the LLM (which breaks for long lectures), the system:
1. **Semantically chunks** the transcript — splits at topic shifts, not arbitrary word counts
2. **Stores chunks** with vector embeddings in the database
3. **Retrieves only the relevant chunks** for each section using hybrid search (vector similarity + keyword matching combined)
4. **Re-ranks** the top candidates with a cross-encoder before sending to the LLM
5. **Runs a topic extraction pass first** — identifies 5–10 key themes from the transcript and feeds them into every generation prompt so all 7 sections stay consistent with each other

Hybrid search combines two signals: semantic search (finds paraphrases and related ideas) and keyword search (finds exact terms). Results are merged with Reciprocal Rank Fusion before re-ranking.

### Quality Control Pipeline
Every section goes through 4 stages before being saved:

1. **Rule checks** — fast deterministic validation (flashcards ≥ 5, MCQ has exactly 4 options, no empty strings, concept map is connected)
2. **Schema validation** — the LLM response is checked against a strict JSON schema; if it fails, the error is fed back to the LLM and it retries (up to 3 times)
3. **Self-critique** — the LLM reviews its own output and patches specific issues (duplicate cards, easy/wrong items) in a second targeted call
4. **LLM-as-judge** — a separate evaluation prompt scores the output 0–1 on coverage, accuracy, and clarity; if below 0.65, the system retries with the score and feedback as context

After those 4 stages:
- **Formatted transcript uses all chunks in order** — unlike other sections which retrieve the most relevant chunks, the formatted transcript processes all chunks sequentially so the section structure and timestamps stay in sync with the original source
- **Concept map two-step planning** — instead of generating the map in one shot (which produces inconsistent node IDs and missed connections), the LLM first plans the node list, then generates edges given the finalized nodes
- **Semantic deduplication** — embeddings are compared to remove near-identical items (similarity > 0.88)
- **Content safety gate** — a final check flags harmful or dangerous content before it's stored

### Job Queue System
Generation is async and queue-based:
- Three separate queues: `ingest` (file parsing), `transcription` (Whisper), `generation` (LLM calls)
- The transcription queue runs at concurrency 1 so Whisper and the LLM don't fight over the GPU
- Failed jobs are retried with exponential backoff (up to 3 attempts)
- Jobs that get stuck (no heartbeat for 5 minutes) are automatically detected and re-enqueued by a watchdog
- Jobs that exhaust all retries go to a Dead Letter Queue (DLQ) where they can be inspected and replayed

### Reliability
- **Circuit breakers** — if the LLM or AI service goes down, the circuit trips; already-completed sections are served immediately as a degraded result rather than waiting or failing everything
- **Degraded states** — a pack can be `done`, `degraded` (some sections failed), or `error`; partial results are always served
- **Redis durability** — the queue is persisted to disk (append-only log) so a Redis restart doesn't lose pending jobs
- **Graceful shutdown** — the worker process finishes any in-flight jobs before shutting down on deploy
- **Model fallback chain** — if the primary prompt keeps failing schema validation, it falls back to a simpler prompt before giving up

### Governance & Auditability
- **Every LLM call is stored** — full prompt text, model name, token counts, latency, response, and which template version was used. Every output is 100% reproducible.
- **Prompt templates live in the database** — not hardcoded. Changing a prompt = inserting a new version row. Old versions are never deleted.
- **Audit log** — append-only record of every user action (login, create, delete, export) and every system event (state transitions, circuit breaker events, security flags)
- **Data lineage** — every output traces back to: which user → which pack → which transcript → which chunks → which LLM call → which prompt template version
- **Event-sourced status** — pack status is derived from an event log, not a mutable column, so concurrent workers never clobber each other's updates

### LLMOps
- **Model registry** — tracks every known model (name, quantization level, context length) so quality data can be compared across models
- **A/B prompt testing** — route a percentage of jobs to a candidate prompt version; compare quality scores before promoting it
- **Prompt regression suite** — a CLI script (`pnpm eval:prompts`) runs a golden test set against a new prompt template before it can be activated. Blocks promotion if quality drops.
- **Quality drift detection** — a nightly job checks 7-day rolling quality scores per section type; if any drop >10% from the 30-day baseline, an alert is written to the audit log and surfaces in the dashboard
- **Token budget tracking** — total tokens used per user per day is tracked and visible in the UI; runaway jobs trigger an audit log alert

### Security
- **Prompt injection protection** — user content is stripped of known injection markers and wrapped in XML delimiters that the system prompt declares untrusted
- **Rate limiting** — 10 pack creations per user per hour; 5 login attempts per IP per minute; 100 API requests per user per minute
- **File upload security** — MIME type verified via magic bytes (not just file extension); filenames sanitized; temp files deleted immediately after parsing
- **HTTP security headers** — Helmet.js sets CSP, HSTS, X-Frame-Options on every response
- **CORS** — only the app's own origin is whitelisted

### Observability
- **Structured logs** — every log line is JSON with a correlation ID (`request_id`) that threads through the API, worker, and AI service so any request can be traced end-to-end
- **Prometheus metrics** — 15+ metrics covering LLM latency, queue depth, quality scores, circuit breaker state, token usage, security events, and RAG retrieval stats
- **Grafana dashboard** — pre-built panels for the job pipeline funnel, LLM latency percentiles, quality drift, queue health, and security events
- **Bull Board** — web UI at `/admin/queues` showing all active, waiting, completed, and failed jobs with the ability to retry from the DLQ
- **Health endpoints** — `/health` (liveness check) and `/health/deep` (checks Postgres, Redis, LLM reachability, AI service, circuit breaker states, and queue depths)

### Infrastructure
- **Separate API and worker processes** — the web API is stateless and thin; all heavy work runs in a separate worker process that can be scaled independently or run on a different machine
- **PgBouncer** — sits between Node and Postgres to multiplex connections; prevents connection exhaustion when multiple workers are running
- **Nginx** — single ingress point; handles rate limiting, SSL termination, and request buffering
- **Docker Compose** — Postgres (with pgvector), PgBouncer, Redis, Nginx, Prometheus, and Grafana all run in Docker; Node, React, and the Python AI service run natively for fast hot reload

### Database
PostgreSQL 16 with the pgvector extension. HNSW indexes on all vector columns for fast approximate nearest-neighbor search. Key tables:

| Table | What it stores |
|---|---|
| `users` | Accounts |
| `refresh_tokens` | Hashed refresh tokens for session rotation |
| `study_packs` | One row per pack |
| `transcripts` | Full transcript text |
| `chunks` | Semantic chunks with embeddings (for RAG) |
| `outputs` | Generated content per section per pack (8 types including formatted transcript) |
| `llm_calls` | Every prompt sent and response received |
| `quality_scores` | Evaluation results per section per stage |
| `embeddings` | Item-level vectors for cross-pack deduplication |
| `prompt_templates` | Versioned LLM prompts |
| `audit_log` | Append-only event log |
| `jobs` | Job tracking with heartbeat |
| `dlq` | Failed jobs for inspection and replay |
| `pack_summaries` | Denormalized read model for fast library loads |
| `pack_status_events` | Event log for pack status (event-sourced) |
| `model_registry` | Known LLM models and their capabilities |
| `prompt_experiments` | A/B test results per prompt version |
