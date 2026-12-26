# Architecture — LeetCode Learning Tracker

## 1. High-Level Architecture

A local-first TypeScript monorepo using npm workspaces:

```text
backend/              # Hono + Node.js + TypeScript + Zod + Prisma + SQLite
  data/               # Read-only reference Excel workbooks
  prisma/             # Prisma schema and SQLite database (dev.db)
  src/
    db/               # Prisma Client singleton
    shared/           # Zod schemas, TypeScript domain types, constants, enums
    lib/              # Error handling & slug helpers
    modules/          # Domain modules (problems, attempts, comments, reviews, analytics, graph, ai, imports, settings)
    scripts/          # Seed & normalization scripts
frontend/             # React 19 + Vite + Tailwind CSS + Radix + TanStack Table/Query + React Flow + Recharts + Motion
docs/                 # Product, architecture, database, design system, audit, and roadmap docs
```

## 2. Key Architectural Decisions

### 2.1 Workspaces (`backend/` & `frontend/`)
- `npm` v11 is installed natively (no `pnpm` required), managing `backend` and `frontend` workspaces from the root `package.json` with unified scripts (`dev`, `build`, `test`, `typecheck`, `db:*`).
- Domain constants and Zod validation schemas live in `backend/src/shared/`, alongside Prisma schema/database files in `backend/prisma/` and client initialization in `backend/src/db/`.

### 2.2 Backend (`backend/` — Hono + Node.js)
- Modular domain layout under `backend/src/modules/`:
  - `problems` — CRUD, filtering, sorting, pagination, bulk updates, inline edits
  - `attempts` — historical attempt recording, outcome/mode tracking, automatic problem status sync
  - `comments` — chronological learning observations, search, filtering, extracted signals review
  - `reviews` — revisit queue, scheduling, completion logging
  - `analytics` — SQL/Prisma aggregations for overview, difficulty, topic mastery, time breakdown, independence, activity
  - `graph` — deterministic graph builder (Problem ↔ Topic/Concept/Pattern/Mistake) + manual/AI node & edge CRUD + review workflow
  - `ai` — provider-independent `AIProvider` interface, `GeminiCliProvider` adapter (`spawn` with fixed binary path, timeout, output limit, cancellation, no shell injection), Zod output validation, insight approval workflow, weekly report generator
  - `imports` — Excel (`.xlsx`) parser (`exceljs`), format auto-detection (`TRACKING_LOG` & `ROADMAP_TEMPLATE`), preview, idempotent transactional commit, CSV/XLSX export
  - `settings` — local preferences, AI provider config & health check
  - `companies` — company tags, per-company frequency lists, idempotent CSV import (bundled IBM list or uploaded CSV)
- Centralized error handler middleware returning consistent `{ error: { code, message, details? } }` responses.
- Business logic lives in `*.service.ts` files; route handlers only parse/validate inputs and serialize responses.

### 2.3 Frontend (`frontend/` — React + Vite)
- Client-side routing via `react-router-dom`.
- Server state managed by `@tanstack/react-query` with clean query keys and optimistic/invalidated mutations.
- Problem Tracker powered by `@tanstack/react-table` with sorting, multi-facet filtering, column visibility/resizing, row selection, bulk actions, inline editing, keyboard navigation, persistent preferences (`localStorage`), and URL-synced filters.
- Knowledge Graph powered by `@xyflow/react` with deterministic dagre/grid layout, node-type filtering, search, neighborhood highlighting, inspector drawer, and evidence links.
- Analytics powered by `recharts` styled strictly in the monochromatic `db-studio` palette.
- Subtle motion transitions via `motion/react` respecting `prefers-reduced-motion`.

### 2.4 AI Provider Security Boundary
- Frontend can only request predefined `analysisScope` values and `providerId`.
- Backend resolves the configured executable path (default `gemini` from `PATH` or user-configured path in settings, validated against an allowlist of known adapters).
- Invoked via `child_process.spawn(cmd, args, { shell: false })` (on Windows, resolving `.cmd` safely without interpolating user strings into shell commands), with stdin prompt piping, strict timeout (default 120s), stdout byte cap (2MB), and abort controller support.
- AI output is extracted, parsed as JSON, validated with Zod, and saved with `reviewState = 'PENDING'`. It never mutates `Problem`, `Attempt`, or `Comment` directly.
