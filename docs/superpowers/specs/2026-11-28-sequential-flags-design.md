# Sequential mode: flag questions — design

**Size:** small change (short design). Status: **approved by the owner, 2026-11-28**.

## Intent

During a Sequential run the owner wants to mark questions to come back to and recheck later, including
ones they answered correctly but are unsure about. The flag looks and works like Exam Mode's flag, but
in Sequential Mode it is saved like the answers, so it survives reloads and later sessions.

## Goals / non-goals / anti-goals

- Goals: flag / unflag any question in Sequential Mode (answered or not); flags saved per topic in
  this browser; flag count in the grid's summary line; Reset progress clears flags too.
- Non-goals: a "practise wrong + flagged" quiz or filter (later spec; the saved flag list is meant to
  feed it); flags on the results screen; any change to Exam Mode flags (they still end with the
  attempt) or Training Mode.
- Anti-goals: a flag unlocking a final answer (answers stay final until reset); any change to the
  existing saved-progress format or loss of existing progress; flags lost on reload.

This supersedes the Exam-flags spec (2026-11-20) non-goal "Flags in Training or Sequential Mode" and
its anti-goal "Sequential Mode's grid looking or behaving differently", for flags only.

## Approaches

1. **Separate storage key for flags** (chosen by owner): `quiz-maker:sequential-flags:<topicId>`
   holds an array of flagged question ids. Existing progress untouched; easy for a later retry
   feature to read.
2. Flag inside each answer record. Rejected: unanswered questions have no record, and "answered =
   has a record" plus corrupt-entry filtering would break.
3. Change progress to `{ answers, flags }`. Rejected: needs migration of real saved progress for
   little gain.

## Design

- **Look and controls:** the same header **⚑ Flag / Flagged** toggle (`aria-pressed`, icon-only on
  phones) and the **F** key as Exam Mode, now also shown/active in Sequential Mode. Same F guards
  (no modifiers, not while typing).
- **Grid:** the ⚑ corner mark on top of the existing white / green / red tone. `aria-label` adds
  ", flagged", e.g. "Question 4, correct, flagged". Summary line:
  `40 / 64 answered · 30 ✓ · 10 ✗ · 3 ⚑`.
- **Storage:** flags load with the topic's progress when a Sequential quiz starts. Each toggle
  re-reads the stored list, applies the toggle for that one id, writes it back (so two open tabs don't
  wipe each other's flags), and updates state. Corrupt / unreadable data = no flags; non-string
  entries are dropped. Ids no longer in the bank are ignored for display and counts. Write failures
  are best effort (flag stays in memory), like answers.
- **Reset progress:** removes both keys after the existing confirm. Confirm text mentions flags:
  `Reset all saved progress and flags for "<topic>"? This cannot be undone.`
- **Answers stay final:** flagging never changes the answered / locked state or scoring.

## Constraints

- Current code: Sequential storage in `src/lib/sequentialProgress.ts`; Exam flags in `App.tsx`
  (`flaggedIds`, `handleToggleFlag`) with `toggleFlag` in `src/lib/examState.ts`; the F key is
  parsed in `src/lib/keyboardShortcuts.ts`; the Flag button is rendered only when `isExam`;
  `QuestionNavigator` already supports `flagged` squares.
- Exam flags must still be cleared on submit / leave; Sequential flags must not be.
- Vitest for the storage helpers; lint clean (`npm run lint -- --max-warnings=0`).
- Implementation on `feat/sequential-flags` in a worktree, not on `main`.

## Left to the builder

- Whether Sequential flags share `flaggedIds` state with Exam (loaded from storage in Sequential) or
  use their own state.
- Where the flag-storage helpers live (e.g. next to `sequentialProgress.ts`) and their tests.

Status: done
