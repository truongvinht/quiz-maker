import { describe, it, expect } from 'vitest';
import { flagsKey, loadFlags, toggleSavedFlag, resetFlags } from './sequentialFlags';
import { progressKey } from './sequentialProgress';
import type { ProgressStorage } from './sequentialProgress';

const memoryStorage = (): ProgressStorage & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => {
      data.set(k, v);
    },
    removeItem: (k) => {
      data.delete(k);
    },
  };
};

const throwingStorage: ProgressStorage = {
  getItem: () => {
    throw new Error('denied');
  },
  setItem: () => {
    throw new Error('denied');
  },
  removeItem: () => {
    throw new Error('denied');
  },
};

describe('flagsKey', () => {
  it('prefixes the topic id', () => {
    expect(flagsKey('t1')).toBe('quiz-maker:sequential-flags:t1');
  });
});

describe('loadFlags', () => {
  it('returns an empty set when nothing is stored', () => {
    expect(loadFlags('t1', memoryStorage())).toEqual(new Set());
  });
  it('reads stored ids', () => {
    const s = memoryStorage();
    s.setItem(flagsKey('t1'), '["q1","q2"]');
    expect(loadFlags('t1', s)).toEqual(new Set(['q1', 'q2']));
  });
  it('returns an empty set for invalid JSON and non-arrays', () => {
    const s = memoryStorage();
    for (const raw of ['not json', '{"q1":true}', 'null']) {
      s.setItem(flagsKey('t1'), raw);
      expect(loadFlags('t1', s)).toEqual(new Set());
    }
  });
  it('drops non-string entries', () => {
    const s = memoryStorage();
    s.setItem(flagsKey('t1'), '["q1",3,null]');
    expect(loadFlags('t1', s)).toEqual(new Set(['q1']));
  });
  it('returns an empty set when storage is null or throws', () => {
    expect(loadFlags('t1', null)).toEqual(new Set());
    expect(loadFlags('t1', throwingStorage)).toEqual(new Set());
  });
});

describe('toggleSavedFlag', () => {
  it('adds then removes a flag and persists it', () => {
    const s = memoryStorage();
    expect(toggleSavedFlag('t1', 'q1', s)).toEqual(new Set(['q1']));
    expect(JSON.parse(s.getItem(flagsKey('t1')) ?? '')).toEqual(['q1']);
    expect(toggleSavedFlag('t1', 'q1', s)).toEqual(new Set());
    expect(JSON.parse(s.getItem(flagsKey('t1')) ?? '')).toEqual([]);
  });
  it('keeps flags another tab saved', () => {
    const s = memoryStorage();
    s.setItem(flagsKey('t1'), '["q1"]');
    expect(toggleSavedFlag('t1', 'q2', s)).toEqual(new Set(['q1', 'q2']));
  });
  it('still returns the toggled set when storage throws', () => {
    expect(toggleSavedFlag('t1', 'q1', throwingStorage)).toEqual(new Set(['q1']));
  });
});

describe('resetFlags', () => {
  it('removes the flags and leaves progress untouched', () => {
    const s = memoryStorage();
    s.setItem(progressKey('t1'), 'keep');
    toggleSavedFlag('t1', 'q1', s);
    resetFlags('t1', s);
    expect(s.getItem(flagsKey('t1'))).toBeNull();
    expect(s.getItem('quiz-maker:sequential:t1')).toBe('keep');
  });
  it('does not throw when storage throws', () => {
    expect(() => resetFlags('t1', throwingStorage)).not.toThrow();
  });
});
