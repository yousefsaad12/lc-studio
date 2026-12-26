# Database Design — Prisma + SQLite

## 1. Design Principles

- **Normalized, pragmatic schema:** No speculative tables; every table directly serves a product requirement.
- **SQLite compatibility:** Use string-backed enums (validated via Zod in `backend/src/shared`) for clean SQLite migrations and zero friction.
- **Full traceability:** Attempts, Comments, Learning Signals, Knowledge Edges, and AI Runs are independently traceable with explicit foreign keys and timestamps.
- **Separation of truth:** User-authored `Comment` rows are never overwritten by AI; AI extractions live in `LearningInsight` and `KnowledgeEdge` with `origin = 'AI_SUGGESTED'` and `reviewState = 'PENDING'`.

## 2. Core Entities

### `Problem`
- `id` (Int, PK, autoincrement)
- `slug` (String, unique) — canonical dedup key (from LeetCode URL or normalized title)
- `leetcodeNumber` (Int?, indexed) — e.g. `560`, `1`, `null` if unknown
- `title` (String) — clean display title
- `originalTitle` (String?) — raw title from workbook for auditability
- `leetcodeUrl` (String?)
- `difficulty` (String: `EASY | MEDIUM | HARD`)
- `status` (String: `NOT_STARTED | IN_PROGRESS | SOLVED | NEEDS_REVIEW | FAILED`)
- `needsReview` (Boolean, default `false`)
- `confidence` (Int?, 1–5)
- `nextReviewAt` (DateTime?)
- `lastAttemptedAt` (DateTime?)
- `lastSolvedAt` (DateTime?)
- `needsMetadata` (Boolean, default `false`) — flags untitled imported rows (Rows 3–5)
- `sourceWorkbook` (String?), `sourceSheet` (String?), `sourceRow` (Int?)
- `createdAt`, `updatedAt`

### `Topic` & `ProblemTopic`
- `Topic`: `id`, `name` (unique), `slug` (unique), `category` (`TOPIC | PATTERN | DATA_STRUCTURE`), `createdAt`
- `ProblemTopic`: composite PK `(problemId, topicId)`, cascade delete

### `Company` & `ProblemCompany`
- `Company`: `id`, `name` (unique), `slug` (unique), `createdAt`
- `ProblemCompany`: `id`, `problemId`, `companyId`, `frequency` (Float?), `createdAt`, unique `(problemId, companyId)`, cascade delete
- Untagged problems are linked to the placeholder company `Unknown` (`unknown`). Tagging a problem with a real company removes the `Unknown` link.

### `Attempt`
- `id` (Int, PK)
- `problemId` (Int, FK → `Problem`, cascade delete, indexed)
- `attemptedAt` (DateTime?) — nullable because 30 workbook rows have no date (never fabricate dates!)
- `outcome` (String: `ACCEPTED | WRONG_ANSWER | COULD_NOT_SOLVE | TIME_LIMIT_EXCEEDED | PARTIAL`)
- `solvingMode` (String: `INDEPENDENT | HINT_ASSISTED | EDITORIAL_ASSISTED | SOLUTION_REVIEW | REATTEMPT`)
- `solvedIndependently` (Boolean, default `false`)
- `usedHints` (Boolean, default `false`)
- `usedEditorial` (Boolean, default `false`)
- `submitCount` (Int, default `1`)
- `readingTimeMin` (Int?)
- `thinkingTimeMin` (Int?)
- `codingTimeMin` (Int?)
- `debugTimeMin` (Int?)
- `totalTimeMin` (Int?)
- `initialApproach` (String?)
- `finalApproach` (String?)
- `timeComplexity` (String?)
- `spaceComplexity` (String?)
- `confidence` (Int?, 1–5)
- `lessonsLearned` (String?)
- `importHash` (String?, unique) — idempotent workbook import key
- `createdAt`, `updatedAt`

### `Comment`
- `id` (Int, PK)
- `problemId` (Int, FK → `Problem`, cascade delete, indexed)
- `attemptId` (Int?, FK → `Attempt`, set null on delete)
- `category` (String: `GENERAL | APPROACH | MISTAKE | INSIGHT | COMPLEXITY | REVIEW`)
- `content` (String)
- `source` (String: `USER | IMPORT`, default `USER`)
- `importHash` (String?, unique)
- `createdAt`, `updatedAt`

### `Review`
- `id` (Int, PK)
- `problemId` (Int, FK → `Problem`, cascade delete, indexed)
- `scheduledFor` (DateTime?)
- `completedAt` (DateTime?)
- `status` (String: `PENDING | COMPLETED | SKIPPED`)
- `outcome` (String?)
- `confidenceBefore` (Int?)
- `confidenceAfter` (Int?)
- `notes` (String?)
- `createdAt`, `updatedAt`

