import { describe, it, expect } from 'vitest';
import { nextVersionFileName, selectRetryQuestions, retryQuizJson } from './retryQuiz';
import type { SavedAnswer, SequentialProgress } from './sequentialProgress';

const answer = (isCorrect: boolean): SavedAnswer => ({
  selection: { kind: 'options', ids: ['o1'] },
  isCorrect,
  answeredAt: '2026-01-01T00:00:00.000Z',
});

describe('nextVersionFileName', () => {
  it.each([
    ['cpsaf.json', 'cpsaf-v2.json'],
    ['cpsaf-v2.json', 'cpsaf-v3.json'],
    ['cpsaf-v9.json', 'cpsaf-v10.json'],
    ['aws-ai-ml-old.json', 'aws-ai-ml-old-v2.json'],
    ['cpsaf', 'cpsaf-v2.json'],
    ['cpsaf-v2x.json', 'cpsaf-v2x-v2.json'],
    ['v2-notes.json', 'v2-notes-v2.json'],
  ])('%s -> %s', (input, expected) => {
    expect(nextVersionFileName(input)).toBe(expected);
  });
});

describe('selectRetryQuestions', () => {
  const [a, b, c, d, e] = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, text: `Question ${id}` }));
  const bank = [a, b, c, d, e];

  it('picks wrong and flagged questions in bank order, same references', () => {
    const progress: SequentialProgress = {
      a: answer(true),
      b: answer(false),
      c: answer(true),
      e: answer(false),
      zz: answer(false),
    };
    const result = selectRetryQuestions(bank, progress, new Set(['c', 'd', 'yy']));
    expect(result).toEqual([b, c, d, e]);
    expect(result[0]).toBe(b);
    expect(result[1]).toBe(c);
    expect(result[2]).toBe(d);
    expect(result[3]).toBe(e);
  });

  it('includes each id at most once (first occurrence)', () => {
    const b2 = { id: 'b', text: 'Duplicate b' };
    const result = selectRetryQuestions([a, b, b2], { b: answer(false) }, new Set());
    expect(result).toEqual([b]);
    expect(result[0]).toBe(b);
  });

  it('returns [] when nothing is wrong or flagged', () => {
    expect(selectRetryQuestions(bank, { a: answer(true) }, new Set())).toEqual([]);
  });
});

describe('retryQuizJson', () => {
  it('serialises with 2-space indent and trailing newline', () => {
    expect(retryQuizJson([{ id: 'x' }])).toBe('[\n  {\n    "id": "x"\n  }\n]\n');
  });

  it('round-trips through JSON.parse', () => {
    const qs = [{ id: 'x', n: 1 }, { id: 'y' }];
    expect(JSON.parse(retryQuizJson(qs))).toEqual(qs);
  });
});
