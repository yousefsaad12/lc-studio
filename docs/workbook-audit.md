# Workbook Audit — `LeetCode (1).xlsx` & `NeetCode250-Template.xlsx`

## 1. Executive Summary

Two Excel workbooks were supplied as reference datasets:

| Workbook | Local Copy | Sheets | Role |
|---|---|---|---|
| `LeetCode (1).xlsx` | `backend/data/LeetCode (1).xlsx` | 1 (`LeetCode`) | **Primary source of truth** for actual personal solving history, timing breakdowns, statuses, independence, revisit flags, and learning comments (92 active records). |
| `NeetCode250-Template.xlsx` | `backend/data/NeetCode250-Template.xlsx` | 2 (`Template`, `<Insert Year>`) | **Secondary roadmap checklist** containing 256 rows (248 unique problems) organized into 18 NeetCode 250 topic sections, all currently unsolved (`Solved? = False`). |

Both original files are stored read-only in `backend/data/` and are never mutated by the application.

---

## 2. Worksheet Inventory

### 2.1 `LeetCode (1).xlsx` — Sheet `LeetCode`

- **Total non-empty rows:** 230 (Rows 1–230)
- **Row 1:** Column headers (14 columns)
- **Row 2:** Summary formula row (`AC Averages =>`) computing AC count (`73`), average submit count (`1.4`), average reading/thinking/coding/debug/total times (`4 / 11 / 4 / 4 / 22 min`), independent AC count (`71`), and non-AC count (`19`).
- **Rows 3–94:** **92 active problem records**.
- **Rows 95–230:** 136 blank template rows (pre-filled with `=SUM(D95:G95)` evaluating to `0`, and 18 rows with `Meduim` pre-selected in Column I). Must be skipped on import.
- **Hyperlinks:** 89 Excel cell hyperlinks on Column A (`A6:A94`), pointing to `https://leetcode.com/problems/<slug>/`.
- **Formulas:** 237 formulas total (`SUM(Dn:Gn)` for Total Time in Column H, plus Row 2 aggregate formulas).

#### Actual Schema (`LeetCode` sheet)

