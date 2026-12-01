import { arrangeChordAudio, chordDrillQuestion } from './chord-drill.ts';
import { arrangeIntervalAudio, intervalDrillOptions, intervalDrillQuestion } from './interval-drill.ts';
import { intervalBetween } from './intervals.ts';
import { signatureDrillKeys, signatureDrillQuestion } from './key-signature-drill.ts';
import { signatureMarks } from './key-signatures.ts';
import { melodyAudio, melodyDegrees, melodyQuestion } from './melody-dictation.ts';
import { formatPitch, noteName, semitoneIndex, type SpelledPitch } from './pitch.ts';
import { rhythmQuestion, rhythmValues, type RhythmValue } from './rhythm-drill.ts';
import { scaleDrillFamilies, scaleDrillNotes, scaleDrillQuestion } from './scale-drill.ts';
import { sightPool } from './sight-reading.ts';
import { staffWritten } from './note-reference.ts';
import type { TheoryNote } from './theory-audio.ts';

export const quizTopics = ['fret', 'interval', 'chord', 'scale', 'key', 'rhythm', 'melody'] as const;
export type QuizTopic = typeof quizTopics[number];
export type QuizLevel = 'common' | 'full';
type Choice = { id: string; label: string };
export type QuizQuestion = {
  topic: QuizTopic;
  expected: string;
  options: Choice[];
  detail: string;
  audio?: TheoryNote[];
  note?: SpelledPitch;
  rhythm?: RhythmValue;
  signature?: ReturnType<typeof signatureMarks>;
  minor?: boolean;
};

function quizQuestion(topic: QuizTopic, index: number, level: QuizLevel): QuizQuestion {
  if (topic === 'fret') {
    const pool = sightPool('guitar', 'usual', 'fret', level === 'full', 12);
    const note = level === 'common' && index === 0 ? pool.find((item) => formatPitch(item) === 'E4')! : pool[(index * 3) % pool.length];
    return { topic, expected: String(semitoneIndex(note)), options: [], note, detail: `${formatPitch(staffWritten(note, 'guitar'))} → ${formatPitch(note)}` };
  }
  if (topic === 'interval') {
    const pair = intervalDrillQuestion(index, 'hear', level);
    const interval = intervalBetween(...pair);
    return { topic, expected: String(interval.semitones), detail: pair.map(formatPitch).join(' → '),
      options: intervalDrillOptions(level, 'hear').map(([symbol, , semitones]) => ({ id: String(semitones), label: semitones === 6 ? 'TT' : symbol })),
      audio: arrangeIntervalAudio(pair, 'up') };
  }
  if (topic === 'chord') {
    const question = chordDrillQuestion(index, level === 'common' ? 'triads' : 'sevenths', 'hear');
    const options = level === 'common' ? ['', 'm', 'dim'] : ['', 'm', 'dim', '7', 'maj7', 'm7'];
    return { topic, expected: question.answer.quality, detail: question.chord.name + ' · ' + question.pitches.map(formatPitch).join(' · '),
      options: options.map((quality) => ({ id: quality, label: quality || 'major' })), audio: arrangeChordAudio(question.pitches, false) };
  }
  if (topic === 'scale') {
    const family = level === 'common' ? 'pentatonic' : 'majorMinor';
    const { scale, tonic } = scaleDrillQuestion(index, family, 'hear');
    return { topic, expected: scale.type, detail: `${formatPitch(tonic)} · ${scale.tones.map(({ pitch }) => noteName(pitch)).join(' · ')}`,
      options: scaleDrillFamilies[family].map((type) => ({ id: type, label: type })),
      audio: scaleDrillNotes(scale, tonic.octave).map((pitch, i) => ({ pitch, delay: i * 220, duration: 194 })) };
  }
  if (topic === 'key') {
    const question = signatureDrillQuestion(index, level);
    const minor = index % 2 === 1;
    const property = minor ? 'minor' : 'major';
    const signature = signatureMarks(question, 'treble');
    return { topic, expected: String(question.fifths), minor, signature, detail: `${question[property]} · ${signature.map(({ name }) => name).join(' · ') || '0'}`,
      options: signatureDrillKeys(level).map((key) => ({ id: String(key.fifths), label: key[property] })) };
  }
  if (topic === 'rhythm') {
    const { phrase, marked } = rhythmQuestion('4/4', index);
    const rhythm = phrase[marked];
    const length = rhythmValues[rhythm];
    return { topic, expected: String(length), rhythm, detail: String(length / 12),
      options: [3, 6, 9, 12, 18, 24].map((ticks) => ({ id: String(ticks), label: String(ticks / 12) })) };
  }
  const question = melodyQuestion(index, index % 2 ? 'minor' : 'major', 'short');
  const note = question.events[1];
  return { topic, expected: String(note.degree), detail: `${formatPitch(question.tonic)} → ${note.degree}`, note: question.tonic,
    options: melodyDegrees.map((degree) => ({ id: String(degree), label: String(degree) })),
    audio: melodyAudio(question, question.events, 84, 'first') };
}

export function makeQuiz(topics: readonly QuizTopic[], count: number, level: QuizLevel, seed: number) {
  if (!topics.length) return [];
  return Array.from({ length: count }, (_, index) =>
    quizQuestion(topics[(index + seed) % topics.length], Math.floor(index / topics.length) + seed, level));
}

export type QuizAnswer = { value: string | null; correct: boolean };
export type QuizRun = { index: number; answers: Record<number, QuizAnswer> };
export function recordQuizAnswer(run: QuizRun, index: number, question: QuizQuestion, value: string | null, instant: boolean): QuizRun {
  if (run.index !== index || run.answers[index]) return run;
  return { index: instant ? index : index + 1, answers: { ...run.answers, [index]: { value, correct: value === question.expected } } };
}

export function quizBreakdown(questions: readonly QuizQuestion[], run: QuizRun) {
  return quizTopics.flatMap((topic) => {
    const selected = questions.flatMap((question, index) => question.topic === topic ? [run.answers[index]] : []);
    return selected.length ? [{
      topic, total: selected.length, correct: selected.filter((item) => item?.correct).length,
      missed: selected.filter((item) => item?.value == null).length,
    }] : [];
  });
}
