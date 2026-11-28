# Sequential Mode Strike-Out Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Offer Exam Mode's answer-option strike-out in Sequential Mode, in memory for the session only.

**Architecture:** `App.tsx` passes its existing `struckOptions` / `handleToggleStrike` to `QuestionCard` in Sequential Mode too, plus a new `onUnstrike` callback backed by the tested `withoutSelectedStrikes`. `QuestionCard` shows the toggle in both modes and, in Sequential Mode, calls `onUnstrike` when a struck option is selected (click or number key). Exam Mode's un-strike path is untouched.

**Tech Stack:** React 19, TypeScript, Vite, Tailwind, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-28-sequential-strike-out-design.md`

## Global Constraints

- Standard (A/B/C/D) questions only; no strikes on matching / ordering questions.
- Strikes are in memory only; cleared on reload, on leaving the quiz (`handleRestart` → `clearExamState`, existing) and on Reset progress.
- Selecting a struck option removes its strike; un-striking never adds a strike; deselecting does not bring it back.
- A strike never changes the selection, locked answer or score. Answered (locked) questions show earlier strikes read-only, toggles disabled (existing `disabled` behaviour).
- Exam Mode strike behaviour unchanged; Training Mode has no strikes; `QuestionCard` keeps reporting live selection only in Exam Mode.
- Lint clean: `npm run lint -- --max-warnings=0`; tests: `npm test`; build: `npm run build`.
- Branch `feat/sequential-strike-out` in a worktree (if the harness made `worktree-agent-<id>`, rename it with `git branch -m feat/sequential-strike-out`).
- Every commit: lint first, use the `git-smart-commit` skill, end with the `Co-Authored-By: <current Claude model> <noreply@anthropic.com>` trailer (CLAUDE.md).

## Review Focus

1. Number keys (1–9) select through `handleOptionSelect` too: picking a struck option by key must also un-strike it.
2. Multiple-choice: deselecting a previously struck-then-selected option leaves it unstruck.
3. Switching topic or Sequential → Exam: no strikes carry over (existing `clearExamState` on leave).
4. Reset progress remounts the card (`resetGeneration`) and must also leave no strikes.
5. Exam Mode: selecting a struck option still un-strikes exactly once (the Exam path is not doubled up into a toggle).

---

### Task 1: Strike-out in Sequential Mode

**Files:**
- Modify: `src/components/QuestionCard.tsx` (props ~L20-40, `handleOptionSelect` ~L105, `AnswerOption` props ~L327-328)
- Modify: `src/App.tsx` (`handleToggleStrike` ~L290, `handleSequentialReset` ~L364, `QuestionCard` props ~L591-592)

**Interfaces:**
- Consumes: `withoutSelectedStrikes(struck, questionId, selectedIds): Map<string, Set<string>>` and `toggleStrike` from `src/lib/examState.ts` (tested, unchanged).
- Produces: new optional `QuestionCard` prop `onUnstrike?: (optionIds: string[]) => void`.

- [ ] **Step 1: QuestionCard** — strike props shown when `mode` is `'exam'` or `'sequential'` (replace the `isExam` gate at the `AnswerOption` call with that). Add `onUnstrike` prop; in `handleOptionSelect`, after the existing early return, when `mode === 'sequential'` and `struckOptionIds?.has(optionId)`, call `onUnstrike?.([optionId])`. Update the prop doc comments ("Exam and Sequential mode").

- [ ] **Step 2: App** — pass `struckOptionIds={isExam || isSequential ? struckOptions.get(currentQuestion.id) : undefined}`, `onToggleStrike={isExam || isSequential ? handleToggleStrike : undefined}`, and `onUnstrike={isSequential ? handleUnstrike : undefined}` where `handleUnstrike(ids: string[])` does `setStruckOptions((prev) => withoutSelectedStrikes(prev, currentQuestion.id, ids))`. Update the comment above `struckOptions` state to cover Sequential.

- [ ] **Step 3: Reset** — in `handleSequentialReset`, on OK also `setStruckOptions(new Map())`.

- [ ] **Step 4: Verify** — `npm test`, `npm run build`, `npm run lint -- --max-warnings=0` all clean. Then in `npm run dev`, Sequential Mode: strike an option (crossed out, not selected); select it by click → unstruck, deselect (multi-choice) → stays unstruck; same with a number key; submit → strikes still shown, toggles disabled; Reset → no strikes; leave and re-enter → no strikes; matching/ordering show no toggle; Exam strike behaviour as before; Training shows no toggle.

- [ ] **Step 5: Commit** via `git-smart-commit` (e.g. `feat: Add strike-out to sequential mode`).
