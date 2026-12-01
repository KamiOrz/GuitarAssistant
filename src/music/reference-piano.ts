import { pitchFrequency } from './pitch.ts';
import { pitchFromMidi } from './note-reference.ts';

type Voice = { gain: GainNode; oscillators: OscillatorNode[] };
const partials = [[1, 0.68, 1.8], [2, 0.21, 1.1], [3, 0.14, 0.65], [4, 0.038, 0.45]] as const;

export function createReferencePiano() {
  let audio: AudioContext | undefined;
  let output: GainNode | undefined;
  const pending = new Map<string, symbol>();
  const voices = new Map<string, Voice>();

  function unlock() {
    const context = audio ??= new AudioContext();
    if (!output) {
      output = context.createGain();
      output.gain.value = 0.65;
      output.connect(context.destination);
    }
    return context.state === 'running' ? Promise.resolve() : context.resume();
  }

  function release(id: string) {
    pending.delete(id);
    const voice = voices.get(id);
    if (!voice || !audio) return;
    voices.delete(id);
    const now = audio.currentTime;
    voice.gain.gain.setTargetAtTime(0, now, 0.027);
    voice.oscillators.forEach((oscillator) => oscillator.stop(now + 0.16));
  }

  async function press(id: string, number: number) {
    release(id);
    const token = Symbol();
    pending.set(id, token);
    await unlock();
    if (pending.get(id) !== token || !audio || !output) return;
    pending.delete(id);

    const now = audio.currentTime;
    const frequency = pitchFrequency(pitchFromMidi(number));
    const gain = audio.createGain();
    gain.gain.value = 0.28;
    gain.connect(output);
    const oscillators = partials.map(([harmonic, level, decay]) => {
      const oscillator = audio!.createOscillator();
      const envelope = audio!.createGain();
      oscillator.frequency.value = frequency * harmonic;
      oscillator.type = 'sine';
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.exponentialRampToValueAtTime(level, now + 0.004);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + decay);
      oscillator.connect(envelope);
      envelope.connect(gain);
      oscillator.onended = () => {
        oscillator.disconnect();
        envelope.disconnect();
        if (harmonic === 1) {
          gain.disconnect();
          if (voices.get(id)?.gain === gain) voices.delete(id);
        }
      };
      oscillator.start(now);
      oscillator.stop(now + decay);
      return oscillator;
    });
    voices.set(id, { gain, oscillators });
  }

  function dispose() {
    pending.clear();
    voices.forEach((_, id) => release(id));
    const context = audio;
    audio = undefined;
    output = undefined;
    if (context) void context.close().catch(() => {});
  }

  return { unlock, press, release, dispose };
}
