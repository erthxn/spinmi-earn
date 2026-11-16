import { describe, expect, it } from 'vitest';
import { MSG_INVALID_NAME, normalizeName } from '../api/_lib/registration.js';
import { formatUtc } from '../api/_lib/time.js';

describe('normalizeName', () => {
  it('accepts letters, numbers, punctuation, emoji and other scripts', () => {
    expect(normalizeName('Trenching 2000x')).toBe('Trenching 2000x');
    expect(normalizeName('Ada Lovelace')).toBe('Ada Lovelace');
    expect(normalizeName('李明')).toBe('李明');
    expect(normalizeName('Ada 🚀')).toBe('Ada 🚀');
    expect(normalizeName('A & B + C!')).toBe('A & B + C!');
    expect(normalizeName('  Ada  ')).toBe('Ada');
  });

  it('trims and strips control characters only', () => {
    expect(normalizeName('\u0000Hi\u0007 there\u001f')).toBe('Hi there');
    expect(normalizeName('Ada\nLovelace')).toBe('AdaLovelace');
    expect(normalizeName('  spaced   inner  ')).toBe('spaced   inner');
  });

  it('requires 1 to 64 visible characters', () => {
    expect(normalizeName('')).toBeNull();
    expect(normalizeName('   ')).toBeNull();
    expect(normalizeName('A')).toBe('A');
    expect(normalizeName('a'.repeat(64))).toBe('a'.repeat(64));
    expect(normalizeName('a'.repeat(65))).toBeNull();
    expect(normalizeName('👨‍👩‍👧‍👦'.repeat(64))).toBe('👨‍👩‍👧‍👦'.repeat(64));
    expect(normalizeName('👨‍👩‍👧‍👦'.repeat(65))).toBeNull();
  });
});

describe('formatUtc', () => {
  it('formats timestamps as "16 Nov 2026 at 15:30 UTC"', () => {
    expect(formatUtc('2026-11-16T15:30:00.000Z')).toBe('16 Nov 2026 at 15:30 UTC');
    expect(formatUtc('2026-11-16T14:20:00.000Z')).toBe('16 Nov 2026 at 14:20 UTC');
  });
});

describe('invalid name message', () => {
  it('tells the user the 1 to 64 character rule', () => {
    expect(MSG_INVALID_NAME).toContain('1 to 64');
  });
});