### `KnowledgeNode` & `KnowledgeEdge`
- `KnowledgeNode`:
  - `id` (Int, PK)
  - `key` (String, unique) — e.g. `problem:12`, `topic:sliding-window`, `mistake:rushing-constraints`
  - `type` (String: `PROBLEM | ALGORITHM | PATTERN | DATA_STRUCTURE | CONCEPT | MISTAKE | MISCONCEPTION | KNOWLEDGE_GAP | LEARNING_INSIGHT`)
  - `label` (String)
  - `description` (String?)
  - `problemId` (Int?, unique, FK → `Problem`, cascade delete)
  - `topicId` (Int?, unique, FK → `Topic`, cascade delete)
  - `origin` (String: `USER_CONFIRMED | DETERMINISTIC | AI_SUGGESTED`)
  - `reviewState` (String: `APPROVED | PENDING | REJECTED`, default `APPROVED`)
  - `metadataJson` (String?)
  - `createdAt`, `updatedAt`
- `KnowledgeEdge`:
  - `id` (Int, PK)
  - `sourceId` (Int, FK → `KnowledgeNode`, cascade delete)
  - `targetId` (Int, FK → `KnowledgeNode`, cascade delete)
  - `relationType` (String: `USES_PATTERN | REQUIRES_DS | EXPOSES_MISTAKE | SHARES_CONCEPT | INDICATES_GAP | DEPENDS_ON | REVIEW_IMPROVES | RECURRING_DIFFICULTY | BELONGS_TO_TOPIC`)
  - `origin` (String: `USER_CONFIRMED | DETERMINISTIC | AI_SUGGESTED`)
  - `reviewState` (String: `APPROVED | PENDING | REJECTED`, default `APPROVED`)
  - `confidence` (Float?)
  - `evidenceSummary` (String?)
  - `evidenceCommentIdsJson` (String?) — JSON array of `Comment.id`
  - `aiRunId` (Int?, FK → `AIAnalysisRun`, set null on delete)
  - `createdAt`, `updatedAt`
  - Unique constraint on `(sourceId, targetId, relationType)`

### `AIAnalysisRun` & `LearningInsight`
- `AIAnalysisRun`:
  - `id` (Int, PK)
  - `provider` (String: `gemini-cli | custom-cli | mock`)
  - `scope` (String: `SINGLE_PROBLEM | SELECTED_PROBLEMS | TOPIC | RECENT_COMMENTS | FULL_HISTORY | WEEKLY_REVIEW`)
  - `scopeParamsJson` (String?)
  - `status` (String: `PENDING | RUNNING | COMPLETED | FAILED | CANCELLED`)
  - `promptSummary` (String?)
  - `rawOutput` (String?)
  - `validatedOutputJson` (String?)
  - `errorMessage` (String?)
  - `startedAt`, `completedAt`, `createdAt`
- `LearningInsight`:
  - `id` (Int, PK)
  - `aiRunId` (Int?, FK → `AIAnalysisRun`, set null on delete)
  - `problemId` (Int?, FK → `Problem`, set null on delete)
  - `commentId` (Int?, FK → `Comment`, set null on delete)
  - `category` (String: `PATTERN | DATA_STRUCTURE | CONCEPT | MISTAKE | MISCONCEPTION | KNOWLEDGE_GAP | STRATEGY | COMPLEXITY | IMPLEMENTATION | IMPROVEMENT | RECOMMENDATION`)
  - `title` (String)
  - `description` (String)
  - `confidence` (Float?)
  - `evidenceJson` (String?) — array of `{ problemId?, commentId?, quote? }`
  - `provider` (String?)
  - `analysisVersion` (String?)
  - `reviewState` (String: `PENDING | ACCEPTED | REJECTED`, default `PENDING`)
  - `createdAt`, `updatedAt`

### `WeeklyReport`
- `id` (Int, PK)
- `aiRunId` (Int?, FK → `AIAnalysisRun`, set null on delete)
- `weekStart` (DateTime)
- `weekEnd` (DateTime)
- `summary` (String)
- `reportJson` (String) — structured sections with evidence citations
- `dataSufficiencyNote` (String?)
- `createdAt`

### `ImportBatch` & `UserPreference`
- `ImportBatch`: `id`, `filename`, `workbookType`, `sheetName`, `totalRows`, `createdCount`, `updatedCount`, `skippedCount`, `errorCount`, `reportJson`, `createdAt`
- `UserPreference`: `key` (String, PK), `valueJson` (String), `updatedAt`
