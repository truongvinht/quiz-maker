import { describe, it, expect } from 'vitest';
import {
  StudyReportError,
  parseProgressPaste,
  parseFlagsPaste,
  buildStudyReport,
  bankFileFor,
} from './studyReport.ts';
import type { SequentialProgress } from './sequentialProgress.ts';
import type { Question } from '../types/quiz.ts';

const bank: Question[] = [
  {
    id: '1',
    text: 'Pick the colour of grass',
    options: [
      { id: 'a', label: 'A', text: 'Red' },
      { id: 'b', label: 'B', text: 'Green' },
    ],
    correctAnswers: ['b'],
    explanation: 'Grass is green.',
    isMultipleChoice: false,
  },
  {
    id: '2',
    text: 'Pick all fruits',
    options: [
      { id: 'a', label: 'A', text: 'Apple' },
      { id: 'b', label: 'B', text: 'Carrot' },
      { id: 'c', label: 'C', text: 'Pear' },
    ],
    correctAnswers: ['a', 'c'],
    explanation: 'Apple and pear are fruits.',
    isMultipleChoice: true,
  },
  {
    id: '3',
    text: 'Order the steps',
    questionType: 'ordering',
    steps: [
      { stepNumber: 1, options: ['Boil', 'Pour'], correctAnswer: 'Boil' },
      { stepNumber: 2, options: ['Boil', 'Pour'], correctAnswer: 'Pour' },
    ],
    explanation: 'Boil then pour.',
    isMultipleChoice: false,
  },
  {
    id: '4',
    text: 'Match the scenarios',
    questionType: 'matching',
    scenarios: [
      { id: 10, text: 'Scenario ten', correctAnswer: 'X' },
      { id: 11, text: 'Scenario eleven', correctAnswer: 'Y' },
    ],
    matchingOptions: ['X', 'Y'],
    explanation: 'X then Y.',
    isMultipleChoice: false,
  },
  {
    id: '5',
    text: '[OLD] Which is outdated?',
    options: [
      { id: 'a', label: 'A', text: 'One' },
      { id: 'b', label: 'B', text: 'Two' },
    ],
    correctAnswers: ['a'],
    explanation: 'One.',
    isMultipleChoice: false,
  },
  {
    id: '6',
    text: 'Unverified one',
    options: [
      { id: 'a', label: 'A', text: 'Yes' },
      { id: 'b', label: 'B', text: 'No' },
    ],
    correctAnswers: ['a'],
    explanation: 'Probably yes. ⚠️ Not verified against docs.',
    isMultipleChoice: false,
  },
];

const opts = (isCorrect: boolean, ...ids: string[]) => ({
  selection: { kind: 'options' as const, ids },
  isCorrect,
  answeredAt: '2026-01-01T00:00:00.000Z',
});
const ents = (isCorrect: boolean, entries: [number, string][]) => ({
  selection: { kind: 'entries' as const, entries },
  isCorrect,
  answeredAt: '2026-01-01T00:00:00.000Z',
});

describe('parseProgressPaste', () => {
  const obj: SequentialProgress = { '1': opts(true, 'b') };

  it('accepts plain, padded and double-encoded JSON', () => {
    const plain = parseProgressPaste(JSON.stringify(obj)).progress;
    expect(plain).toEqual(obj);
    expect(parseProgressPaste(`\n  ${JSON.stringify(obj)}\n\n`).progress).toEqual(plain);
    expect(parseProgressPaste(JSON.stringify(JSON.stringify(obj))).progress).toEqual(plain);
  });

  it('throws StudyReportError on non-JSON', () => {
    expect(() => parseProgressPaste('not json')).toThrow(StudyReportError);
    expect(() => parseProgressPaste('not json')).toThrow(/progress/);
  });

  it('points to flags when given an array', () => {
    expect(() => parseProgressPaste('["1"]')).toThrow(StudyReportError);
    expect(() => parseProgressPaste('["1"]')).toThrow(/flags/);
  });

  it('keeps valid entries and warns on invalid ones', () => {
    const raw = JSON.stringify({ '1': obj['1'], bad7: { isCorrect: 'yes' } });
    const { progress, warnings } = parseProgressPaste(raw);
    expect(Object.keys(progress)).toEqual(['1']);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('bad7');
  });

  it('skips a __proto__ key with a warning instead of replacing the prototype', () => {
    const raw = `{"__proto__": ${JSON.stringify(obj['1'])}, "1": ${JSON.stringify(obj['1'])}}`;
    const { progress, warnings } = parseProgressPaste(raw);
    expect(Object.getPrototypeOf(progress)).toBe(Object.prototype);
    expect(Object.keys(progress)).toEqual(['1']);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain('__proto__');
  });
});

