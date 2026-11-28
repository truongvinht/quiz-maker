import { isSavedAnswer } from './sequentialProgress.ts';
import type { SavedAnswer, SequentialProgress } from './sequentialProgress.ts';
import { selectRetryQuestions } from './retryQuiz.ts';
import type { Question } from '../types/quiz.ts';

export class StudyReportError extends Error {}

export type StudyStatus = 'wrong' | 'flagged-correct' | 'flagged-unanswered';

export interface StudyPart {
  key: number; // stepNumber (ordering) or scenario id (matching)
  prompt: string; // "Step <n>" or the scenario text
  yourAnswer: string | null;
  correctAnswer: string;
  isRight: boolean;
}

export interface StudyItem {
  id: string;
  type: 'standard' | 'ordering' | 'matching';
  status: StudyStatus;
  flagged: boolean;
  question: Question; // unchanged bank entry
  yourAnswer: string[] | null; // standard: "<label>. <text>"; null when unanswered or not standard
  correctAnswer: string[]; // standard: "<label>. <text>"; ordering/matching: [] (see parts)
  parts: StudyPart[] | null; // ordering/matching only
  explanation: string;
  markers: { unverified: boolean; old: boolean; keyMismatch: boolean };
}

export interface StudyReportData {
  counts: { wrong: number; flagged: number };
  warnings: string[];
  items: StudyItem[];
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

// Plain JSON, or a JSON string holding JSON (double-encoded paste from devtools).
function parseJson(raw: string, what: string): unknown {
  let value: unknown;
  try {
    value = JSON.parse(raw.trim());
    if (typeof value === 'string') value = JSON.parse(value);
  } catch {
    throw new StudyReportError(`Could not read the ${what} paste as JSON.`);
  }
  return value;
}

export function parseProgressPaste(raw: string): {
  progress: SequentialProgress;
  warnings: string[];
} {
  const value = parseJson(raw, 'progress');
  if (Array.isArray(value)) {
    throw new StudyReportError(
      'The progress paste is an array; that looks like the flags paste. Paste the progress object here.',
    );
  }
  if (!isRecord(value)) {
    throw new StudyReportError('The progress paste must be a JSON object keyed by question id.');
  }
  const progress: SequentialProgress = {};
  const warnings: string[] = [];
  for (const [id, entry] of Object.entries(value)) {
    if (id === '__proto__') {
      warnings.push(`Ignored progress entry "${id}": reserved key.`);
      continue;
    }
    if (isSavedAnswer(entry)) progress[id] = entry;
    else warnings.push(`Ignored progress entry "${id}": not a valid saved answer.`);
  }
  return { progress, warnings };
}

export function parseFlagsPaste(raw: string): { flags: Set<string>; warnings: string[] } {
  const value = parseJson(raw, 'flags');
  if (isRecord(value)) {
    throw new StudyReportError(
      'The flags paste is an object; that looks like the progress paste. Paste the flags array here.',
    );
  }
  if (!Array.isArray(value)) {
    throw new StudyReportError('The flags paste must be a JSON array of question ids.');
  }
  const flags = new Set<string>();
  const warnings: string[] = [];
  for (const id of value) {
    if (typeof id === 'string') flags.add(id);
    else warnings.push(`Ignored flag entry ${JSON.stringify(id)}: ids must be strings.`);
  }
  return { flags, warnings };
}

function questionType(q: Question): StudyItem['type'] {
  return q.questionType ?? 'standard';
}

function optionLine(q: Question, id: string): string {
  const opt = q.options?.find((o) => o.id === id);
  return opt ? `${opt.label}. ${opt.text}` : `(unknown option ${id})`;
}

function entriesMap(saved: SavedAnswer | undefined): Map<number, string> {
  return saved?.selection.kind === 'entries' ? new Map(saved.selection.entries) : new Map();
}

function buildParts(q: Question, saved: SavedAnswer | undefined): StudyPart[] {
  const given = entriesMap(saved);
  const rows =
    questionType(q) === 'ordering'
      ? (q.steps ?? []).map((s) => ({
          key: s.stepNumber,
          prompt: `Step ${s.stepNumber}`,
          correctAnswer: s.correctAnswer,
        }))
      : (q.scenarios ?? []).map((s) => ({
          key: s.id,
          prompt: s.text,
          correctAnswer: s.correctAnswer,
        }));
  return rows.map((r) => {
    const yourAnswer = given.get(r.key) ?? null;
    return { ...r, yourAnswer, isRight: yourAnswer === r.correctAnswer };
  });
}

function recomputeCorrect(q: Question, saved: SavedAnswer, parts: StudyPart[] | null): boolean {
  if (parts) return parts.every((p) => p.isRight);
  if (saved.selection.kind !== 'options') return false;
  const chosen = new Set(saved.selection.ids);
  const key = new Set(q.correctAnswers ?? []);
  return chosen.size === key.size && [...key].every((id) => chosen.has(id));
}

export function buildStudyReport(
  bank: readonly Question[],
  progress: SequentialProgress,
  flags: ReadonlySet<string>,
): StudyReportData {
  const bankIds = new Set(bank.map((q) => q.id));
  const warnings: string[] = [];
  const unknownIds = (ids: Iterable<string>, label: string): number => {
    let total = 0;
    for (const id of ids) {
      total++;
      if (!bankIds.has(id)) warnings.push(`Unknown ${label} id "${id}": not in this question bank.`);
    }
    return total;
  };
  const pasted = unknownIds(Object.keys(progress), 'progress') + unknownIds(flags, 'flag');
  const matched =
    Object.keys(progress).some((id) => bankIds.has(id)) || [...flags].some((id) => bankIds.has(id));
  if (pasted > 0 && !matched) {
    warnings.push('No pasted id matches this bank: possibly the wrong topic or bank file.');
  }

  const items: StudyItem[] = selectRetryQuestions(bank, progress, flags).map((q) => {
    const saved = Object.prototype.hasOwnProperty.call(progress, q.id) ? progress[q.id] : undefined;
    const type = questionType(q);
    const flagged = flags.has(q.id);
    const status: StudyStatus =
      saved && !saved.isCorrect ? 'wrong' : saved ? 'flagged-correct' : 'flagged-unanswered';
    const parts = type === 'standard' ? null : buildParts(q, saved);
    const isStandard = type === 'standard';
    const yourAnswer =
      isStandard && saved?.selection.kind === 'options'
        ? saved.selection.ids.map((id) => optionLine(q, id))
        : null;
    const correctAnswer = isStandard ? (q.correctAnswers ?? []).map((id) => optionLine(q, id)) : [];
    return {
      id: q.id,
      type,
      status,
      flagged,
      question: q,
      yourAnswer,
      correctAnswer,
      parts,
      explanation: q.explanation,
      markers: {
        unverified: q.explanation.includes('⚠️'),
        old: q.text.includes('[OLD]'),
        keyMismatch: saved !== undefined && recomputeCorrect(q, saved, parts) !== saved.isCorrect,
      },
    };
  });

  return {
    counts: {
      wrong: items.filter((i) => i.status === 'wrong').length,
      flagged: [...flags].filter((id) => bankIds.has(id)).length,
    },
    warnings,
    items,
  };
}

export function bankFileFor(
  topicId: string,
  privateTopics: readonly { id: string; fileName: string }[],
): string | null {
  const topic = privateTopics.find((t) => t.id === topicId);
  return topic ? `src/data/private/${topic.fileName}` : null;
}
