---
name: quiz-study-report
description: Use when the owner of this quiz-maker project asks for a study report, wants their wrong answers explained, or wants a quiz review of a sequential quiz, usually after pasting saved progress or flags from the browser
---

# Quiz Study Report

Explains the questions the owner got wrong or flagged in a sequential quiz. A script selects and resolves the questions; you search the web for concepts and write the report in the chat.

## 1. Input

Get from the owner:

- **Topic id.** Ask if unclear. A pasted key name contains it: `quiz-maker:sequential:<id>` (progress) or `quiz-maker:sequential-flags:<id>` (flags).
- **Progress value** (required) and **flags value** (optional).

Hint if they don't know where to find them: browser DevTools, Application, Local Storage, click the key, copy the value.

## 2. Run

Write each paste to its own file in your **session scratchpad directory**, never into the repo. Then, from the repo root:

```
node --no-warnings --experimental-strip-types .claude/skills/quiz-study-report/scripts/collect.ts --topic <id> --progress <file> [--flags <file>]
```

- Exit 1: show the one-line message and stop.
- Output JSON: `{ topic, bankFile, counts: {wrong, flagged}, warnings, items }`. Items come in bank order; each has `status` (`wrong`, `flagged-correct`, `flagged-unanswered`), `question`, `yourAnswer`, `correctAnswer`, `parts`, `explanation`, `markers` (`unverified`, `old`, `keyMismatch`). `question` has `text`, `options`, `steps`, `scenarios`, `matchingOptions`.
- Standard questions: `yourAnswer: null` means unanswered. Ordering/matching: top-level `yourAnswer` is always null and `correctAnswer` is empty; use `parts[]` (`prompt`, `yourAnswer`, `correctAnswer`, `isRight`), where `parts[].yourAnswer: null` means no answer for that step or pair.
- No `items`: say there is nothing to review and stop.

## 3. Search

For each item you show, search the web. Queries contain **only** service names, terms and concepts (for example `AWS Lambda cold start`). Never put question, option or scenario wording in a query. Prefer official sources: AWS documentation for AWS topics, the iSAQB curriculum and glossary for CPSA-F, Anthropic documentation for CCAR-P. Search again on every run.

## 4. Report (in the chat)

Write in the bank's language. Sort items: `wrong` first, then flagged, each group in bank order.

**Header:** topic, counts (wrong / flagged), `warnings` (shown only here, once), and a **⚠️ Check these** list of entries where a source disagrees with the key, `markers.unverified`, `markers.old`, or `markers.keyMismatch`.

**Each entry:**

- Question and all options (keep `[OLD]` as is; for ordering/matching list the steps or pairs)
- **Your answer** vs. **Correct answer**; for ordering/matching name every wrong step or pair explicitly, and mark unanswered ones
- **Why your pick is wrong:** the trap in each option the owner chose. Omit for `flagged-correct`; for `flagged-unanswered` just explain the correct answer.
- **Why the correct answer is right:** from `explanation` plus the sources
- **Why the other options don't fit:** only for `flagged-correct` standard questions: one line per option that is not in the correct answer, saying what rules it out. Skip for ordering and matching.
- **Remember:** one line
- **Sources:** links

**Overrides:**

- `markers.keyMismatch`: skip "Why your pick is wrong" and "Why the other options don't fit". Add: "The answer key changed since you answered: the stored verdict was <correct|wrong>, the current key gives <correct|wrong>." Explain only the current keyed answer.
- `markers.unverified` or `markers.old`: replace all "Why…" sections with **What the concepts mean** (neutrally explain each option the owner picked and each keyed option, no verdict; for `flagged-correct` standard questions explain every option) and the line **Keyed answer — not confirmed**. Remember and Sources stay. This also governs the explanation of a `keyMismatch` entry.

## 5. Rules

- Never change or argue against the answer key. If a source disagrees, mark the entry ⚠️, give both views with the link, and pick no side.
- `unverified` or `old`: mark ⚠️, say the answer isn't confirmed, explain the concept only and don't defend the keyed answer.
- More than 10 items: show 10, then ask before the next 10.
- Privacy: the pasted data and the report stay in the conversation. Write neither to any file in the repo.
