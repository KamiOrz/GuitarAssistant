import { pitchAtString, standardTuning, type GuitarString } from './guitar.ts';
import { pitchFromMidi } from './note-reference.ts';
import { pitchFrequency, semitoneIndex, type SpelledPitch } from './pitch.ts';
import { centsBetween, type PitchEstimate } from './tuner.ts';

export type FeedbackMode = 'play' | 'sing';
export const feedbackPhrases = ['open', 'crossing', 'minor'] as const;
export type FeedbackPhrase = typeof feedbackPhrases[number];
const phrases: Record<FeedbackPhrase, readonly (readonly [GuitarString, number])[]> = {
  open: [[5, 3], [4, 0], [4, 2], [3, 0]],
  crossing: [[4, 2], [3, 0], [2, 1], [2, 3], [2, 0], [3, 0]],
  minor: [[5, 0], [5, 3], [4, 0], [4, 2], [3, 0], [4, 2]],
};

export function feedbackPhrase(id: FeedbackPhrase) {
  return phrases[id].map(([string, fret]) => ({ string, fret, pitch: pitchAtString(standardTuning, string, fret, 0)! }));
}

export type HeardOnset = { frequency: number; at: number };

export function createOnsetTracker() {
  let pending: HeardOnset | undefined;
  let locked: number | undefined;
  let quiet = 0;
  return function track(reading: PitchEstimate, at: number): HeardOnset | undefined {
    if (reading.kind !== 'tone') {
      pending = undefined;
      quiet++;
      if (quiet >= 2) locked = undefined;
      return;
    }
    quiet = 0;
    if (locked !== undefined && Math.abs(centsBetween(reading.frequency, locked)) <= 38) return;
    if (!pending || at - pending.at > 150 || Math.abs(centsBetween(reading.frequency, pending.frequency)) > 33) {
      pending = { at, frequency: reading.frequency };
      return;
    }
    locked = Math.sqrt(pending.frequency * reading.frequency);
    const onset = { at: pending.at, frequency: locked };
    pending = undefined;
    return onset;
  };
}

function audiblePitch(frequency: number) {
  return pitchFromMidi(Math.round(69 + 12 * Math.log2(frequency / 440)));
}

export function gradePerformance(notes: readonly SpelledPitch[], received: readonly HeardOnset[], beatMs: number, mode: FeedbackMode, latency: number) {
  const taken = new Set<number>();
  return notes.map((target, index) => {
    let chosen = -1;
    let nearest = Math.min(300, beatMs * 0.48);
    for (const [slot, onset] of received.entries()) {
      const difference = Math.abs(onset.at - latency - index * beatMs);
      if (!taken.has(slot) && difference <= nearest) { nearest = difference; chosen = slot; }
    }
    if (chosen < 0) return { target, kind: 'unknown' as const };
    taken.add(chosen);
    const match = received[chosen];
    const actual = audiblePitch(match.frequency);
    const measured = centsBetween(match.frequency, pitchFrequency(target));
    const cents = Math.round(mode === 'sing' ? measured - 1200 * Math.round(measured / 1200) : measured);
    const sign = semitoneIndex(target) - semitoneIndex(actual);
    const sameNote = mode === 'sing' ? sign % 12 === 0 : sign === 0;
    return { target, actual, cents, offset: Math.round(match.at - latency - index * beatMs), kind: sameNote && Math.abs(cents) <= 30 ? 'accurate' as const : 'different' as const };
  });
}
