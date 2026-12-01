import { positionKey, type FretboardNote, type StringPosition } from './fretboard.ts';
import { formatPitch, pitchClass, semitoneIndex, type SpelledPitch } from './pitch.ts';

export type MemoryMode = 'find' | 'name' | 'tab' | 'technique';
export type Technique = 'hammer' | 'pull' | 'slide';

type QuestionPool = {
  mode: MemoryMode;
  visible: readonly FretboardNote[];
  string?: number;
  target?: string;
};
export type MemoryQuestion = {
  mode: MemoryMode;
  note: FretboardNote;
  options: SpelledPitch[];
  from?: FretboardNote;
  technique?: Technique;
};

export function memoryQuestion({ mode, visible, string, target }: QuestionPool, previous?: MemoryQuestion, random = Math.random): MemoryQuestion | undefined {
  const allowed = visible.filter((note) => (!string || note.string === string) && (!target || formatPitch(note.pitch) === target));
  const choose = <T,>(items: readonly T[]) => items[Math.floor(random() * items.length)];
  const remaining = previous ? allowed.filter((note) => mode === 'find'
    ? semitoneIndex(note.pitch) !== semitoneIndex(previous.note.pitch)
    : positionKey(note) !== positionKey(previous.note)) : allowed;
  const candidates = remaining.length ? remaining : allowed;
  if (mode === 'technique') {
    const possibilities = candidates.flatMap((note) => visible.flatMap((from) => {
      if (from.string !== note.string || Math.abs(from.fret - note.fret) !== 2) return [];
      return [{ note, from, technique: from.fret < note.fret ? 'hammer' as const : 'pull' as const },
        { note, from, technique: 'slide' as const }];
    }));
    const candidate = choose(possibilities);
    return candidate && { mode, ...candidate, options: [] };
  }
  const preferred = !previous && mode === 'find' && !target ? candidates.find((note) => formatPitch(note.pitch) === 'A2') : undefined;
  const note = preferred ?? choose(candidates);
  if (!note) return undefined;
  if (mode !== 'name') return { mode, note, options: [] };
  const unique = [...new Map(visible.map(({ pitch }) => [semitoneIndex(pitch), pitch])).values()];
  const correct = semitoneIndex(note.pitch);
  const options = [note.pitch, ...unique.filter((pitch) => semitoneIndex(pitch) !== correct)
    .sort((a, b) => Math.abs(semitoneIndex(a) - correct) - Math.abs(semitoneIndex(b) - correct)).slice(0, 3)];
  return { mode, note, options: options.sort((a, b) => semitoneIndex(a) - semitoneIndex(b)) };
}

export function answerPositions(question: MemoryQuestion, visible: readonly FretboardNote[], string?: number) {
  if (question.mode !== 'find') return [question.note];
  const expected = semitoneIndex(question.note.pitch);
  return visible.filter((note) => (!string || note.string === string) && semitoneIndex(note.pitch) === expected);
}

export type MemoryResult = 'correct' | 'wrong' | 'octave' | 'string' | 'position' | 'timeout';

export function gradeMemory(question: MemoryQuestion, answer: SpelledPitch | FretboardNote, string?: number): MemoryResult {
  const chosenPitch = 'pitch' in answer ? answer.pitch : answer;
  if (question.mode === 'tab' || question.mode === 'technique') {
    return 'pitch' in answer && positionKey(answer) === positionKey(question.note) ? 'correct' : 'position';
  }
  if (semitoneIndex(chosenPitch) === semitoneIndex(question.note.pitch)) {
    return question.mode === 'find' && string && 'pitch' in answer && answer.string !== string ? 'string' : 'correct';
  }
  return pitchClass(chosenPitch) === pitchClass(question.note.pitch) ? 'octave' : 'wrong';
}

export function relativeFret(position: StringPosition, capo: number) {
  return position.fret - capo;
}
