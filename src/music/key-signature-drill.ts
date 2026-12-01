import { keyAt, signatureMarks, type Clef, type KeySignature } from './key-signatures.ts';

export type SignatureMode = 'major' | 'minor';
export type SignatureDrillMode = 'read' | 'write' | 'relative';
export type SignatureRange = 'common' | 'full';
export type Sign = -1 | 0 | 1;
export const signatureLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G'] as const;
export type SignatureLetter = typeof signatureLetters[number];

const common = [1, -2, 0, 2, -1, 3, -3];
const full = [...common, 4, -4, 5, -5, 6, -6, 7, -7];

export function signatureDrillKeys(level: SignatureRange) {
  return [...(level === 'common' ? common : full)].sort((a, b) => a - b).map(keyAt);
}

export function signatureDrillQuestion(index: number, level: SignatureRange, start?: number) {
  const values = level === 'common' ? common : full;
  const sequence = start !== undefined && values.includes(start) ? [start, ...values.filter((value) => value !== start)] : values;
  return keyAt(sequence[index % sequence.length]);
}

export function signatureAttempt(sign: Sign, letters: readonly SignatureLetter[], clef: Clef) {
  if (sign === 0) return [];
  const all = signatureMarks(keyAt(sign * 7), clef);
  return letters.flatMap((letter) => all.find(({ name }) => name[0] === letter) ?? []);
}

export function gradeSignature(target: KeySignature, sign: Sign, letters: readonly SignatureLetter[], clef: Clef) {
  const expected = signatureMarks(target, clef);
  const entered = signatureAttempt(sign, letters, clef);
  const items = Array.from({ length: Math.max(expected.length, entered.length) }, (_, index) => ({
    expected: expected[index]?.name,
    actual: entered[index]?.name,
    correct: expected[index]?.name === entered[index]?.name,
  }));
  return { items, correct: sign === Math.sign(target.fifths) && items.every(({ correct }) => correct) };
}

export function initialSignatureSettings(search: URLSearchParams) {
  const key = Number(search.get('key'));
  const fifths = search.has('key') && Number.isInteger(key) && Math.abs(key) <= 7 ? key : undefined;
  return { fifths, mode: search.get('mode') === 'minor' ? 'minor' as const : 'major' as const, level: fifths !== undefined && Math.abs(fifths) > 3 ? 'full' as const : 'common' as const };
}
