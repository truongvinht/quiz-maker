import { toggleFlag } from './examState';
import { defaultStorage } from './sequentialProgress';
import type { ProgressStorage } from './sequentialProgress';

export const flagsKey = (topicId: string): string => `quiz-maker:sequential-flags:${topicId}`;

export function loadFlags(
  topicId: string,
  storage: ProgressStorage | null = defaultStorage(),
): Set<string> {
  if (!storage) return new Set();
  try {
    const raw = storage.getItem(flagsKey(topicId));
    if (raw === null) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((id): id is string => typeof id === 'string'));
  } catch {
    return new Set();
  }
}

export function toggleSavedFlag(
  topicId: string,
  questionId: string,
  storage: ProgressStorage | null = defaultStorage(),
): Set<string> {
  // Re-read storage: another tab may have flagged questions this tab doesn't know about.
  const next = toggleFlag(loadFlags(topicId, storage), questionId);
  try {
    storage?.setItem(flagsKey(topicId), JSON.stringify([...next]));
  } catch {
    // best effort: flags stay in memory for this session
  }
  return next;
}

export function resetFlags(
  topicId: string,
  storage: ProgressStorage | null = defaultStorage(),
): void {
  try {
    storage?.removeItem(flagsKey(topicId));
  } catch {
    // best effort
  }
}
