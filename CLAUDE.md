# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Context

studyBuddy is a local-first AI learning tools project targeting a 12GB GPU. The core pattern: take a large information source, convert it into a structured format, then add interaction or visualization to make learning or creative work easier.

The project is currently in the planning phase. See `ai-project-ideas.md` for the full idea list and MVP ranking.

## Package Manager

This project uses **pnpm** with workspaces. Never use `npm` or `yarn`.

```bash
pnpm install          # install all workspace dependencies
pnpm --filter server dev   # start API server
pnpm --filter worker dev   # start worker process
pnpm --filter client dev   # start Vite dev server
pnpm db:migrate            # run Drizzle migrations (from server/)
pnpm eval:prompts          # run prompt regression suite
```

## Dev Commands

```bash
# Start all infrastructure (Postgres, PgBouncer, Redis, Nginx, Prometheus, Grafana)
docker compose up -d

# Stop infrastructure
docker compose down

# View logs for a specific service
docker compose logs -f postgres
```

**Ports:** App `localhost:80` · API `localhost:3000` · Vite `localhost:5173` · AI service `localhost:8000` · PgBouncer `localhost:5433` · Grafana `localhost:3001` · Prometheus `localhost:9090`

**DB connection string (via PgBouncer):** `postgresql://studybuddy:localdev@localhost:5433/studybuddy`
**DB connection string (direct):** `postgresql://studybuddy:localdev@localhost:5432/studybuddy`

## Top MVP Candidates (from planning doc)

1. **Wikipedia topic to learning tools** — enter a topic, get concept maps, flashcards, quizzes, timelines, and relationship graphs
2. **Lecture-to-study-pack generator** — input transcripts/notes, output summaries, glossary, concept map, flashcards, and quiz questions
3. **Themed crossword puzzle generator** — AI for clue generation and theme extraction, deterministic constraint solver for grid fill

## Intended Local Model Stack

- Instruction model for generation and tutoring
- Embedding model for retrieval, similarity, and clustering
- Optional small VLM for screenshot/diagram understanding
- Deterministic code for layout, validation, graph logic, puzzle constraints

**Rule of thumb:** AI for interpretation, transformation, and drafting. Normal code for correctness, rendering, and control.
