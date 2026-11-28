# Quiz study report skill — design

**Size:** project (full design). Status: **approved by the owner, 2026-11-28**.

## Intent

The owner works through topics in Sequential Mode to prepare for certification exams. Afterwards
they want to learn from what went wrong. For every question they answered wrong or flagged, they want
an explanation of **why their pick was wrong** and **why the correct answer is right**, plus a short
**remember line** that helps them recall the right answer.

This is a Claude Code skill, not an app feature. The app stays unchanged. The report is shown
**directly in the Claude Code conversation**. No file is written (owner's decision, 2026-11-28).

## Goals

- A project skill the owner invokes in Claude Code, giving it the Sequential Mode localStorage
  content they copied from DevTools (Application → Local Storage) and naming the quiz.
- The skill outputs a study report in the chat. Each entry has the question, the owner's pick vs.
  the correct answer, why the pick is wrong, why the correct answer is right, a remember line, and
  sources found by web search.

## Non-goals

- No app change (no export button, no reading the browser's storage files from disk).
- No report file, and no create-new / update handling. Every run builds the report fresh from the
  pasted data. *(Owner dropped the file; the earlier file / update design is withdrawn.)*
- No change to progress, flags, the question banks or their answer keys.
- Strike-outs are not covered: they live in memory only and are never saved.
- Questions answered correctly and not flagged get no entry.

## Anti-goals (a failure even if it technically works)

- The report misstates what the owner picked or what the correct answer is.
- The skill "corrects" the bank's answer key, or argues confidently for an answer that is marked
  unverified or outdated. It must not teach the owner something wrong with confidence.
- Private question wording leaves the machine through web search queries.
- The skill writes pasted data or question content to any file in the repo.

## Constraints and facts from the code

- **Progress:** localStorage key `quiz-maker:sequential:<topicId>`. The value is a JSON object keyed by
  question id: `{ selection, isCorrect, answeredAt }`. `selection` is
  `{ kind: 'options', ids: string[] }` (standard questions; ids are the bank's option ids, which stay
  stable even though options are shuffled on screen) or `{ kind: 'entries', entries: [number, string][] }`
  (ordering: `[stepNumber, chosen text]`; matching: `[scenario id, chosen text]`). Validation rules
  exist in `src/lib/sequentialProgress.ts` (`isSavedAnswer`, `loadProgress`).
- **Flags:** key `quiz-maker:sequential-flags:<topicId>`. The value is a JSON array of question ids
  (`src/lib/sequentialFlags.ts`).
- **Catalog:** `src/data/private/topics.json` maps topic `id` → `fileName`. Public topics are in
  `src/data/topics.ts` (`aws-basics` → `src/data/aws-basics.json`). Bank shape: `Question` in
  `src/types/quiz.ts` (`options`/`correctAnswers`, `steps[].correctAnswer`,
  `scenarios[].correctAnswer` + `matchingOptions`, `explanation`).
- **Markers already in the banks** (counted on 2026-11-28): in one bank, every explanation starts with
  `⚠️ Unverified:`. In two other banks, a few explanations contain `⚠️` in the middle of the text. In
  one bank, every question text starts with `[OLD]` (possibly outdated). `[OLD]` must never be removed.
- **Languages:** banks may be English or German. A German CPSA-F set is planned (2026-11-16 spec), but
  no German bank is in `topics.json` today.
- **Tooling:** Node v22.14.0 is installed. Vitest and ESLint are configured (`npm test`,
  `npm run lint -- --max-warnings=0`). No new dependencies.
- Committed code, tests and docs carry **no private question content** (use made-up fixtures).
- Project rule (CLAUDE.md): when something can't be verified, mark it ⚠️, don't guess.

## Approaches

1. **Instructions only (`SKILL.md`).** Claude joins pasted data and the bank itself. This is the
   simplest, but it's error-prone on large banks (464 questions) and on matching/ordering diffs, which
   is exactly the anti-goal "misstates the pick".
2. **`SKILL.md` + helper script — chosen by the owner.** A Node script does the mechanical join
   deterministically. Claude does the judgment work (search, explanations, remember lines, writing).
3. **Script also produces the report skeleton.** The layout is fully fixed, but changing the look
   means changing code.

The owner chose 2.

## Design

### Skill

- Location: `.claude/skills/quiz-study-report/` in this repo (`SKILL.md` + script), committed.
  It contains instructions and code only, no questions. *(My call.)*
- Invocation: the owner calls the skill, pastes the progress value, optionally the flags value, and
  names the quiz (or pastes the key name, which contains the topic id). If the quiz isn't clear, the
  skill asks for it.

### Helper script (deterministic part)

Input: topic id, pasted progress JSON, optional pasted flags JSON.

It does:

1. Resolve the bank file via `topics.json` / the public topic list. If the topic is unknown, stop
   with a clear error.
2. Validate the pasted JSON with the same per-entry rules as `isSavedAnswer` / `loadFlags`, but
   **strictly**, unlike `loadProgress`, which drops bad entries silently. *(My call.)*
   - If the paste can't be parsed, or isn't an object (progress) or an array (flags): stop with an error.
   - If single entries are invalid: skip each one and list it by id in a `warnings` output. The
     report shows these at the top.
3. Select questions: stored `isCorrect === false` **or** flagged. Each question appears at most once,
   in bank order, the same way `src/lib/retryQuiz.ts` selects them. Ids not present in the bank are
   reported as warnings and skipped.
   - **The stored `isCorrect` decides** what counts as wrong. It's the app's verdict at answer time.
     *(My call.)*
   - Per-step / per-scenario right/wrong is computed against the current bank, matching by
     `stepNumber` / scenario `id`, not by position.
   - If the computed result disagrees with the stored `isCorrect` (e.g. the answer key changed since
     then), the question gets a `keyMismatch` marker. It is listed in "⚠️ Check these" and doesn't
     stop the script. *(My call.)*
4. For each selected question, output structured data: id, type, full question (text, options,
   steps/scenarios), the owner's pick resolved to text, the correct answer resolved to text,
   per-step / per-scenario right/wrong for ordering and matching, the bank `explanation`, status
   (`wrong` / `flagged-correct` / `flagged-unanswered`), and markers: `unverified` if the
   explanation contains `⚠️` anywhere, `old` if the question text contains `[OLD]`, and
   `keyMismatch` (see step 3). *(My call: "contains" rather than "starts with", so a marker in the
   middle of the text is not missed.)*

Output is JSON on stdout for Claude to read. The pasted data reaches the script through stdin or a
temp file in the session scratchpad, never a file in the repo.

The pure logic goes in a testable module with Vitest tests on made-up fixtures, and it is lint clean.

### Report (Claude's part, shown in the chat)

- Language: the bank's language. *(My call.)*
- Top: quiz, counts (wrong / flagged), any warnings from the script, and a **⚠️ Check these** list
  of entries where a source disagrees with the answer key, the answer is unverified or `[OLD]`, or
  there's a `keyMismatch`.
- Order: wrong questions first, then flagged ones. Within each group, the bank's file order.
  *(My call.)*
- Each entry:
  - the question and all options (`[OLD]` kept as is)
  - **Your answer** vs. **Correct answer**. For matching/ordering, the wrong pairs/steps are shown
    explicitly.
  - **Why your pick is wrong:** the specific trap in each option the owner chose
  - **Why the correct answer is right:** built on the bank `explanation` and the web sources
  - **Remember:** one short line
  - **Sources:** links used
  - Flagged questions the owner got right: no "why wrong". The focus is on confirming the reasoning.
    For standard questions, a **Why the other options don't fit** part gives one line per option
    outside the correct answer, saying what rules it out (owner's decision, 2026-11-28). For
    unverified / `[OLD]` entries this becomes a neutral explanation of every option.
    Flagged but unanswered: explain the correct answer.
- **Long reports:** with more than about 10 entries, the skill shows them in batches of 10 and asks
  before continuing. This keeps the terminal readable and lets the owner stop early. *(My call.)*

### Web search

- **Concepts only (owner's decision).** Queries contain only service names, terms and concepts
  (e.g. `SageMaker Ground Truth Plus vs Ground Truth`). They never contain question wording, option
  wording or scenario text.
- Prefer official sources: AWS documentation (AWS topics), the iSAQB curriculum / glossary (CPSA-F),
  Anthropic documentation (CCAR-P).
- **A source disagrees with the answer key:** the answer is not changed, and the skill doesn't pick
  a side. The entry is marked ⚠️ with both views and the link, and listed in "⚠️ Check these".
- **Unverified / `[OLD]` answers:** the entry carries ⚠️ and a note that the answer isn't confirmed.
  The skill explains the concept but doesn't argue for the keyed answer.
- Every run searches again for each entry it shows (there's no file to reuse).

### Privacy

The pasted data and question content stay in the conversation. Nothing is written to the repo or
committed, and nothing beyond concept-only queries leaves the machine.

## Left to the builder

- Script language and placement: a TypeScript module tested by Vitest, run via Node 22's
  `--experimental-strip-types`, or a plain `.mjs`, as long as it is tested, lint clean, needs no new
  dependency, and the validation matches `sequentialProgress.ts` / `sequentialFlags.ts`.
- Stdin vs. scratchpad temp file for the pasted JSON.
- Exact Markdown formatting of entries, within the structure above.
- Whether to batch explanations for many entries (e.g. subagents per batch), as long as the
  concept-only query rule holds.

Status: done
