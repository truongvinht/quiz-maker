# Sequential mode: strike out answer options — design

**Size:** small change (short design). Status: **approved by the owner, 2026-11-28**.

## Intent

The owner wants the Exam Mode strike-out in Sequential Mode too: cross out answer options they have
ruled out while working through a question. It is a visual aid only.

## Goals / non-goals / anti-goals

- Goals: the same `ab` strike toggle on every option of standard (A/B/C/D) questions in Sequential
  Mode, with the same look and rules as Exam Mode: struck text is crossed out and dimmed, clicking the
  toggle does not select the option, selecting a struck option removes its strike, and a selected
  option cannot be struck.
- Non-goals: saving strikes across reloads (owner chose in-memory only); strikes on matching /
  ordering questions; strikes on the results screen; a keyboard shortcut.
- Anti-goals: a strike changing the selection, the locked answer or the score; any change to Exam
  Mode strike behaviour; Training Mode getting strikes.

## Approaches

1. **Share Exam's strike state; remove the strike on click** (chosen by owner). Reuse `struckOptions`
   and `handleToggleStrike` in `App.tsx`. Selecting a struck option un-strikes it at the click, inside
   `QuestionCard`, instead of through Exam's live-selection reporting. Small, reuses tested helpers,
   keeps Exam's answer tracking out of Sequential.
2. Turn on Exam's live-selection reporting in Sequential. Rejected: it pushes Exam's in-progress
   answer tracking (which feeds Exam's "answered" grid) into a mode that does not use it.
3. Separate Sequential strike state. Rejected: duplicates existing, tested logic.

## Design

- **Lifetime:** in memory for the current quiz session, as in Exam Mode. Cleared on reload, on leaving
  the quiz (`handleRestart` → `clearExamState`, as today) and — *my call* — on **Reset progress**.
- **Where shown:** standard questions in Sequential Mode, answered or not. On an answered (locked)
  question the strikes made earlier in the session still show, read-only; the toggles are disabled
  there (existing `disabled` behaviour).
- **Un-strike on select:** in Sequential Mode, when the user selects an option that is struck, the
  strike is removed (not toggled back on later by deselecting). Must be idempotent: it must never add
  a strike.
- **Exam Mode** keeps its current un-strike path (via `handleExamSelectionChange`) unchanged.

## Constraints

- Current code: `AnswerOption.tsx` renders the toggle when `onToggleStrike` is passed and hides the
  strike while selected; `QuestionCard.tsx` passes `struck` / `onToggleStrike` only when `isExam`;
  `App.tsx` passes `struckOptionIds` / `onToggleStrike` only when `isExam`; helpers `toggleStrike`,
  `withoutSelectedStrikes` in `src/lib/examState.ts` (tested).
- `QuestionCard` reports live selection to `App` only in Exam Mode; do not change that.
- Vitest for any new helper; lint clean (`npm run lint -- --max-warnings=0`).
- Implementation on `feat/sequential-strike-out` in a worktree, not on `main`.

## Left to the builder

- The exact callback shape for un-striking from `QuestionCard` (e.g. a separate `onUnstrike(ids)` prop
  backed by `withoutSelectedStrikes`, rather than reusing the toggle).
