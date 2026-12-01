import type { Instrument } from './fretboard.ts';
import { parsePitch, pitchFrequency, semitoneIndex, type SpelledPitch } from './pitch.ts';

function sampleBank(notes: readonly string[]) {
  return notes.map((name) => {
    const pitch = parsePitch(name)!;
    return {
      fileNote: name.replace('#', 's'),
      index: semitoneIndex(pitch),
      frequency: pitchFrequency(pitch),
    };
  });
}

const samples = {
  acoustic: sampleBank(['E2', 'A2', 'D3', 'G3', 'C4', 'G4', 'C5', 'G5', 'C6']),
  electric: sampleBank(['C2', 'F2', 'A2', 'E3', 'G3', 'B3', 'E4', 'G4', 'B4', 'D5', 'G#5', 'C#6']),
  ukulele: sampleBank(['C4', 'D4', 'G4', 'B4', 'D#5', 'G5', 'C6']),
  bass: sampleBank(['B1', 'E2', 'A2', 'D3', 'G3', 'C4', 'D4']),
};

// Median offsets measured after the attack of the bundled reference samples.
const referenceOffsets: Partial<Record<string, number>> = {
  'acoustic-E2': 8,
  'acoustic-G3': -9,
  'electric-G3': 8,
};
// This recording's A2 drifts after the attack. Pitch-shift the steadier F2 instead.
const electricReferenceSamples = samples.electric.filter((sample) => sample.fileNote !== 'A2');

export function createSampleLoader(siteRoot: string, tuningReference = false) {
  const buffers = new Map<string, Promise<AudioBuffer>>();

  async function prepare(audio: BaseAudioContext, pitch: SpelledPitch, instrument: Instrument) {
    const bank = tuningReference && instrument === 'electric' ? electricReferenceSamples : samples[instrument];
    const index = semitoneIndex(pitch);
    const sample = bank.reduce((closest, candidate) =>
      Math.abs(candidate.index - index) < Math.abs(closest.index - index) ? candidate : closest);
    const sampleName = `${instrument}-${sample.fileNote}`;
    const offset = tuningReference ? referenceOffsets[sampleName] ?? 0 : 0;
    const rate = pitchFrequency(pitch) / (sample.frequency * 2 ** (offset / 1200));
    let loading = buffers.get(sampleName);
    if (!loading) {
      loading = fetch(`${siteRoot}fretboard-audio/${sampleName}.mp3`).then(async (response) => {
        if (!response.ok) throw new Error('Instrument sample is unavailable.');
        return audio.decodeAudioData(await response.arrayBuffer());
      });
      buffers.set(sampleName, loading);
      void loading.catch(() => {
        if (buffers.get(sampleName) === loading) buffers.delete(sampleName);
      });
    }
    return { rate, buffer: await loading };
  }

  return { prepare, clear: () => buffers.clear() };
}

export function createNotePlayer(siteRoot: string, { tuningReference = false } = {}) {
  let context: AudioContext | undefined;
  const { prepare, clear } = createSampleLoader(siteRoot, tuningReference);
  const active = new Set<{ source: AudioBufferSourceNode; envelope: GainNode; at: number }>();
  const cues = new Set<ReturnType<typeof setTimeout>>();
  let request = 0;

  function stop() {
    request++;
    for (const cue of cues) clearTimeout(cue);
    cues.clear();
    if (!context) return;

    const now = context.currentTime;
    for (const { source, envelope, at } of active) {
      envelope.gain.cancelScheduledValues(now);
      envelope.gain.setTargetAtTime(0, now, 0.004);
      source.stop(at > now ? now : now + 0.02);
    }
    active.clear();
  }

  async function playScheduled(
    events: readonly { pitch: SpelledPitch; offset: number; level: number; cue?: number; duration?: number }[],
    instrument: Instrument,
    duration: number,
    onCue?: (index: number) => void,
    onEnded?: () => void,
  ) {
    stop();
    if (!events.length) return;
    const currentRequest = request;
    const audio = context ??= new AudioContext();
    let notes;
    try {
      // Resume from the click or keyboard gesture, before the sample fetch resolves.
      const ready = audio.state === 'running' ? undefined : audio.resume();
      [, notes] = await Promise.all([ready, Promise.all(events.map(({ pitch }) => prepare(audio, pitch, instrument)))]);
    } catch (error) {
      if (currentRequest === request) throw error;
      return;
    }
    if (currentRequest !== request) return;

    const now = audio.currentTime;
    notes.forEach(({ buffer, rate }, index) => {
      const { offset, level, cue: cueIndex, duration: length = duration } = events[index];
      const at = now + offset;
      const end = at + Math.min(length, buffer.duration / rate);
      const source = audio.createBufferSource();
      const envelope = audio.createGain();
      source.buffer = buffer;
      source.playbackRate.setValueAtTime(rate, at);
      envelope.gain.setValueAtTime(0, at);
      envelope.gain.linearRampToValueAtTime(level, at + 0.003);
      envelope.gain.setValueAtTime(level, Math.max(at + 0.003, end - 0.055));
      envelope.gain.linearRampToValueAtTime(0, end);
      source.connect(envelope);
      envelope.connect(audio.destination);
      const note = { source, envelope, at };
      active.add(note);
      source.onended = () => {
        source.disconnect();
        envelope.disconnect();
        if (active.delete(note) && active.size === 0 && currentRequest === request) onEnded?.();
      };
      source.start(at);
      source.stop(end);
      if (onCue && cueIndex !== undefined) {
        const cue = setTimeout(() => {
          cues.delete(cue);
          if (currentRequest === request) onCue(cueIndex);
        }, Math.max(0, (at - audio.currentTime) * 1000));
        cues.add(cue);
      }
    });
  }

  function playNotes(pitches: readonly SpelledPitch[], instrument: Instrument, spacing = 0,
    onNote?: (index: number) => void, onEnded?: () => void, duration = 1.45) {
    const level = pitches.length === 1 || duration <= spacing ? 0.75 : 0.75 / Math.sqrt(pitches.length);
    return playScheduled(pitches.map((pitch, index) => ({ pitch, offset: index * spacing, level, cue: index })),
      instrument, duration, onNote, onEnded);
  }

  function playChordGroups(groups: readonly (readonly SpelledPitch[])[], instrument: Instrument, beat: number,
    onChord?: (index: number) => void, onEnded?: () => void) {
    const events = groups.flatMap((notes, group) => notes.map((pitch, note) => ({
      pitch, offset: group * beat + note * 0.023, level: 0.75 / Math.sqrt(notes.length),
      cue: note === 0 ? group : undefined,
    })));
    return playScheduled(events, instrument, Math.min(1.45, beat * 0.85), onChord, onEnded);
  }

  function play(pitch: SpelledPitch, instrument: Instrument, onEnded?: () => void) {
    return playNotes([pitch], instrument, 0, undefined, onEnded);
  }

  function dispose() {
    stop();
    const audio = context;
    context = undefined;
    clear();
    if (audio) void audio.close().catch(() => {});
  }

  return { play, playNotes, playChordGroups, playScheduled, stop, dispose };
}
