# Product Requirements — LeetCode Learning Tracker

## 1. Product Vision

Transform the existing Excel-based LeetCode workflow into a local, high-density engineering learning workspace that measures **algorithmic mastery and independent problem-solving**, not just solved counts.

## 2. Core User Goals

1. **Problem Management (Spreadsheet-first):** Fast, keyboard-friendly TanStack Table workspace inspired by `db-studio.sh`, preserving all Excel tracking fields (`Reading/Thinking/Coding/Debug/Total Time`, `Submit Count`, `By yourself?`, `Revisit`, `Comments`, `Difficulty`, `Topics`).
2. **Attempt & Review History:** Track multiple attempts per problem with structured solving modes (`INDEPENDENT`, `HINT_ASSISTED`, `EDITORIAL_ASSISTED`, `SOLUTION_REVIEW`, `REATTEMPT`), outcomes (`ACCEPTED`, `WRONG_ANSWER`, `COULD_NOT_SOLVE`, `TIME_LIMIT_EXCEEDED`, `PARTIAL`), complexity notes, confidence, and revisit scheduling.
3. **Comments as Learning Evidence:** Append-only chronological observations tied to problems and optionally specific attempts. User-authored comments are strictly separated from AI-extracted learning signals.
4. **Evidence-Based Analytics:** Real database-backed metrics covering progress, difficulty, topic strength/weakness (backed by attempt & revisit evidence, never just low counts), time-phase breakdown (Reading vs Thinking vs Coding vs Debugging), independence rate, and activity trends. Empty/insufficient data states are shown honestly.
5. **Interactive Knowledge Graph:** React Flow graph connecting Problems, Patterns, Data Structures, Concepts, Mistakes, Misconceptions, Knowledge Gaps, and Learning Insights. Every edge carries an origin (`USER_CONFIRMED`, `DETERMINISTIC`, `AI_SUGGESTED`), review state, and evidence links.
6. **Provider-Independent AI Assistant (Gemini CLI):** Run structured analyses over selected scopes (single problem, topic, recent comments, full history, weekly review) via local `gemini` CLI without requiring paid APIs. Strict JSON validation, human-in-the-loop accept/reject workflow, and full app usability without AI.
7. **Weekly AI Learning Report:** Traceable weekly synthesis of repeated mistakes, difficult patterns, improving/weak concepts, independence trends, and revisit recommendations with historical report archive.

## 3. Non-Goals

- Multi-user accounts, authentication, or cloud sync (single-user local app).
- Fabricated historical data or hardcoded dashboard metrics.
- Arbitrary shell command execution from the UI.
- Silently promoting AI suggestions to verified facts.
