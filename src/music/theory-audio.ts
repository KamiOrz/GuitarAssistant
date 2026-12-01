import { createNotePlayer } from './note-player.ts';
import { semitoneIndex, type SpelledPitch } from './pitch.ts';
import { createReferencePiano } from './reference-piano.ts';

export type TheorySound = 'acoustic' | 'piano';
export type TheoryNote = { pitch: SpelledPitch; delay: number; duration?: number; cue?: number };

export function createTheoryAudio(siteRoot: string) {
  const guitar = createNotePlayer(siteRoot);
  const piano = createReferencePiano();
  const pending = new Set<ReturnType<typeof setTimeout>>();
  const voices = new Set<string>();
  let generation = 0;

  function stop() {
    generation++;
    pending.forEach(clearTimeout);
    pending.clear();
    voices.forEach(piano.release);
    voices.clear();
    guitar.stop();
  }

  async function play(notes: readonly TheoryNote[], voice: TheorySound, duration: number, onEnd: () => void, onError: () => void, onCue?: (index: number) => void) {
    stop();
    if (!notes.length) { onEnd(); return; }
    const run = generation;
    const ifCurrent = (callback: () => void) => { if (run === generation) callback(); };
    function later(delay: number, action: () => void) {
      const timer = setTimeout(() => { pending.delete(timer); ifCurrent(action); }, delay);
      pending.add(timer);
    }
    try {
      if (voice === 'acoustic') {
        await guitar.playScheduled(notes.map(({ pitch, delay, duration: length, cue }) => ({
          pitch, offset: delay / 1000, duration: length === undefined ? undefined : length / 1000, cue,
          level: 0.66 / Math.sqrt(notes.length),
        })), 'acoustic', duration / 1000, (index) => ifCurrent(() => onCue?.(index)), () => ifCurrent(onEnd));
        return;
      }

      await piano.unlock();
      if (run !== generation) return;
      notes.forEach(({ pitch, delay, duration: length = duration, cue }, index) => {
        const id = `theory:${run}:${index}`;
        const start = () => {
          voices.add(id);
          if (cue !== undefined) onCue?.(cue);
          void piano.press(id, semitoneIndex(pitch)).catch(() => ifCurrent(onError));
        };
        if (delay === 0) start();
        else later(delay, start);
        later(delay + length, () => { piano.release(id); voices.delete(id); });
      });
      later(Math.max(...notes.map((note) => note.delay + (note.duration ?? duration))) + 100, onEnd);
    } catch { ifCurrent(onError); }
  }

  function dispose() {
    stop();
    guitar.dispose();
    piano.dispose();
  }

  return { play, stop, dispose };
}
