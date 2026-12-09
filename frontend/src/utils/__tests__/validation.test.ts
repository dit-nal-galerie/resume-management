// src/utils/__tests__/validation.test.ts
// H-25 (Sonar ts:S8786): isEmailLike() ersetzt die Regex /\S+@\S+\.\S+/
// (Profile.tsx, RequestPasswordReset.tsx), die verschachtelte Quantifier besass
// und bei langen Eingaben super-linear backtrackingte. Hier wird nachgewiesen,
// dass das Ergebnis IDENTISCH zur alten Referenz-Implementierung ist.

import { isEmailLike } from '../validation';

// Die alte Pruefung - unveraendert aus Profile/RequestPasswordReset (Referenz).
const reference = (value: string): boolean => /\S+@\S+\.\S+/.test(value);

const inputs: string[] = [
  'max@example.com',
  'max+tag@sub.example.co.uk',
  'a@b.c',
  'a@b.',
  '.a@b.c',
  '@b.c',
  'a@.c',
  'a@b',
  'a@',
  '',
  'no-at-all.example',
  ' spaced@example.com ',
  'a b@example.com', // Leerzeichen vor dem "@"-Block
  'a@b .c', // Leerzeichen hinter "@"
  'a@b.c d', // Leerzeichen hinter dem Punkt
  'a@b@c.d', // mehrere "@"
  'a@@b.c',
  '@@',
  'a@b..c',
  '..a@b.c',
  'a@b.c.',
  '"quoted"@example.com',
  'ü@example.com',
  'user@localhost',
  'x'.repeat(60) + '@' + 'y'.repeat(60) + '.' + 'z'.repeat(60),
  'x'.repeat(60) + '@' + 'y'.repeat(60) + '.' + 'z'.repeat(60) + ' tail',
];

describe('isEmailLike (H-25, ts:S8786)', () => {
  it('liefert fuer jede Eingabe dasselbe Ergebnis wie die alte Regex', () => {
    inputs.forEach((value) => {
      expect({ value, valid: isEmailLike(value) }).toEqual({
        value,
        valid: reference(value),
      });
    });
  });

  it('validiert die gängigen Formatfaelle weiterhin korrekt', () => {
    expect(isEmailLike('max@example.com')).toBe(true);
    expect(isEmailLike('keine-adresse')).toBe(false);
    expect(isEmailLike('ohne-punkt@example')).toBe(false);
    expect(isEmailLike('@example.com')).toBe(false);
  });

  it('prueft lange Eingaben ohne katastrophales Backtracking (linear)', () => {
    // Vorher: /\S+@\S+\.\S+/ musste ueber alle Splits von \S+ backtrackingen.
    const noDot = 'a@' + 'x'.repeat(20000) + '@' + 'y'.repeat(20000);

    const startedNoDot = Date.now();

    expect(isEmailLike(noDot)).toBe(false);
    expect(Date.now() - startedNoDot).toBeLessThan(500);

    const withDot = 'a@' + 'x'.repeat(20000) + '.' + 'y'.repeat(20000);

    const startedWithDot = Date.now();

    expect(isEmailLike(withDot)).toBe(true);
    expect(Date.now() - startedWithDot).toBeLessThan(500);
  });
});
