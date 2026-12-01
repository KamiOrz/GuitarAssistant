import { degreeNumber, noteName, parsePitch, pitchClass, semitoneIndex, spellDegree, type SpelledPitch } from './pitch.ts';
export { noteName } from './pitch.ts';

const patterns = {
  '': '1 3 5', m: '1 b3 5', aug: '1 3 #5', dim: '1 b3 b5', '5': '1 5',
  sus2: '1 2 5', sus4: '1 4 5', add2: '1 2 3 5', add4: '1 3 4 5',
  add9: '1 3 5 9', add11: '1 3 5 11', madd9: '1 b3 5 9',
  '6': '1 3 5 6', m6: '1 b3 5 6', '6/9': '1 3 5 6 9', 'm6/9': '1 b3 5 6 9',
  '7': '1 3 5 b7', maj7: '1 3 5 7', m7: '1 b3 5 b7', m7b5: '1 b3 b5 b7',
  dim7: '1 b3 b5 bb7', dimMaj7: '1 b3 b5 7', mMaj7: '1 b3 5 7', aug7: '1 3 #5 b7', augMaj7: '1 3 #5 7',
  '7sus2': '1 2 5 b7', '7sus4': '1 4 5 b7', '9sus4': '1 4 5 b7 9', '13sus4': '1 4 5 b7 9 13',
  '9': '1 3 5 b7 9', maj9: '1 3 5 7 9', m9: '1 b3 5 b7 9',
  '11': '1 3 5 b7 9 11', maj11: '1 3 5 7 9 11', m11: '1 b3 5 b7 9 11',
  '13': '1 3 5 b7 9 13', maj13: '1 3 5 7 9 13', m13: '1 b3 5 b7 9 11 13',
} as const;

export type ChordType = keyof typeof patterns;
export const chordTypes: ChordType[] = ['', 'm', ...(Object.keys(patterns) as ChordType[]).filter((type) => type !== '' && type !== 'm')];
export const chordRoots = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'] as const;

const aliases = {
  major: '', maj: '', M: '', '大三': '', '大三和弦': '',
  minor: 'm', min: 'm', '-': 'm', '小三': 'm', '小三和弦': 'm',
  '+': 'aug', '°': 'dim', o: 'dim', '°7': 'dim7', o7: 'dim7', ø: 'm7b5', ø7: 'm7b5',
  M7: 'maj7', 'Δ': 'maj7', 'Δ7': 'maj7', M9: 'maj9', M11: 'maj11', M13: 'maj13',
  mM7: 'mMaj7', '-7': 'm7', sus: 'sus4', '69': '6/9',
} satisfies Record<string, ChordType>;

