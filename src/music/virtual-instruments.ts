import { curatedChords } from './chord-shapes.ts';
import { tuningsFor, type Instrument, type TuningId } from './fretboard.ts';
import { pitchAtString } from './guitar.ts';
import type { SpelledPitch } from './pitch.ts';

export const virtualInstrumentIds = ['acoustic', 'classical', 'electric', 'bass'] as const;
export type VirtualInstrument = (typeof virtualInstrumentIds)[number];

export const defaultTuning = (instrument: Instrument) => Object.keys(tuningsFor(instrument))[0] as TuningId;

const guitarPresets = ['C', 'G', 'Am', 'Em', 'D', 'F', 'G7', 'C/E'];
export function shapeNames(instrument: Instrument): string[] {
  return ['open', ...(instrument === 'bass' ? [] : guitarPresets)];
}

export function instrumentShape(instrument: Instrument, chord: string, tuning: TuningId, capo: number): (number | null)[] {
  const count = tuningsFor(instrument)[tuning]!.length;
  const shape = instrument === 'bass' ? undefined : curatedChords[chord]?.[0]?.strings.map(item => item?.fret ?? null);
  const frets = shape ?? Array<number>(count).fill(0);
  return frets.map((fret, index) => fret === null ? null : fret + capo + (shape && index === 0 && tuning === 'dropD' ? 2 : 0));
}

export function stringVoices(tuning: readonly SpelledPitch[], frets: readonly (number | null)[], strings: readonly number[], capo: number) {
  return strings.flatMap(string => {
    const fret = frets[tuning.length - string];
    return fret === null || fret === undefined ? [] : [{ string, fret, pitch: pitchAtString(tuning, string, fret - capo, capo) }];
  });
}

export function sweptStrings(previous: number | null, current: number): number[] {
  if (previous === null) return [current];
  const direction = Math.sign(current - previous);
  return Array.from({ length: Math.abs(current - previous) }, (_, index) => previous + (index + 1) * direction);
}