| Col | Header | Data Type | Non-Empty (of 92) | Observed Values / Conventions |
|---|---|---|---|---|
| A | `Problem Name` | String (+ Hyperlink) | 89 (3 blank) | 38 prefixed with LeetCode number (`560. Subarray Sum Equals K`), 50 plain titles, 1 raw URL (`https://leetcode.com/problems/maximum-absolute-sum-of-any-subarray/description/`), 3 empty (Rows 3–5). |
| B | `Status` | Enum string | 92 | `AC` (73), `CS` (12 — Couldn't Solve), `WA` (7 — Wrong Answer) |
| C | `Submit Count` | Number | 92 | Integer ≥ 0 (0 for some `CS` rows, 1–5 for others) |
| D | `Reading Time(m)` | Number (minutes) | 92 | Minutes spent reading problem statement |
| E | `Thinking Time(m)` | Number (minutes) | 92 | Minutes spent designing approach |
| F | `Coding Time(m)` | Number (minutes) | 92 | Minutes spent writing code |
| G | `Debug Time(m)` | Number (minutes) | 92 | Minutes spent debugging |
| H | `Total Time(m)` | Formula `SUM(D:G)` | 92 | Total minutes spent |
| I | `Problem Level` | Enum string | 92 | `Easy` (29), `Meduim` (60 — typo for `Medium`), `Hard` (3) |
| J | `By yourself?` | Boolean string | 92 | `YES` (73), `NO` (19) |
| K | `Category` | Comma-separated tags | 92 | 16 distinct tags: `Array` (47), `Hashing` (19), `Two Pointer` (13), `DP` (12), `Sorting` (11), `Binary Tree` (10), `Greedy` (9), `Prefix Sum` (8), `Math` (5), `Binary Search` (5), `String` (4), `Sliding Window` (4), `Mapping` (2), `Brute Force` (1), `Heap` (1), `LinkedList` (1) |
| L | `Try Agian` | Enum string (typo) | 92 | `Complete` (68), `Revisit` (24) |
| M | `Solved Date` | Excel Serial Date | 62 (30 blank) | Ranges from `2025-05-10` to `2026-11-18` |
| N | `1-2 line Comments\nAbout your approach` | Free text | 42 (50 blank) | Rich personal learning reflections, mistakes, rush behavior, complexity notes, optimal vs brute-force realizations |

---

### 2.2 `NeetCode250-Template.xlsx` — Sheets `Template` & `<Insert Year>`

- Both sheets are identical templates of 275 rows.
- **Structure:** 18 section header rows (Column B blank, Column C = topic name) + 256 problem rows.
- **Columns:** `Date`, `Difficulty`, `Problem`, `Links` (`=HYPERLINK("https://leetcode.com/problems/<slug>/", "🔗 Solve")`), `Solved?` (`False` for 244 rows, blank for 12 rows in `Math & Geometry`), `Confidence`, `Attempts`, `Time/Space`.
- **Difficulties:** `Easy` (60), `Medium` (161), `Hard` (35).
- **Duplicates within sheet (8):**
  - `Word Break II` (Backtracking Hard & 1-D DP Medium)
  - `Palindromic Substrings`, `Decode Ways`, `Coin Change`, `Maximum Product Subarray`, `Longest Increasing Subsequence`, `Partition Equal Subset Sum` (duplicated inside 1-D DP)
  - `Valid Parenthesis String` (duplicated inside Greedy as Medium and Hard)
- **Unique problems:** 248.

---

## 3. Data Quality & Integrity Findings

1. **Typographical inconsistencies in `LeetCode (1).xlsx`:**
   - `Problem Level` uses `Meduim` (60/60 medium rows). Normalized to `MEDIUM` on import while preserving raw source metadata.
   - Header `Try Agian` is misspelled. Normalized to `reviewState` (`COMPLETE` vs `REVISIT`).
2. **Missing problem names (Rows 3, 4, 5):**
   - Rows 3, 4, and 5 have no `Problem Name` and no hyperlink, but contain valid `AC` status, timing data, categories, and comments (e.g., *"Two-pointer approach — match as many characters of t as possible while traversing s..."*).
   - **Rule:** Never invent problem titles and never drop these records. Import them as `Untitled Problem (Row 3)` / `(Row 4)` / `(Row 5)` with `sourceRow` preserved and `needsMetadata = true` so the user can identify them later.
3. **URL in `Problem Name` (Row 58):**
   - `https://leetcode.com/problems/maximum-absolute-sum-of-any-subarray/description/`
   - Extract URL to `leetcodeUrl`, derive clean slug `maximum-absolute-sum-of-any-subarray` and title `Maximum Absolute Sum of Any Subarray`, preserving raw value in `originalTitle`.
4. **LeetCode Number Prefixing:**
   - 38 rows include numeric prefixes (`560. Subarray Sum Equals K`, `1. Two Sum`). Parse `leetcodeNumber` into a dedicated nullable integer column and store the clean title separately.
5. **Status & Independence Semantics:**
   - `AC` + `Complete` → `SOLVED`
   - `AC` + `Revisit` → `NEEDS_REVIEW`
   - `WA` or `CS` + `Revisit` → `NEEDS_REVIEW` (with attempt outcome `WA` / `CS`)
   - `WA` or `CS` + `Complete` → `FAILED` / `IN_PROGRESS` (none observed; all `WA`/`CS` are `Revisit`)
   - Preserving the exact workbook status (`AC`, `WA`, `CS`) on the imported `Attempt` record ensures zero loss of fidelity.
6. **Duplicate Detection:**
   - Zero duplicates within `LeetCode (1).xlsx`.
   - Stable deduplication key: normalized `slug` (from LeetCode URL if present, else normalized title). For rows 3–5 with empty titles, deterministic synthetic slug `untitled-row-3`, `untitled-row-4`, `untitled-row-5`.
7. **No Fabricated History:**
   - Each active row in `LeetCode (1).xlsx` produces **at most one** initial `Attempt` record (preserving `submitCount`, `readingTimeMin`, `thinkingTimeMin`, `codingTimeMin`, `debugTimeMin`, `totalTimeMin`, `outcome`, `solvedIndependently`, and `attemptedAt = solvedDate` when present, else `null`).
   - Each non-empty comment produces **one** `Comment` record linked to both the `Problem` and that initial `Attempt`.
   - `NeetCode250-Template.xlsx` rows produce `Problem` + `Topic` records with status `NOT_STARTED` and **zero** fabricated attempts.

---

## 4. Column Mapping (`LeetCode (1).xlsx` → Database)

| Excel Column | Target Table.Column | Transformation |
|---|---|---|
| `Problem Name` (text) | `Problem.title`, `Problem.leetcodeNumber`, `Problem.originalTitle` | Strip leading `^\d+\.\s*` into `leetcodeNumber`; extract URL if raw URL; fallback `Untitled Problem (Row N)` |
| `Problem Name` (hyperlink) | `Problem.leetcodeUrl`, `Problem.slug` | Preserve exact URL; parse slug from `/problems/<slug>/` |
| `Status` (`AC`/`WA`/`CS`) | `Attempt.outcome` + `Problem.status` | `AC`→`ACCEPTED`, `WA`→`WRONG_ANSWER`, `CS`→`COULD_NOT_SOLVE`; derive `Problem.status` with `Try Agian` |
| `Submit Count` | `Attempt.submitCount` | Integer |
| `Reading Time(m)` | `Attempt.readingTimeMin` | Integer |
| `Thinking Time(m)` | `Attempt.thinkingTimeMin` | Integer |
| `Coding Time(m)` | `Attempt.codingTimeMin` | Integer |
| `Debug Time(m)` | `Attempt.debugTimeMin` | Integer |
| `Total Time(m)` | `Attempt.totalTimeMin` | Integer (verified against sum) |
| `Problem Level` | `Problem.difficulty` | `Easy`→`EASY`, `Meduim`/`Medium`→`MEDIUM`, `Hard`→`HARD` |
| `By yourself?` | `Attempt.solvedIndependently`, `Attempt.solvingMode` | `YES`→`true`/`INDEPENDENT`, `NO`→`false`/`EDITORIAL_ASSISTED` |
| `Category` | `Topic` + `ProblemTopic` | Split on `,`, trim, normalize casing (`LinkedList`→`Linked List`, `Two Pointer`→`Two Pointers` optional or preserve exact canonical name) |
| `Try Agian` | `Problem.needsReview` / `Problem.status` | `Revisit`→`needsReview = true` (`NEEDS_REVIEW`), `Complete`→`false` |
| `Solved Date` | `Attempt.attemptedAt`, `Problem.lastSolvedAt` | Convert Excel serial date to ISO `DateTime`; `null` if blank |
| `1-2 line Comments` | `Comment.content` | Preserve exact text, `category = 'APPROACH'`, `source = 'IMPORT'` |

---

## 5. Idempotent Import Strategy

1. Every import creates an `ImportBatch` record with filename, sheet name, checksum/timestamp, counts (`created`, `updated`, `skipped`, `errors`), and detailed row-level report.
2. **Preview before commit:** `POST /api/imports/preview` parses the uploaded `.xlsx` file in memory, auto-detects workbook format (`TRACKING_LOG` vs `ROADMAP_TEMPLATE`), and returns normalized rows, duplicate matches, warnings (e.g., empty titles, typos fixed), and invalid rows.
3. **Idempotent commit:** `POST /api/imports/commit` executes inside a Prisma transaction:
   - Matches existing `Problem` by `slug` (or `sourceSheet + sourceRow` for untitled rows).
   - Never overwrites user-edited fields or deletes user-added comments/attempts on re-import.
   - Deduplicates imported attempts and comments via deterministic `importHash`.
4. **Export support:** `GET /api/imports/export?format=csv|xlsx` exports the current problem tracker state cleanly.
