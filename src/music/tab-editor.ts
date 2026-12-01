import { instruments } from './fretboard.ts';
import { pitchAtString, type GuitarString } from './guitar.ts';
import { formatPitch, semitoneIndex } from './pitch.ts';
import { rhythmMeters, type RhythmMeter } from './rhythm-drill.ts';

export const tabStrings = [1, 2, 3, 4, 5, 6] as const;
export const tabDurations = [3, 6, 9, 12, 18, 24, 36, 48] as const;
export const tabTechniques = ['plain', 'slide', 'hammer', 'pull', 'bend'] as const;
export type TabDuration = typeof tabDurations[number];
export type TabTechnique = typeof tabTechniques[number];
export type TabInstrument = 'acoustic' | 'electric';
export type TabTuning = 'standard' | 'dropD';
export type TabNote = { string: GuitarString; fret: number; technique: TabTechnique; target?: number };
export type TabEvent = { ticks: TabDuration; notes: TabNote[]; unknown?: boolean };
export type TabMeasure = { events: TabEvent[] };
export type TabDocument = { instrument: TabInstrument; tuning: TabTuning; bpm: number; meter: RhythmMeter; measures: TabMeasure[] };
export type TabHistory = { past: TabDocument[]; present: TabDocument; future: TabDocument[] };

const plain = (string: GuitarString, fret: number): TabNote => ({ string, fret, technique: 'plain' });
export const tabStringsOpen = (doc: TabDocument) => instruments[doc.instrument].tunings[doc.tuning];
export const tabLastFret = (doc: TabDocument) => instruments[doc.instrument].defaultFretCount;
export const tabNoteText = (note: TabNote) => `${note.fret}${note.target === undefined ? '' : techniqueGlyph[note.technique] + note.target}`;
export const tabBlankEvent = (): TabEvent => ({ ticks: 12, notes: [] });
const techniqueGlyph: Record<TabTechnique, string> = { plain: '', slide: '/', hammer: 'h', pull: 'p', bend: 'b' };

export function originalTab(): TabDocument {
  return { instrument: 'acoustic', tuning: 'standard', bpm: 84, meter: '4/4', measures: [
    { events: [{ ticks: 12, notes: [plain(1, 0)] }, { ticks: 12, notes: [] },
      { ticks: 12, notes: [{ string: 3, fret: 5, technique: 'slide', target: 7 }] }, { ticks: 12, notes: [plain(2, 5)] }] },
    { events: [{ ticks: 24, notes: [plain(5, 3), plain(4, 2), plain(3, 0)] }, { ticks: 24, notes: [] }] },
  ] };
}

export function tabHistory(history: TabHistory, action: 'undo' | 'redo' | TabDocument): TabHistory {
  if (action === 'undo') {
    const prior = history.past.at(-1);
    return prior ? { past: history.past.slice(0, -1), present: prior, future: [history.present, ...history.future] } : history;
  }
  if (action === 'redo') {
    const next = history.future[0];
    return next ? { past: [...history.past, history.present], present: next, future: history.future.slice(1) } : history;
  }
  return action === history.present ? history : { past: [...history.past.slice(-59), history.present], present: action, future: [] };
}

export function tabMeasureTicks(measure: TabMeasure) {
  return measure.events.reduce((sum, event) => sum + event.ticks, 0);
}

export function tabCanUseInstrument(doc: TabDocument, instrument: TabInstrument) {
  const maximum = instruments[instrument].defaultFretCount;
  return doc.measures.every(({ events }) => events.every(({ notes }) => notes.every(({ fret, target = fret }) => Math.max(fret, target) <= maximum)));
}

export function tabSchedule(doc: TabDocument) {
  const { length, beat } = rhythmMeters[doc.meter];
  const secondsPerTick = 60 / doc.bpm / beat;
  const events = doc.measures.flatMap((measure, bar) => {
    let tick = bar * length;
    return measure.events.map((event, index) => {
      const at = tick * secondsPerTick;
      tick += event.ticks;
      const notes = event.notes.map((note) => {
        const pitch = pitchAtString(tabStringsOpen(doc), note.string, note.fret);
        const glide = note.target === undefined ? 0 : semitoneIndex(pitchAtString(tabStringsOpen(doc), note.string, note.target)) - semitoneIndex(pitch);
        return { pitch, glide, technique: note.technique };
      });
      return { bar, index, at, duration: event.ticks * secondsPerTick, notes };
    });
  });
  return { events, duration: doc.measures.length * length * secondsPerTick };
}

function measureCells(value: string) {
  const cells = value.split('|');
  while (cells.at(-1) === '') cells.pop();
  return cells;
}

const sourceTechnique: Record<string, TabTechnique> = { '/': 'slide', '\\': 'slide', h: 'hammer', p: 'pull', b: 'bend' };

export function readAsciiTab(text: string): { measures: TabMeasure[]; tuning?: TabTuning } | undefined {
  const matches = text.split(/\r?\n/u).flatMap((line) => {
    const match = /^\s*(?:([A-Ga-g](?:[#♭b♯])?)(?:\d+)?)?\|([\d\s|xXhpbr/\\.~()<>-]+)$/u.exec(line);
    return match ? [{ label: match[1], bars: measureCells(match[2]) }] : [];
  });
  if (!matches.length || matches.length % 6 !== 0) return;
  const measures: TabMeasure[] = [];
  for (let line = 0; line < matches.length; line += 6) {
    const group = matches.slice(line, line + 6);
    const count = group[0].bars.length;
    if (group.some(({ bars }) => bars.length !== count)) return;
    for (let bar = 0; bar < count; bar++) {
      const slots = new Map<number, TabNote[]>();
      for (const [index, row] of group.entries()) {
        for (const match of row.bars[bar].matchAll(/(\d+)(?:([hpb/\\])(\d+))?/gu)) {
          const fret = Number(match[1]);
          const target = match[3] === undefined ? undefined : Number(match[3]);
          if (fret > 24 || (target !== undefined && target > 24)) return;
          const note = { string: tabStrings[index], fret, technique: sourceTechnique[match[2]] ?? 'plain', target };
          slots.set(match.index, [...slots.get(match.index) ?? [], note]);
        }
      }
      const notes = [...slots].sort(([a], [b]) => a - b);
      measures.push({ events: notes.length ? notes.map(([, simultaneous]) => ({ ticks: 12, notes: simultaneous, unknown: true }))
        : [{ ticks: 12, notes: [], unknown: true }] });
    }
  }
  const bass = matches[5].label?.toUpperCase();
  return measures.length ? { measures, tuning: bass === 'D' ? 'dropD' : bass === 'E' ? 'standard' : undefined } : undefined;
}

export function writeAsciiTab(doc: TabDocument) {
  return tabStrings.map((string) => {
    const name = formatPitch(tabStringsOpen(doc)[6 - string]).replace(/-?\d+$/u, '');
    return name + '|' + doc.measures.map(({ events }) => {
      return events.map(({ notes }) => {
        const displayed = notes.map(tabNoteText);
        const width = Math.max(2, ...displayed.map((text) => text.length));
        const match = notes.find((note) => note.string === string);
        return '-' + (match ? tabNoteText(match) : '').padEnd(width, '-');
      }).join('') + '-';
    }).join('|') + '|';
  }).join('\n');
}

