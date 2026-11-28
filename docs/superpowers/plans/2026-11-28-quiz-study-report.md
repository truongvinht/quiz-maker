# Quiz Study Report Skill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A project Claude Code skill that takes pasted Sequential Mode localStorage data, joins it with the quiz bank, and shows a study report (why wrong, why right, remember line, sources) in the chat.

**Architecture:** Pure join/validation logic in `src/lib/studyReport.ts` (Vitest-tested, reuses `sequentialProgress.ts` and `retryQuiz.ts`). A thin Node CLI in the skill folder reads files, calls that module and prints JSON. `SKILL.md` tells Claude how to collect the paste, run the CLI, search concept-only, and write the report into the chat.

**Tech Stack:** TypeScript, Node v22.14.0 with `--experimental-strip-types`, Vitest, ESLint.

**Spec:** `docs/superpowers/specs/2026-11-28-quiz-study-report-design.md`

**Branch:** `feat/quiz-study-report` in a git worktree (see CLAUDE.md: rename a harness `worktree-agent-*` branch with `git branch -m feat/quiz-study-report`).

## Global Constraints

- No app change: nothing under `src/components/`, `src/App.tsx` or the banks is modified.
- No file is written for the report. Pasted data goes only to temp files in the session scratchpad, never into the repo.
- No new dependencies.
- Committed code, tests and docs carry no private question content. Fixtures are made up; the public `src/data/aws-basics.json` may be used for smoke tests.
- Web search queries contain only service names, terms and concepts — never question, option or scenario wording.
- The bank's answer key is never changed or argued against; disagreement / unverified / `[OLD]` → ⚠️ and "⚠️ Check these".
- `[OLD]` in question text is kept as is.
- Lint before every commit: `npm run lint -- --max-warnings=0` must exit 0 with no findings. Commits via the `git-smart-commit` skill, ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (use the committing model's name).
- Runtime value imports inside `src/lib/studyReport.ts` use explicit `.ts` extensions so Node's type stripping can load them (`allowImportingTsExtensions` is already on).

## Review Focus

1. Value copied from the console (`localStorage.getItem(...)`) arrives as a JSON-encoded string (double-encoded) or with surrounding whitespace → it must still parse. Test in Task 1.
2. Progress pasted where flags are expected (object vs. array), or the other way round → a clear error naming which paste is wrong. Test in Task 1.
3. Paste from a different topic → every id is unknown → warnings for each, plus one summary warning that no id matches this bank. Test in Task 1.
4. Ordering/matching answer with a step/scenario missing, or a standard answer with an option id the bank no longer has → part shown as "no answer" / "(unknown option x)", recomputed as wrong, `keyMismatch` if the stored verdict said correct. Tests in Task 1.
5. Nothing wrong and nothing flagged → empty `items`, and the skill says there is nothing to review instead of printing an empty report. Test in Task 1 (empty items), wording in Task 3.

---

### Task 1: Study report core module

**Files:**
- Modify: `src/lib/sequentialProgress.ts` (export the existing `isSavedAnswer`; no behaviour change)
- Create: `src/lib/studyReport.ts`
- Test: `src/lib/studyReport.test.ts`

**Interfaces:**
- Consumes: `isSavedAnswer`, `SequentialProgress`, `SavedAnswer` from `./sequentialProgress.ts`; `selectRetryQuestions` from `./retryQuiz.ts`; `Question` from `../types/quiz.ts` (type import).
- Produces:
  ```ts
  export class StudyReportError extends Error {}
  export type StudyStatus = 'wrong' | 'flagged-correct' | 'flagged-unanswered';
  export interface StudyPart {
    key: number;             // stepNumber (ordering) or scenario id (matching)
    prompt: string;          // "Step <n>" or the scenario text
    yourAnswer: string | null;
    correctAnswer: string;
    isRight: boolean;
  }
  export interface StudyItem {
    id: string;
    type: 'standard' | 'ordering' | 'matching';
    status: StudyStatus;
    flagged: boolean;
    question: Question;              // unchanged bank entry
    yourAnswer: string[] | null;     // standard: "<label>. <text>"; null when unanswered or not standard
    correctAnswer: string[];         // standard: "<label>. <text>"; ordering/matching: [] (see parts)
    parts: StudyPart[] | null;       // ordering/matching only
    explanation: string;
    markers: { unverified: boolean; old: boolean; keyMismatch: boolean };
  }
  export interface StudyReportData {
    counts: { wrong: number; flagged: number };
    warnings: string[];
    items: StudyItem[];
  }
  export function parseProgressPaste(raw: string): { progress: SequentialProgress; warnings: string[] };
  export function parseFlagsPaste(raw: string): { flags: Set<string>; warnings: string[] };
  export function buildStudyReport(bank: readonly Question[], progress: SequentialProgress, flags: ReadonlySet<string>): StudyReportData;
  export function bankFileFor(topicId: string, privateTopics: readonly { id: string; fileName: string }[]): string | null; // "src/data/private/<fileName>" or null
  ```

- [x] **Step 1: Write the failing tests** in `src/lib/studyReport.test.ts` with a made-up bank (one standard single, one standard multi, one ordering with 2 steps, one matching with 2 scenarios, one with `[OLD]` text, one with `⚠️` mid-explanation). Tests:
  - `parseProgressPaste` accepts plain JSON, JSON with surrounding whitespace/newlines, and a double-encoded JSON string (`JSON.stringify(JSON.stringify(obj))`) → same `progress`.
  - `parseProgressPaste('not json')` throws `StudyReportError` with message containing `progress`; `parseProgressPaste('["1"]')` throws with message containing `flags` (array looks like a flags paste).
  - `parseProgressPaste` with one valid and one invalid entry (`{ isCorrect: 'yes' }`) → valid entry kept, `warnings` has one line containing the invalid id.
  - `parseFlagsPaste('["1",2]')` → flags `{"1"}`, one warning; `parseFlagsPaste('{}')` throws with message containing `progress`.
  - `buildStudyReport`: wrong entry → `status: 'wrong'`, `yourAnswer`/`correctAnswer` as `"B. <text>"` lines; flagged + correct → `'flagged-correct'`; flagged + unanswered → `'flagged-unanswered'`, `yourAnswer: null`; flagged + wrong → `'wrong'`, `flagged: true`; correct + unflagged → not in `items`; items in bank order, each id once.
  - `counts`: `wrong` = items with status `'wrong'`, `flagged` = flagged ids present in the bank.
  - Ordering: parts matched by `stepNumber` even when `entries` are out of order; missing step → `yourAnswer: null`, `isRight: false`.
  - Matching: parts matched by scenario `id`, `prompt` is the scenario text.
  - `keyMismatch`: stored `isCorrect: true` but selection no longer matches the key → `true`; standard selection with an option id not in the bank → `yourAnswer` contains `"(unknown option x)"`, `keyMismatch: true` when stored as correct; normal wrong answer → `false`.
  - Markers: `[OLD]` text → `old: true`; `⚠️` anywhere in explanation → `unverified: true`.
  - Unknown ids in progress or flags → one warning per id; when no progress/flag id matches the bank at all (and the paste wasn't empty) → an extra warning containing `wrong topic`.
  - Nothing wrong or flagged → `items: []`, counts `0/0`.
  - `bankFileFor('cpsaf', [{ id: 'cpsaf', fileName: 'cpsaf.json' }])` → `'src/data/private/cpsaf.json'`; unknown → `null`.

- [x] **Step 2: Run tests to verify they fail**
  Run: `npx vitest run src/lib/studyReport.test.ts`
  Expected: FAIL (module not found).

- [x] **Step 3: Implement `src/lib/studyReport.ts`** with the interfaces above. Export `isSavedAnswer` from `sequentialProgress.ts`. Use `selectRetryQuestions` for selection/order. Recompute correctness: standard = same id set as `correctAnswers`; ordering/matching = every step/scenario answered with its `correctAnswer` (matched by key). `keyMismatch = answered && recomputed !== stored isCorrect`. Double-encoded paste: if the first `JSON.parse` yields a string, parse that string once more.

- [x] **Step 4: Run tests to verify they pass**
  Run: `npx vitest run src/lib/studyReport.test.ts && npm test`
  Expected: all PASS (existing suites unchanged).

- [x] **Step 5: Lint and commit**
  Run: `npm run lint -- --max-warnings=0` → exit 0, no output findings. Then commit `src/lib/studyReport.ts`, `src/lib/studyReport.test.ts`, `src/lib/sequentialProgress.ts` via `git-smart-commit`.

### Task 2: Collect CLI

**Files:**
- Create: `.claude/skills/quiz-study-report/scripts/collect.ts`

**Interfaces:**
- Consumes: `parseProgressPaste`, `parseFlagsPaste`, `buildStudyReport`, `bankFileFor`, `StudyReportError` from `../../../../src/lib/studyReport.ts`.
- Produces: command
  `node --experimental-strip-types .claude/skills/quiz-study-report/scripts/collect.ts --topic <id> --progress <file> [--flags <file>]`
  run from the repo root. Success: exit 0, stdout = `JSON.stringify({ topic, bankFile, ...StudyReportData }, null, 2)`. Failure (`StudyReportError`, unknown topic, missing file, bad args): exit 1, one-line message on stderr, nothing on stdout.

- [x] **Step 1: Implement `collect.ts`.** Repo root = four levels above the script (`new URL('../../../../', import.meta.url)`). Bank: `bankFileFor` against `src/data/private/topics.json` (absent file → `[]`), else `src/data/<topicId>.json` if it exists (public topics), else error `Unknown topic "<id>"` listing known ids. Never write any file.

- [x] **Step 2: Smoke test with the public bank.** In the session scratchpad write `progress.json` = `{"1":{"selection":{"kind":"options","ids":["b"]},"isCorrect":false,"answeredAt":"2026-11-28T10:00:00Z"},"4":{"selection":{"kind":"entries","entries":[[1,"x"]]},"isCorrect":false,"answeredAt":"2026-11-28T10:01:00Z"}}` and `flags.json` = `["2"]`.
  Run: `node --experimental-strip-types .claude/skills/quiz-study-report/scripts/collect.ts --topic aws-basics --progress <scratch>/progress.json --flags <scratch>/flags.json`
  Expected: exit 0; JSON with `counts: {"wrong":2,"flagged":1}`, items `1`, `2`, `4` in that order, item `2` status `flagged-unanswered`, item `4` with `parts`.

- [x] **Step 3: Smoke test failures.**
  Run with `--topic nope` → exit 1, stderr contains `Unknown topic`. Run with a progress file containing `oops` → exit 1, stderr mentions `progress`. Confirm `git status --short` shows no new files outside the skill folder.

- [x] **Step 4: Lint and commit**
  Run: `npm run lint -- --max-warnings=0` → exit 0. Commit `collect.ts` via `git-smart-commit`.

### Task 3: SKILL.md

**Files:**
- Create: `.claude/skills/quiz-study-report/SKILL.md`

**Interfaces:**
- Consumes: the CLI command and JSON shape from Task 2.

- [x] **Step 1: Write `SKILL.md`** (use superpowers:writing-skills). Frontmatter `name: quiz-study-report`, description that triggers on "study report", "explain my wrong answers", "quiz review" for this quiz-maker project. The body fixes:
  - **Input:** ask for the topic (or take it from a pasted key name `quiz-maker:sequential:<id>` / `quiz-maker:sequential-flags:<id>`), the progress value, optionally the flags value. Short DevTools hint (Application → Local Storage → copy value).
  - **Run:** write each paste to a temp file in the session scratchpad (never the repo), run the Task 2 command. On exit 1 show the message and stop. Show `warnings` before anything else. Empty `items` → say there is nothing to review and stop.
  - **Search:** per item, concept-only queries (service names / terms only; never question, option or scenario wording), official sources first (AWS docs for AWS topics, iSAQB curriculum/glossary for CPSA-F, Anthropic docs for CCAR-P).
  - **Report in the chat**, in the bank's language: header (topic, counts, warnings, "⚠️ Check these" list: source disagrees with key, `unverified`, `old`, `keyMismatch`), then wrong items, then flagged items, bank order. Per entry: question + all options (`[OLD]` kept), Your answer vs. Correct answer (wrong parts/steps explicit), Why your pick is wrong (each chosen wrong option's trap; omitted for flagged-correct), Why the correct answer is right (from `explanation` + sources), Remember (one line), Sources (links).
  - **⚠️ rules:** never change or argue against the key; disagreement → both views + link; `unverified`/`old` → note that the answer isn't confirmed, explain the concept only.
  - **Batches:** more than 10 items → show 10, ask before the next 10.
  - **Privacy:** don't write the report or pasted data to any file in the repo.

- [x] **Step 2: Dry run the skill** on the Task 2 smoke data (`aws-basics`): follow `SKILL.md` end to end in a fresh subagent. Check: warnings shown first, three entries in order 1 → 4 → 2 (wrong before flagged), entry 2 has no "why wrong", ordering entry shows the wrong step, every search query used contains no question wording.

- [x] **Step 3: Lint and commit**
  Run: `npm run lint -- --max-warnings=0` → exit 0. Commit `SKILL.md` via `git-smart-commit`.

Status: done
