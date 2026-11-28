import type { SequentialProgress } from './sequentialProgress';

const JSON_EXT = /\.json$/;
const VERSION_SUFFIX = /-v(\d+)$/;

// 'cpsaf.json' -> 'cpsaf-v2.json'; 'cpsaf-v2.json' -> 'cpsaf-v3.json'
export function nextVersionFileName(fileName: string): string {
  const base = fileName.replace(JSON_EXT, '');
  const match = VERSION_SUFFIX.exec(base);
  if (match) {
    return `${base.slice(0, match.index)}-v${Number(match[1]) + 1}.json`;
  }
  return `${base}-v2.json`;
}

// Questions answered wrong or flagged: bank order, each id once, same references.
export function selectRetryQuestions<T extends { id: string }>(
  bank: readonly T[],
  progress: SequentialProgress,
  flags: ReadonlySet<string>,
): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const q of bank) {
    if (seen.has(q.id)) continue;
    seen.add(q.id);
    if (progress[q.id]?.isCorrect === false || flags.has(q.id)) result.push(q);
  }
  return result;
}

export function retryQuizJson(questions: readonly unknown[]): string {
  return JSON.stringify(questions, null, 2) + '\n';
}
