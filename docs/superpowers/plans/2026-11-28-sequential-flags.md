# Sequential Mode Flags Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the owner flag / unflag questions in Sequential Mode, saved per topic in `localStorage`, shown on the grid, cleared by Reset progress.

**Architecture:** A small storage module (`src/lib/sequentialFlags.ts`) mirrors `sequentialProgress.ts` for a second key holding an array of question ids. `App.tsx` reuses its existing `flaggedIds` state for both modes: in Sequential Mode it is loaded from storage at quiz start and every toggle goes through the storage module; Exam Mode stays in-memory as today.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-28-sequential-flags-design.md`

## Global Constraints

- Storage key: `quiz-maker:sequential-flags:<topicId>`; value: JSON array of question id strings.
- Existing progress key `quiz-maker:sequential:<topicId>` and its format are not changed.
- Summary line: `40 / 64 answered · 30 ✓ · 10 ✗ · 3 ⚑` (i.e. today's line + ` · ${flagged} ⚑`).
- Square `aria-label` adds `, flagged`, e.g. `Question 4, correct, flagged`.
- Reset confirm text: `Reset all saved progress and flags for "<topic>"? This cannot be undone.`
- Answers stay final; flagging never changes locked state or scoring.
- Exam Mode flags still end with the attempt; Training Mode has no flags.
- Lint clean: `npm run lint -- --max-warnings=0`; tests: `npm test`.
- Branch `feat/sequential-flags` in a worktree (if the harness made `worktree-agent-<id>`, rename it with `git branch -m feat/sequential-flags`).
- Every commit: lint first, use the `git-smart-commit` skill, end with the `Co-Authored-By: <current Claude model> <noreply@anthropic.com>` trailer (CLAUDE.md).

## Review Focus

1. Switching topics: flags of topic A must not appear on topic B (load per topic; `handleRestart` already clears `flaggedIds`).
2. Sequential → Exam on the same topic: the exam starts with no flags.
3. Two tabs: a toggle in tab 2 must not drop a flag set in tab 1 (toggle re-reads storage) — Task 1 test.
4. Flag ids no longer in the bank must not inflate the ⚑ count (count over `questions`, not the set size).
5. F in Training Mode does nothing; F on a locked / reviewed Sequential question still toggles the flag only.

---

### Task 1: Flag storage module

**Files:**
- Create: `src/lib/sequentialFlags.ts`
- Test: `src/lib/sequentialFlags.test.ts`

**Interfaces:**
- Consumes: `ProgressStorage`, `defaultStorage` from `src/lib/sequentialProgress.ts`.
- Produces:
  - `flagsKey(topicId: string): string`
  - `loadFlags(topicId: string, storage?: ProgressStorage | null): Set<string>`
  - `toggleSavedFlag(topicId: string, questionId: string, storage?: ProgressStorage | null): Set<string>` — re-reads storage, toggles one id, writes, returns the new set.
  - `resetFlags(topicId: string, storage?: ProgressStorage | null): void`
  - (`storage` defaults to `defaultStorage()` in all three.)

- [x] **Step 1: Write the failing tests** (reuse the `memoryStorage` / `throwingStorage` helpers pattern from `sequentialProgress.test.ts`)
  - `flagsKey('t1')` → `'quiz-maker:sequential-flags:t1'`.
  - `loadFlags` with nothing stored → empty set; with `'["q1","q2"]'` → `{q1,q2}`.
  - `loadFlags` with `'not json'`, `'{"q1":true}'`, `'null'` → empty set; with `'["q1",3,null]'` → `{q1}`.
  - `loadFlags` with `null` storage or `throwingStorage` → empty set, no throw.
  - `toggleSavedFlag('t1','q1', s)` on empty → returns `{q1}` and stored value parses to `["q1"]`; second call → `{}` and stored `[]`.
  - Two tabs: store `["q1"]` directly, then `toggleSavedFlag('t1','q2', s)` → `{q1,q2}`.
  - `toggleSavedFlag` with `throwingStorage` returns `{q1}` without throwing.
  - `resetFlags('t1', s)` removes the key and leaves `quiz-maker:sequential:t1` untouched.

- [x] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run src/lib/sequentialFlags.test.ts` — Expected: FAIL (module not found).

- [x] **Step 3: Implement the four functions in `src/lib/sequentialFlags.ts`**
  try/catch around every storage access, like `sequentialProgress.ts`; writes are best effort. `toggleSavedFlag` may reuse `toggleFlag` from `examState.ts`.

- [x] **Step 4: Run tests to verify they pass**
  Run: `npm test` — Expected: all PASS.

- [x] **Step 5: Lint and commit**
  `npm run lint -- --max-warnings=0` clean, then commit via `git-smart-commit` (e.g. `feat: Add saved flag storage for sequential mode`).

### Task 2: Wire flags into Sequential Mode

**Files:**
- Modify: `src/App.tsx` (sequential load effect ~L120-133, `handleToggleFlag` ~L278, `handleSequentialReset` ~L356, `flaggedCount` ~L497, header Flag button ~L528, sequential `QuestionNavigator` ~L586-596, keyboard comment ~L294)

**Interfaces:**
- Consumes: `loadFlags`, `toggleSavedFlag`, `resetFlags` from Task 1; existing `flaggedIds` / `setFlaggedIds`, `toggleFlag`.

- [x] **Step 1: Load flags at Sequential start** — in the sequential `.then`, `setFlaggedIds(loadFlags(selectedTopic.id))` next to `setSequentialProgress(progress)`.

- [x] **Step 2: Toggle in both modes** — `handleToggleFlag`: return if no current question or mode is neither Exam nor Sequential; in Sequential `setFlaggedIds(toggleSavedFlag(selectedTopic.id, currentQuestion.id))`; in Exam keep `toggleFlag` as today. Update the shortcut comment to "F flag in Exam and Sequential Mode".

- [x] **Step 3: Show the header Flag button** when `isExam || isSequential` (same markup, same classes).

- [x] **Step 4: Grid** — sequential `getSquare` adds `flagged: flaggedIds.has(q.id)` and the `, flagged` label suffix; summary gets ` · ${flaggedCount} ⚑`; compute `flaggedCount` for `isExam || isSequential` over `questions` (not the set size).

- [x] **Step 5: Reset** — use the confirm text from Global Constraints; on OK also call `resetFlags(selectedTopic.id)` and `setFlaggedIds(new Set())`.

- [x] **Step 6: Verify** — `npm test`, `npm run build` and `npm run lint -- --max-warnings=0` all clean. Then in `npm run dev`: flag answered (green/red) and unanswered squares in Sequential, reload → flags still there; F toggles; Reset clears answers and flags; switch to another topic → no flags; Exam on same topic starts unflagged; Training shows no Flag button and F does nothing.

- [x] **Step 7: Commit** via `git-smart-commit` (e.g. `feat: Add persistent flags to sequential mode`).

Status: done
