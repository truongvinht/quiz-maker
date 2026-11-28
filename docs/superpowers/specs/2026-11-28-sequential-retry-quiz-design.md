# Sequential mode: create retry quiz — design

**Size:** small change (short design). Status: **approved by the owner, 2026-11-28**.

## Intent

After working through a topic in Sequential Mode, the owner wants one click to produce a new quiz made
of the questions they got wrong plus the ones they flagged, so they can drill those as their own topic.
This is the built-in version of the one-time retry quiz from the 2026-11-19 retry-quiz spec. The new
quiz carries the original's name with the version bumped (e.g. "CPSA-F v2", then "v3").

## Goals / non-goals / anti-goals

- Goals: a **Create retry quiz** button in the Sequential grid panel, next to **Reset progress**, that
  downloads a question-bank JSON file of the wrong + flagged questions, with a version-bumped file name.
- Non-goals (owner): writing files into the project, a `topics.json` entry or snippet, auto-discovering
  new files, storing the quiz in the browser. The owner copies the file into `src/data/private/` and
  adds the `topics.json` entry (name, id, icon, description, count) by hand.
- Anti-goals: changing the owner's answers, flags, progress or the original bank; questions altered in
  the copy (shuffled options, missing fields, changed ids); a question appearing twice.

## Approaches

Owner chose: download the file (vs. saving the quiz in the browser, or a dev-server helper that writes
into `src/data/private/`), and download **only** the question file (vs. also a `topics.json` snippet,
or the app auto-registering files without a `topics.json` entry). The build itself has one sensible
way: build the JSON in the page and start a normal browser download (Blob + `<a download>`).
Clipboard copy was rejected: the owner would still have to create the file by hand.

## Design

- **Button:** in the Sequential `QuestionNavigator` actions, an icon-only 🔁 outline button on the
  same row as Reset progress, to its right (Reset takes the remaining width). Tooltip and
  `aria-label`: `Create retry quiz from N wrong or flagged question(s)`, or
  `Create retry quiz: nothing wrong or flagged` when N = 0, where N is the number of questions that
  will be included. *Owner, 2026-11-28:* changed from a full-width `Create retry quiz (N)` button
  below Reset because it drew too much attention. *My call:* disabled when N = 0; available at any
  time, not only after the run is complete.
- **Selection:** a question is included if its saved progress entry has `isCorrect === false` **or**
  it is flagged (answered correctly or not answered at all). Only ids present in the current bank count.
  Each question at most once, in the original bank's file order.
- **Content:** each included question copied unchanged from the bank file (all fields, same ids,
  original option order). `loadSequentialQuiz` shuffles options (`randomizeAnswerOptions`), so the
  copy must come from an unshuffled load of the bank (`loadQuestionBank` in
  `src/services/questionService.ts`, currently not exported), not from the in-memory question objects.
  Output: a JSON array, same shape as the bank files.
- **File name:** from the topic's `fileName`: a trailing `-v<N>` before `.json` becomes `-v<N+1>`;
  otherwise `-v2` is appended. `cpsaf.json` → `cpsaf-v2.json`, `cpsaf-v2.json` → `cpsaf-v3.json`,
  `aws-ai-ml-old.json` → `aws-ai-ml-old-v2.json`.
- **No side effects:** progress, flags, strikes, current question and the bank stay as they are.

## Constraints

- Static Vite app: banks are build-time JSON under `src/data/` and `src/data/private/` (gitignored);
  the page cannot write project files.
- Sequential progress: `src/lib/sequentialProgress.ts`; flags: `src/lib/sequentialFlags.ts` and
  `flaggedIds` in `App.tsx`; grid buttons: the Sequential `QuestionNavigator` `actions` in `App.tsx`.
- Pure logic (selection, file-name bump, JSON output) in `src/lib/` with Vitest tests; lint clean
  (`npm run lint -- --max-warnings=0`).
- Committed docs and tests carry no private question content (use made-up fixtures).
- Implementation on `feat/sequential-retry-quiz` in a worktree, not on `main`.

## Left to the builder

- JSON formatting of the download (indentation; trailing newline).
- Exact button style (outline vs. default), within the existing panel buttons.