describe('parseFlagsPaste', () => {
  it('keeps string ids and warns on others', () => {
    const { flags, warnings } = parseFlagsPaste('["1",2]');
    expect([...flags]).toEqual(['1']);
    expect(warnings).toHaveLength(1);
  });

  it('points to progress when given an object', () => {
    expect(() => parseFlagsPaste('{}')).toThrow(StudyReportError);
    expect(() => parseFlagsPaste('{}')).toThrow(/progress/);
  });

  it('throws on non-JSON and accepts double-encoded', () => {
    expect(() => parseFlagsPaste('nope')).toThrow(StudyReportError);
    expect([...parseFlagsPaste(JSON.stringify('["1"]')).flags]).toEqual(['1']);
  });
});

describe('buildStudyReport', () => {
  it('reports wrong standard answers with labelled lines', () => {
    const r = buildStudyReport(bank, { '1': opts(false, 'a') }, new Set());
    expect(r.items).toHaveLength(1);
    const item = r.items[0];
    expect(item.status).toBe('wrong');
    expect(item.type).toBe('standard');
    expect(item.flagged).toBe(false);
    expect(item.yourAnswer).toEqual(['A. Red']);
    expect(item.correctAnswer).toEqual(['B. Green']);
    expect(item.parts).toBeNull();
    expect(item.explanation).toBe('Grass is green.');
    expect(item.question).toBe(bank[0]);
    expect(item.markers.keyMismatch).toBe(false);
  });

  it('lists multi-select answers', () => {
    const r = buildStudyReport(bank, { '2': opts(false, 'a', 'b') }, new Set());
    expect(r.items[0].yourAnswer).toEqual(['A. Apple', 'B. Carrot']);
    expect(r.items[0].correctAnswer).toEqual(['A. Apple', 'C. Pear']);
  });

  it('classifies flagged questions', () => {
    const progress = { '1': opts(true, 'b'), '2': opts(false, 'b') };
    const r = buildStudyReport(bank, progress, new Set(['1', '2', '5']));
    const byId = Object.fromEntries(r.items.map((i) => [i.id, i]));
    expect(byId['1'].status).toBe('flagged-correct');
    expect(byId['1'].flagged).toBe(true);
    expect(byId['2'].status).toBe('wrong');
    expect(byId['2'].flagged).toBe(true);
    expect(byId['5'].status).toBe('flagged-unanswered');
    expect(byId['5'].yourAnswer).toBeNull();
  });

  it('skips correct unflagged and keeps bank order, each id once', () => {
    const dupBank = [...bank, bank[0]];
    const progress = { '1': opts(false, 'a'), '2': opts(true, 'a', 'c'), '5': opts(false, 'b') };
    const r = buildStudyReport(dupBank, progress, new Set());
    expect(r.items.map((i) => i.id)).toEqual(['1', '5']);
  });

  it('counts wrong and flagged-in-bank', () => {
    const progress = { '1': opts(false, 'a'), '2': opts(true, 'a', 'c') };
    const r = buildStudyReport(bank, progress, new Set(['1', '2', 'zzz']));
    expect(r.counts).toEqual({ wrong: 1, flagged: 2 });
  });

  it('matches ordering parts by stepNumber regardless of entry order', () => {
    const r = buildStudyReport(
      bank,
      {
        '3': ents(false, [
          [2, 'Boil'],
          [1, 'Boil'],
        ]),
      },
      new Set(),
    );
    const item = r.items[0];
    expect(item.type).toBe('ordering');
    expect(item.yourAnswer).toBeNull();
    expect(item.correctAnswer).toEqual([]);
    expect(item.parts).toEqual([
      { key: 1, prompt: 'Step 1', yourAnswer: 'Boil', correctAnswer: 'Boil', isRight: true },
      { key: 2, prompt: 'Step 2', yourAnswer: 'Boil', correctAnswer: 'Pour', isRight: false },
    ]);
  });

  it('treats a missing ordering step as unanswered and wrong', () => {
    const r = buildStudyReport(bank, { '3': ents(false, [[1, 'Boil']]) }, new Set());
    expect(r.items[0].parts?.[1]).toEqual({
      key: 2,
      prompt: 'Step 2',
      yourAnswer: null,
      correctAnswer: 'Pour',
      isRight: false,
    });
  });

  it('matches matching parts by scenario id with scenario text as prompt', () => {
    const r = buildStudyReport(
      bank,
      {
        '4': ents(false, [
          [11, 'Y'],
          [10, 'Y'],
        ]),
      },
      new Set(),
    );
    const item = r.items[0];
    expect(item.type).toBe('matching');
    expect(item.parts).toEqual([
      { key: 10, prompt: 'Scenario ten', yourAnswer: 'Y', correctAnswer: 'X', isRight: false },
      { key: 11, prompt: 'Scenario eleven', yourAnswer: 'Y', correctAnswer: 'Y', isRight: true },
    ]);
  });

  it('flags keyMismatch when stored correct no longer matches the key', () => {
    const r = buildStudyReport(
      bank,
      {
        '1': opts(true, 'a'),
        '3': ents(true, [
          [1, 'Pour'],
          [2, 'Pour'],
        ]),
      },
      new Set(['1', '3']),
    );
    expect(r.items.find((i) => i.id === '1')?.markers.keyMismatch).toBe(true);
    expect(r.items.find((i) => i.id === '3')?.markers.keyMismatch).toBe(true);
  });

  it('flags keyMismatch when stored wrong but the selection now matches the key', () => {
    const r = buildStudyReport(bank, { '1': opts(false, 'b') }, new Set());
    expect(r.items[0].status).toBe('wrong');
    expect(r.items[0].markers.keyMismatch).toBe(true);
  });

  it('shows unknown option ids and flags a mismatch when stored correct', () => {
    const r = buildStudyReport(bank, { '1': opts(true, 'x') }, new Set(['1']));
    expect(r.items[0].yourAnswer).toEqual(['(unknown option x)']);
    expect(r.items[0].markers.keyMismatch).toBe(true);
  });

  it('sets old and unverified markers', () => {
    const r = buildStudyReport(bank, {}, new Set(['5', '6', '1']));
    const byId = Object.fromEntries(r.items.map((i) => [i.id, i]));
    expect(byId['5'].markers).toMatchObject({ old: true, unverified: false });
    expect(byId['6'].markers).toMatchObject({ old: false, unverified: true });
    expect(byId['1'].markers).toMatchObject({ old: false, unverified: false });
  });

  it('warns once per unknown id', () => {
    const r = buildStudyReport(
      bank,
      { '1': opts(true, 'b'), q9: opts(false, 'a') },
      new Set(['q8']),
    );
    expect(r.warnings.filter((w) => w.includes('q9'))).toHaveLength(1);
    expect(r.warnings.filter((w) => w.includes('q8'))).toHaveLength(1);
    expect(r.warnings.some((w) => w.includes('wrong topic'))).toBe(false);
  });

  it('warns about a wrong topic when nothing matches the bank', () => {
    const r = buildStudyReport(bank, { q9: opts(false, 'a') }, new Set());
    expect(r.warnings.some((w) => w.includes('wrong topic'))).toBe(true);
    expect(r.items).toEqual([]);
  });

  it('returns nothing for empty input without warnings', () => {
    const r = buildStudyReport(bank, {}, new Set());
    expect(r).toEqual({ counts: { wrong: 0, flagged: 0 }, warnings: [], items: [] });
  });
});

describe('bankFileFor', () => {
  const topics = [{ id: 'cpsaf', fileName: 'cpsaf.json' }];
  it('maps a known topic to its private bank path', () => {
    expect(bankFileFor('cpsaf', topics)).toBe('src/data/private/cpsaf.json');
  });
  it('returns null for unknown topics', () => {
    expect(bankFileFor('nope', topics)).toBeNull();
  });
});