const baseTypes = new Map<string, ChordType>([
  ...chordTypes.map((type): [string, ChordType] => [type, type]),
  ...Object.entries(aliases),
]);
const prefixes = [...baseTypes.keys()].filter(Boolean).sort((a, b) => b.length - a.length);
const notePattern = '[A-Ga-g](?:##|bb|[#bx𝄪𝄫])?';
const rootPattern = new RegExp(`^(${notePattern})(.*)$`, 'u');
const bassPattern = new RegExp(`/(${notePattern})$`, 'u');
const modifierPattern = /(?:add|no|omit)?(?:bb|##|b|#)?(?:1[013]|[235679])/gy;

export type ChordTone = { pitch: SpelledPitch; degree: string; required: boolean };
export type ChordDefinition = {
  name: string;
  root: SpelledPitch;
  tones: ChordTone[];
  bass?: SpelledPitch;
  alternatives?: string[];
};

function ascii(text: string) {
  return text.trim().replaceAll('♯', '#').replaceAll('♭', 'b').replaceAll('−', '-');
}

export function spellChordPitch(chord: ChordDefinition, actual: SpelledPitch): SpelledPitch {
  const pc = pitchClass(actual);
  const name = chord.bass && pitchClass(chord.bass) === pc ? chord.bass
    : chord.tones.find((item) => pitchClass(item.pitch) === pc)?.pitch;
  return name ? { ...name, octave: name.octave + (semitoneIndex(actual) - semitoneIndex(name)) / 12 } : actual;
}

function parseModifiers(text: string) {
  if (!text) return [];
  const grouped = /^[^()]*(?:\([^()]+\))$/.test(text);
  if (/[()]/.test(text) && !grouped) return null;
  text = text.replace(/[(),]/g, '');
  modifierPattern.lastIndex = 0;
  const modifiers: string[] = [];
  let end = 0;
  for (const match of text.matchAll(modifierPattern)) {
    modifiers.push(match[0]);
    end += match[0].length;
  }
  return end === text.length && (grouped || modifiers.every((modifier) => !/^\d/.test(modifier))) ? modifiers : null;
}

export function parseChordSymbol(text: string): ChordDefinition | null {
  const clean = ascii(text).replace(/\s+/gu, '');
  const match = rootPattern.exec(clean);
  if (!match) return null;
  const root = parsePitch(`${match[1]}4`)!;
  let suffix = match[2];
  const bassMatch = bassPattern.exec(suffix);
  const bass = bassMatch ? parsePitch(`${bassMatch[1]}4`)! : undefined;
  if (bassMatch) suffix = suffix.slice(0, bassMatch.index);
  if (suffix === 'alt' || suffix === '7alt') {
    const name = noteName(root);
    const bassName = bass ? `/${noteName(bass)}` : '';
    const alternatives = ['7(♭9,♭13)', '7(♯9,♭13)', '7(♭9,♭5)', '7(♯9,♯5)']
      .map((type) => `${name}${type}${bassName}`);
    return { ...parseChordSymbol(alternatives[0])!, name: `${name}7alt${bassName}`, alternatives };
  }

  const base = baseTypes.has(suffix) ? suffix : prefixes.find((type) => suffix.startsWith(type)) ?? '';
  const type = baseTypes.get(base)!;
  const modifiers = parseModifiers(suffix.slice(base.length));
  if (!modifiers) return null;
  const pattern = patterns[type].split(' ');
  const highest = Math.max(...pattern.map(degreeNumber));
  const tones = new Map(pattern.map((degree) => {
    const essential = [1, 2, 3, 4, 6, 7, highest].includes(degreeNumber(degree)) || /^[b#]/.test(degree);
    return [degree, { pitch: spellDegree(root, degree), degree, required: highest < 9 || essential }];
  }));
  for (const modifier of modifiers) {
    const degree = modifier.replace(/^(add|no|omit)/, '');
    if (/^(no|omit)/.test(modifier) || !modifier.startsWith('add')) {
      for (const key of tones.keys()) if (degreeNumber(key) === degreeNumber(degree)) tones.delete(key);
    }
    if (!/^(no|omit)/.test(modifier)) tones.set(degree, { pitch: spellDegree(root, degree), degree, required: true });
  }
  if (bass && ![...tones.values()].some((tone) => pitchClass(tone.pitch) === pitchClass(bass))) {
    tones.set('bass', { pitch: bass, degree: 'bass', required: true });
  }
  const sorted = [...tones.values()].sort((a, b) => degreeNumber(a.degree) - degreeNumber(b.degree));
  if (sorted.length < 2) return null;
  const displaySuffix = (type + suffix.slice(base.length)).replaceAll('#', '♯').replace(/b(?=b?\d)/g, '♭');
  return { name: `${noteName(root)}${displaySuffix}${bass ? `/${noteName(bass)}` : ''}`, root, tones: sorted, bass };
}

export function parseChordNotes(text: string): SpelledPitch[] | null {
  const tokens = ascii(text).split(/[\s,;、，]+/u).filter(Boolean);
  const notes = new Map<number, SpelledPitch>();
  for (const token of tokens) {
    const pitch = parsePitch(`${token}4`);
    if (!pitch) return null;
    if (!notes.has(pitchClass(pitch))) notes.set(pitchClass(pitch), pitch);
  }
  return [...notes.values()];
}

export function customChord(notes: SpelledPitch[], root: SpelledPitch, bass?: SpelledPitch, required = notes): ChordDefinition {
  return {
    name: notes.map(noteName).join(' · '), root, bass,
    tones: notes.map((pitch) => ({ pitch, degree: '', required: required.some((note) => pitchClass(note) === pitchClass(pitch)) })),
  };
}

export function chordNamesFor(notes: SpelledPitch[], bass?: SpelledPitch) {
  const classes = new Set(notes.map(pitchClass));
  const names: string[] = [];
  for (const root of notes) {
    for (const type of chordTypes) {
      const chord = parseChordSymbol(noteName(root) + type)!;
      const pcs = new Set(chord.tones.map(({ pitch }) => pitchClass(pitch)));
      if (pcs.size === classes.size && [...pcs].every((pc) => classes.has(pc))) {
        names.push(chord.name + (bass && pitchClass(root) !== pitchClass(bass) ? `/${noteName(bass)}` : ''));
      }
    }
  }
  return names;
}
