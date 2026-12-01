import { convertProgression, type ChordToken, type Key } from './capo.ts';
import { parseChordSymbol, type ChordDefinition } from './chord-symbol.ts';
import { keyScale, keys, tonicName } from './key-signatures.ts';
import { noteName, parsePitch, pitchClass, spellDegree, type SpelledPitch } from './pitch.ts';

export type ProgressionFormat = 'chords' | 'roman' | 'numbers';
export type ProgressionToken =
  | { text: string; kind: 'separator' | 'rest' | 'invalid' }
  | { text: string; kind: 'chord'; chord: ChordDefinition };

const letters = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const romans = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const mod = (value: number, divisor: number) => ((value % divisor) + divisor) % divisor;
const degreePattern = /^(bb|##|b|#)?([1-7])$/u;

function absoluteDegree(tonic: SpelledPitch, token: string) {
  const match = degreePattern.exec(token);
  return match ? noteName(spellDegree(tonic, token)) : undefined;
}

function relativeDegree(tonic: SpelledPitch, note: SpelledPitch) {
  const degree = mod(letters.indexOf(note.letter) - letters.indexOf(tonic.letter), 7) + 1;
  const baseline = pitchClass(spellDegree(tonic, String(degree)));
  const shift = mod(pitchClass(note) - baseline + 6, 12) - 6;
  return { degree, sign: shift < 0 ? 'b'.repeat(-shift) : '#'.repeat(shift) };
}

function readDegreeChord(text: string, format: Exclude<ProgressionFormat, 'chords'>, tonic: SpelledPitch) {
  const source = text.replaceAll('♭', 'b').replaceAll('♯', '#').replaceAll('−', '-');
  const hasBass = /\/(bb|##|b|#)?[1-7]$/u.exec(source);
  const bass = hasBass && absoluteDegree(tonic, hasBass[0].slice(1));
  // A terminal /9 belongs to a 6/9 chord. Slash bass degrees are always between 1 and 7.
  const body = hasBass ? source.slice(0, hasBass.index) : source;
  const match = format === 'numbers'
    ? /^(bb|##|b|#)?([1-7])(.*)$/u.exec(body)
    : /^(bb|##|b|#)?(VII|III|VI|IV|II|V|I)(.*)$/iu.exec(body);
  if (!match) return null;
  const [, accidental = '', root, tail] = match;
  if (format === 'roman' && root !== root.toUpperCase() && root !== root.toLowerCase()) return null;
  const number = format === 'numbers' ? Number(root) : romans.indexOf(root.toUpperCase()) + 1;
  const name = absoluteDegree(tonic, accidental + number);
  let suffix = tail;
  if (format === 'roman' && /^(?:°|o)/u.test(tail)) suffix = 'dim' + tail.slice(1);
  else if (format === 'roman' && tail.startsWith('ø')) suffix = 'm7b5' + tail.replace(/^ø7?/u, '');
  else if (format === 'roman' && root === root.toLowerCase() && !/^(?:dim|m(?!aj)|-)/u.test(tail)) suffix = 'm' + tail;
  return name ? parseChordSymbol(name + suffix + (bass ? '/' + bass : '')) : null;
}

function tokenize(source: string, format: ProgressionFormat) {
  const segments: { text: string; separator: boolean }[] = [];
  let depth = 0;
  const characters = [...source];
  const nextChord = format === 'chords' ? /[A-Ga-g]/u : format === 'numbers' ? /[1-7b#♭♯]/u : /[IVivb#♭♯]/u;
  for (const [index, char] of characters.entries()) {
    const separator = depth === 0 && (/[\s,;|、，；–—]/u.test(char)
      || char === '-' && nextChord.test(characters[index + 1] ?? ''));
    if (char === '(') depth += 1;
    if (char === ')') depth = Math.max(0, depth - 1);
    if (char === '\n') depth = 0;
    const previous = segments.at(-1);
    if (previous?.separator === separator) previous.text += char;
    else segments.push({ text: char, separator });
  }
  return segments;
}

export function readProgression(source: string, format: ProgressionFormat, key: Key): ProgressionToken[] {
  const tonic = parsePitch(key.tonic + '4')!;
  return tokenize(source, format).map(({ text, separator }) => {
    if (separator) return { text, kind: 'separator' };
    if (/^(?:N\.?C\.?|%)$/iu.test(text)) return { text, kind: 'rest' };
    const chord = format === 'chords' ? parseChordSymbol(text) : readDegreeChord(text, format, tonic);
    return chord ? { text, kind: 'chord', chord } : { text, kind: 'invalid' };
  });
}

function chordParts(chord: ChordDefinition) {
  const root = noteName(chord.root);
  const bass = chord.bass && noteName(chord.bass);
  return { root, suffix: chord.name.slice(root.length, bass ? -(bass.length + 1) : undefined), bass };
}

export function transposeProgression(tokens: readonly ProgressionToken[], source: Key, target: Key): ProgressionToken[] {
  const parts: ChordToken[] = tokens.map((token) => ({
    text: token.kind === 'chord' ? token.chord.name : token.text,
    chord: token.kind === 'chord' ? chordParts(token.chord) : undefined,
  }));
  return convertProgression(parts, source, target).map((token, index) =>
    tokens[index].kind === 'chord' ? { ...tokens[index], text: token.text, chord: parseChordSymbol(token.text)!, kind: 'chord' } : tokens[index]);
}

export function formatProgression(tokens: readonly ProgressionToken[], format: ProgressionFormat, key: Key) {
  const tonic = parsePitch(key.tonic + '4')!;
  return tokens.map((token) => {
    if (token.kind !== 'chord') return token.text;
    if (format === 'chords') return token.chord.name;
    const { chord } = token;
    const root = relativeDegree(tonic, chord.root);
    let { suffix } = chordParts(chord);
    let degree = String(root.degree);
    if (format === 'roman') {
      degree = romans[root.degree - 1];
      if (/^(m(?!aj)|dim)/u.test(suffix)) degree = degree.toLowerCase();
      if (suffix.startsWith('dim')) suffix = '°' + suffix.slice(3);
      else if (suffix.startsWith('m7♭5')) suffix = 'ø7' + suffix.slice('m7♭5'.length);
      else if (/^m(?!aj)/u.test(suffix)) suffix = suffix.slice(1);
    }
    const bass = chord.bass && relativeDegree(tonic, chord.bass);
    return root.sign.replaceAll('b', '♭').replaceAll('#', '♯') + degree + suffix + (bass ? '/' + bass.sign + bass.degree : '');
  }).join('');
}

export function progressionKeyCandidates(tokens: readonly ProgressionToken[]): Key[] {
  const chords = tokens.flatMap((token) => token.kind === 'chord' ? [token.chord] : []);
  if (chords.length < 2) return [];
  const first = pitchClass(chords[0].root);
  const last = pitchClass(chords.at(-1)!.root);
  return keys.flatMap((signature) => (['major', 'minor'] as const).map((mode) => {
    const tonic = tonicName(signature, mode);
    const scale = keyScale(signature, mode);
    const pcs = new Set(scale.tones.map(({ pitch }) => pitchClass(pitch)));
    const tonicClass = pitchClass(parsePitch(tonic + '4')!);
    let score = (first === tonicClass ? 2 : 0) + (last === tonicClass ? 1 : 0);
    for (const chord of chords) {
      score += pcs.has(pitchClass(chord.root)) ? 2 : -2;
      for (const tone of chord.tones) score += pcs.has(pitchClass(tone.pitch)) ? 1 : -2;
    }
    return { key: { tonic, mode }, fifths: signature.fifths, score };
  })).sort((a, b) => b.score - a.score || Math.abs(a.fifths) - Math.abs(b.fifths))
    .filter(({ key }, index, list) => list.findIndex((item) => item.key.mode === key.mode
      && pitchClass(parsePitch(item.key.tonic + '4')!) === pitchClass(parsePitch(key.tonic + '4')!)) === index)
    .slice(0, 3).map(({ key }) => key);
}
