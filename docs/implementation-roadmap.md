# Implementation Roadmap

## Milestone 1 — Discovery & Foundation
- [x] Inspect workspace and uploaded Excel workbooks (`LeetCode (1).xlsx`, `NeetCode250-Template.xlsx`)
- [x] Write Phase Zero docs (`workbook-audit.md`, `product-requirements.md`, `architecture.md`, `database-design.md`, `design-system.md`, `implementation-roadmap.md`)
- [x] Scaffold npm workspaces (`backend`, `frontend`)
- [x] Configure Prisma + SQLite schema, generate client, push schema
- [x] Verify TypeScript compilation across all workspaces

## Milestone 2 — Import & Problem Tracker
- [x] Build Excel workbook parser (`exceljs`) supporting `TRACKING_LOG` (`LeetCode (1).xlsx`) and `ROADMAP_TEMPLATE` (`NeetCode250-Template.xlsx`)
- [x] Implement `/api/imports` (preview, idempotent commit, CSV/XLSX export, batch history) + seed `LeetCode (1).xlsx`
- [x] Implement `/api/problems` (paginated list, search, multi-filter, sort, CRUD, inline patch, bulk update, detail)
- [x] Build `db-studio` App Shell (collapsible sidebar, top bar, `Ctrl+K` search)
- [x] Build Problems page with TanStack Table (sorting, filtering, column visibility/resizing, inline editing, multi-row bulk actions, URL filters, persistent prefs)
- [x] Build Problem Detail page (metadata, LeetCode link, topics, attempts, comments, reviews, AI signals, related problems)

## Milestone 3 — Comments, Attempts & Reviews
- [x] Implement `/api/attempts`, `/api/comments`, `/api/reviews`
- [x] Build Attempt logging form (reading/thinking/coding/debug time, solving mode, outcome, complexity, confidence)
- [x] Build Comment timeline (create/edit/delete, category tags, linked attempt)
- [x] Build Review queue and completion flow

## Milestone 4 — Evidence-Based Analytics & Dashboard
- [x] Implement `/api/analytics` (overview, difficulty, topic mastery with failure/revisit evidence, time breakdown, independence rates, activity timeline)
- [x] Build compact Dashboard page (real DB metrics, recent activity, weak topics, upcoming reviews, quick actions)
- [x] Build Analytics page with Recharts visualizations and honest unavailable/undated states

## Milestone 5 — Knowledge Graph
- [x] Implement `/api/graph` (deterministic graph sync from problems/topics/comments, manual node/edge CRUD, AI suggestion review)
- [x] Build Knowledge Graph page with `@xyflow/react` (node types, edge origins, search, filters, neighborhood highlight, inspector drawer with evidence)

## Milestone 6 — AI Agent Integration (Gemini CLI) & Weekly Reports
- [x] Build provider-independent `AIProvider` interface and `GeminiCliProvider` (safe spawn, timeout, cancellation, output limit, Zod validation)
- [x] Implement `/api/ai` (run analysis by scope, list runs, review insights accept/reject/edit, generate & list weekly reports)
- [x] Build AI Insights & Weekly Reports UI + Settings page (provider config, test connection, workbook import/export)

## Milestone 7 — Testing, Build Verification & Polish
- [x] Write Vitest backend tests (import idempotency, problems CRUD, attempts/comments, analytics accuracy, graph validation, AI output validation)
- [x] Run full test suite (`npm test`) — 9/9 passing
- [x] Run production builds (`npm run build`) — backend and frontend passing
- [x] Update README and roadmap documentation
