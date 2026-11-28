# Sequential Retry Quiz Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "Create retry quiz (N)" button in Sequential Mode that downloads a question-bank JSON of the wrong + flagged questions under a version-bumped file name.

**Architecture:** Pure helpers in `src/lib/retryQuiz.ts` (selection, file-name bump, JSON text) with Vitest tests. `App.tsx` adds the button to the Sequential navigator actions; its handler re-reads the bank unshuffled (newly exported `loadQuestionBank`), selects, serialises, and triggers a browser download via a small DOM helper.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-28-sequential-retry-quiz-design.md`

## Global Constraints

- Included = saved progress `isCorrect === false` **or** flagged; only ids in the current bank; each id at most once; original bank file order.
- Questions copied unchanged from an **unshuffled** load of the bank (all fields, same ids, original option order) — never from the in-memory (option-shuffled) questions.
- File name from topic `fileName`: trailing `-v<N>` before `.json` → `-v<N+1>`; else append `-v2`. `cpsaf.json` → `cpsaf-v2.json`, `cpsaf-v2.json` → `cpsaf-v3.json`, `aws-ai-ml-old.json` → `aws-ai-ml-old-v2.json`.
- Button label `Create retry quiz (N)`, below Reset progress in the Sequential navigator; disabled when N = 0; available any time.
- No side effects on progress, flags, strikes, current question or the bank. No `topics.json` output.
- Tests and committed docs use made-up fixtures, never private question content.
- Lint clean: `npm run lint -- --max-warnings=0`; tests: `npm test`; build: `npm run build`.
- Branch `feat/sequential-retry-quiz` in a worktree (if the harness made `worktree-agent-<id>`, rename it with `git branch -m feat/sequential-retry-quiz`).
- Every commit: lint first, use the `git-smart-commit` skill, end with the `Co-Authored-By: <current Claude model> <noreply@anthropic.com>` trailer (CLAUDE.md).

## Review Focus

1. A bank with duplicate ids (the app already warns about them): the download must not contain the same id twice — Task 1 test.
2. `fileName` without `.json` (the loader accepts both) still yields `<name>-v2.json` — Task 1 test.
3. `-v` not at the end (e.g. `v2-notes.json`, `cpsaf-v2x.json`) must not be treated as a version — Task 1 test.
4. Progress / flag ids no longer in the bank are ignored in the count and the file — Task 1 test.
5. Bank load failure: the button must not crash the quiz screen; tell the user it failed — Task 2.

---

### Task 1: Retry quiz helpers

**Files:**
- Create: `src/lib/retryQuiz.ts`
- Test: `src/lib/retryQuiz.test.ts`

**Interfaces:**
- Consumes: `SequentialProgress` type from `src/lib/sequentialProgress.ts`.
- Produces:
  - `nextVersionFileName(fileName: string): string`
  - `selectRetryQuestions<T extends { id: string }>(bank: readonly T[], progress: SequentialProgress, flags: ReadonlySet<string>): T[]`
  - `retryQuizJson(questions: readonly unknown[]): string` — `JSON.stringify(questions, null, 2) + '\n'`.

- [x] **Step 1: Write the failing tests**
  - `nextVersionFileName`: `'cpsaf.json'`→`'cpsaf-v2.json'`; `'cpsaf-v2.json'`→`'cpsaf-v3.json'`; `'cpsaf-v9.json'`→`'cpsaf-v10.json'`; `'aws-ai-ml-old.json'`→`'aws-ai-ml-old-v2.json'`; `'cpsaf'`→`'cpsaf-v2.json'`; `'cpsaf-v2x.json'`→`'cpsaf-v2x-v2.json'`; `'v2-notes.json'`→`'v2-notes-v2.json'`.
  - `selectRetryQuestions` with bank `[a,b,c,d,e]` (made-up `{id, text}` objects), progress `a` correct, `b` wrong, `c` correct, `e` wrong, plus `zz` wrong (not in bank); flags `{c, d, yy}` → returns `[b, c, d, e]` (same object references, bank order).
  - Duplicate ids: bank `[a, b, b2]` where `b2.id === 'b'`, `b` wrong → returns `[b]` only (first occurrence).
  - Nothing wrong or flagged → `[]`.
  - `retryQuizJson([{id:'x'}])` → `'[\n  {\n    "id": "x"\n  }\n]\n'`; round-trips with `JSON.parse` to an equal array.

- [x] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run src/lib/retryQuiz.test.ts` — Expected: FAIL (module not found).

- [x] **Step 3: Implement the three functions in `src/lib/retryQuiz.ts`**
  Version match is `/-v(\d+)$/` on the name with `.json` stripped.

- [x] **Step 4: Run tests to verify they pass**
  Run: `npm test` — Expected: all PASS.

- [x] **Step 5: Lint and commit** — `npm run lint -- --max-warnings=0` clean, then commit via `git-smart-commit` (e.g. `feat: Add retry quiz helpers for sequential mode`).

### Task 2: Create retry quiz button

**Files:**
- Modify: `src/services/questionService.ts` (export `loadQuestionBank`, unchanged behaviour)
- Create: `src/lib/download.ts`
- Modify: `src/App.tsx` (Sequential `QuestionNavigator` `actions`, after the Reset progress button ~L600-620; new handler near `handleSequentialReset`)

**Interfaces:**
- Consumes: Task 1's `nextVersionFileName`, `selectRetryQuestions`, `retryQuizJson`; `loadQuestionBank(fileName: string): Promise<Question[]>`.
- Produces: `downloadTextFile(fileName: string, text: string, mimeType?: string): void` in `src/lib/download.ts` (Blob + object URL + temporary `<a download>`, URL revoked after click; default mime `application/json`).

- [x] **Step 1: Export `loadQuestionBank`** from `src/services/questionService.ts` (add `export`, no other change).

- [x] **Step 2: Add `downloadTextFile`** in `src/lib/download.ts` with the signature above.

- [x] **Step 3: Button** — in the Sequential navigator `actions`, after Reset progress: outline button `Create retry quiz ({retryCount})`, `disabled={retryCount === 0}`, where `retryCount = selectRetryQuestions(questions, sequentialProgress, flaggedIds).length` (in-memory questions are fine for counting: ids are the same).

- [x] **Step 4: Handler** `handleCreateRetryQuiz` (async): `if (!selectedTopic) return`; `const bank = await loadQuestionBank(selectedTopic.fileName)`; `const picked = selectRetryQuestions(bank, sequentialProgress, flaggedIds)`; if none, return; `downloadTextFile(nextVersionFileName(selectedTopic.fileName), retryQuizJson(picked))`. Wrap in try/catch: on error `console.error` and `window.alert('Could not create the retry quiz.')`. No state changes.

- [ ] **Step 5: Verify** — `npm test`, `npm run build`, `npm run lint -- --max-warnings=0` all clean. Then in `npm run dev`, Sequential Mode on a topic with some wrong and flagged answers: button shows the right count; click → `<topic>-v2.json` downloads; it contains exactly the wrong + flagged questions in bank order with original option order and all fields; answers, flags and current question unchanged; 0 wrong/flagged → button disabled.

- [x] **Step 6: Commit** via `git-smart-commit` (e.g. `feat: Add create retry quiz button to sequential mode`).
