import { parseMidi, writeMidi, type MidiEvent } from 'midi-file';
import { arrangementTracks, type ArrangementEvent, type ArrangementTimeline, type ArrangementTrack, type MidiReference } from './arrangement.ts';
import type { RhythmMeter } from './rhythm-drill.ts';

const ppq = 480;
const midiNames: Record<ArrangementTrack, string> = { drums: 'Drums', bass: 'Bass', harmony: 'Harmony', midi: 'MIDI reference' };
const meterOptions = ['4/4', '3/4', '6/8'] as const;
const isDrum = (sound: ArrangementEvent['sound']) => sound === 'kick' || sound === 'snare' || sound === 'hat';
const clock = (tick: number) => Math.round(tick * ppq / 12);

export function encodeArrangementMidi(timeline: ArrangementTimeline, bpm: number, meter: RhythmMeter) {
  const end = clock(timeline.length);
  const [numerator, denominator] = meter.split('/').map(Number);
  const meta: MidiEvent[] = [
    { type: 'trackName', deltaTime: 0, text: 'Guitar Assistant arrangement' },
    { type: 'setTempo', deltaTime: 0, microsecondsPerBeat: Math.round(60000000 / bpm) },
    { type: 'timeSignature', deltaTime: 0, numerator, denominator, metronome: meter === '6/8' ? 36 : 24, thirtyseconds: 8 },
    { type: 'endOfTrack', deltaTime: end },
  ];
  const tracks = arrangementTracks.flatMap((track) => {
    const notes = timeline.events.filter((event) => event.track === track);
    if (!notes.length) return [];
    const pitchedChannel = track === 'bass' ? 1 : track === 'harmony' ? 2 : 3;
    const voice = track === 'bass' ? 33 : notes.some(({ sound }) => sound === 'guitar') ? 25 : 0;
    const lane: MidiEvent[] = [{ type: 'trackName', deltaTime: 0, text: midiNames[track] }];
    if (track !== 'drums') lane.push({ type: 'programChange', deltaTime: 0, channel: pitchedChannel, programNumber: voice });
    const messages = notes.flatMap(({ midi, sound, at, length, velocity }) => {
      const channel = isDrum(sound) ? 9 : pitchedChannel;
      const start = clock(at), stop = Math.min(end, Math.max(start + 1, clock(at + length)));
      if (start >= end) return [];
      const on: MidiEvent = { type: 'noteOn', deltaTime: 0, channel, noteNumber: midi, velocity: Math.max(1, Math.min(127, Math.round(velocity * 127))) };
      const off: MidiEvent = { type: 'noteOff', deltaTime: 0, channel, noteNumber: midi, velocity: 0 };
      return [{ tick: start, order: 1, event: on }, { tick: stop, order: 0, event: off }];
    }).sort((a, b) => a.tick - b.tick || a.order - b.order);
    let previous = 0;
    for (const { tick, event } of messages) {
      lane.push({ ...event, deltaTime: tick - previous });
      previous = tick;
    }
    lane.push({ type: 'endOfTrack', deltaTime: end - previous });
    return [lane];
  });
  return Uint8Array.from(writeMidi({ header: { format: 1, numTracks: tracks.length + 1, ticksPerBeat: ppq }, tracks: [meta, ...tracks] }));
}

export function readArrangementMidi(name: string, bytes: Uint8Array): MidiReference {
  const decoded = parseMidi(bytes);
  const resolution = decoded.header.ticksPerBeat;
  if (!resolution || decoded.header.format === 2 || decoded.tracks.length < 1) throw new Error('Not a synchronous MIDI file.');
  const events: ArrangementEvent[] = [];
  let bpm = 120;
  let tempoAt = Infinity;
  let meter: RhythmMeter | undefined;
  let meterAt = Infinity;
  let length = 0;
  for (const track of decoded.tracks) {
    let tick = 0;
    const open = new Map<string, { at: number; velocity: number }[]>();
    for (const event of track) {
      tick += event.deltaTime * 12 / resolution;
      if (event.type === 'setTempo' && tick < tempoAt && event.microsecondsPerBeat > 0) {
        bpm = Math.round(60000000 / event.microsecondsPerBeat); tempoAt = tick;
      }
      if (event.type === 'timeSignature' && tick < meterAt) {
        const match = `${event.numerator}/${event.denominator}`;
        meter = meterOptions.find((entry) => entry === match);
        meterAt = tick;
      }
      if (event.type !== 'noteOn' && event.type !== 'noteOff') continue;
      const key = `${event.channel}:${event.noteNumber}`;
      if (event.type === 'noteOn' && event.velocity > 0) {
        const attacks = open.get(key) ?? [];
        attacks.push({ at: tick, velocity: event.velocity / 127 });
        open.set(key, attacks);
      } else {
        const attacks = open.get(key);
        const start = attacks?.shift();
        if (attacks?.length === 0) open.delete(key);
        if (!start) continue;
        const midi = event.noteNumber;
        const sound = event.channel !== 9 ? 'piano' : midi <= 36 ? 'kick' : midi <= 41 ? 'snare' : 'hat';
        events.push({ track: 'midi', at: start.at, length: Math.max(.025, tick - start.at), midi, velocity: start.velocity, sound });
      }
    }
    length = Math.max(tick, length);
  }
  if (!events.length || events.length > 8000 || !Number.isFinite(length) || length > 12 * 1200) throw new Error('MIDI content outside supported size.');
  return { name, events, length, bpm, meter };
}

export function encodeArrangementWav(samples: Float32Array, sampleRate: number) {
  const file = new ArrayBuffer(44 + samples.length * 2);
  const header = new DataView(file);
  const text = (offset: number, value: string) => [...value].forEach((char, index) => header.setUint8(offset + index, char.charCodeAt(0)));
  text(0, 'RIFF'); header.setUint32(4, file.byteLength - 8, true); text(8, 'WAVE');
  text(12, 'fmt '); header.setUint32(16, 16, true); header.setUint16(20, 1, true);
  header.setUint16(22, 1, true); header.setUint32(24, sampleRate, true); header.setUint32(28, sampleRate * 2, true);
  header.setUint16(32, 2, true); header.setUint16(34, 16, true); text(36, 'data'); header.setUint32(40, samples.length * 2, true);
  samples.forEach((value, index) => {
    const level = Math.max(-1, Math.min(1, value));
    header.setInt16(44 + index * 2, Math.round(level * (level < 0 ? 32768 : 32767)), true);
  });
  return file;
}
