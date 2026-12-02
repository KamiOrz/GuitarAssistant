import { curatedChords } from './chord-shapes.ts';
import { instruments, tuningsFor, type Instrument, type TuningId } from './fretboard.ts';
import { pitchAtString } from './guitar.ts';
import { parsePitch, semitoneIndex, type SpelledPitch } from './pitch.ts';

export const virtualInstrumentIds = ['acoustic', 'electric', 'ukulele', 'bass', 'violin', 'glockenspiel', 'xylophone'] as const;
export type VirtualInstrument = (typeof virtualInstrumentIds)[number];
export type ExtraInstrument = Exclude<VirtualInstrument, Instrument>;

export const isFretted = (instrument: VirtualInstrument): instrument is Instrument => instrument in instruments;
export const virtualFrets = { acoustic: 20, electric: 24, ukulele: 18, bass: 20 } as const;
export const defaultTuning = (instrument: Instrument) => Object.keys(tuningsFor(instrument))[0] as TuningId;

export const violinTuning = ['G3', 'D4', 'A4', 'E5'].map(pitch => parsePitch(pitch)!);
export const malletRange = { glockenspiel: [79, 108], xylophone: [67, 108] } as const;
export const playKeys = ['a', 'w', 's', 'e', 'd', 'f', 't', 'g', 'y', 'h', 'u', 'j', 'k'];
const notes = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];

export function midiPitch(midi: number): SpelledPitch {
  return parsePitch(`${notes[midi % 12]}${Math.floor(midi / 12) - 1}`)!;
}

export function malletOctaves(instrument: keyof typeof malletRange): number[] {
  const [low, high] = malletRange[instrument];
  return Array.from({ length: Math.ceil(high / 12) - Math.floor(low / 12) }, (_, index) => Math.floor(low / 12) - 1 + index);
}

export function notePads(instrument: ExtraInstrument, group: number): (SpelledPitch | null)[] {
  const violin = instrument === 'violin';
  const start = violin ? semitoneIndex(violinTuning[group]) : (group + 1) * 12;
  const [min, max] = violin ? [start, start + 12] : malletRange[instrument];
  return playKeys.map((_, offset) => start + offset >= min && start + offset <= max ? midiPitch(start + offset) : null);
}

const ukuleleShapes: Readonly<Record<string, readonly number[]>> = {
  C: [0, 0, 0, 3], G: [0, 2, 3, 2], Am: [2, 0, 0, 0], F: [2, 0, 1, 0], Dm: [2, 2, 1, 0], G7: [0, 2, 1, 2],
};
const guitarPresets = ['C', 'G', 'Am', 'Em', 'D', 'F', 'G7', 'C/E'];
export function shapeNames(instrument: Instrument): string[] {
  return ['open', ...(instrument === 'bass' ? [] : instrument === 'ukulele' ? Object.keys(ukuleleShapes) : guitarPresets)];
}

export function instrumentShape(instrument: Instrument, chord: string, tuning: TuningId, capo: number): (number | null)[] {
  const count = tuningsFor(instrument)[tuning]!.length;
  const shape = instrument === 'ukulele' ? ukuleleShapes[chord]
    : instrument === 'bass' ? undefined : curatedChords[chord]?.[0]?.strings.map(item => item?.fret ?? null);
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
