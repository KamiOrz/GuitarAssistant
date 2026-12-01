import { createSampleLoader } from './note-player.ts';
import { tabSchedule, type TabDocument } from './tab-editor.ts';

export function createTabEditorAudio(siteRoot: string, onPosition: (position: { bar: number; index: number } | null) => void, onEnded: () => void) {
  const samples = createSampleLoader(siteRoot);
  let context: AudioContext | undefined;
  let revision = 0;
  let frame = 0;
  const active = new Set<AudioBufferSourceNode>();

  function stop() {
    revision++;
    cancelAnimationFrame(frame);
    for (const source of active) source.stop();
    active.clear();
    onPosition(null);
  }

  async function play(doc: TabDocument) {
    stop();
    const token = revision;
    const audio = context ??= new AudioContext();
    const schedule = tabSchedule(doc);
    const waking = audio.resume();
    const jobs = schedule.events.flatMap((event) => event.notes.map((note) => ({ event, note })));
    const prepared = await Promise.all([
      waking,
      Promise.all(jobs.map(({ note }) => samples.prepare(audio, note.pitch, doc.instrument))),
    ]).catch((error: unknown) => {
      if (token === revision) throw error;
      return undefined;
    });
    if (!prepared || token !== revision) return false;
    const start = audio.currentTime + 0.07;
    for (const [index, { event, note }] of jobs.entries()) {
      const { buffer, rate } = prepared[1][index];
      const at = start + event.at;
      const length = Math.min(event.duration * 0.86, buffer.duration / rate);
      const end = at + length;
      const source = audio.createBufferSource();
      const gain = audio.createGain();
      const softer = note.technique === 'hammer' || note.technique === 'pull';
      source.buffer = buffer;
      source.playbackRate.setValueAtTime(rate, at);
      if (note.glide) {
        const range = softer ? Math.min(length, 0.12) : Math.min(length, 0.38);
        source.playbackRate.setValueAtTime(rate, at + range * 0.2);
        source.playbackRate.exponentialRampToValueAtTime(rate * 2 ** (note.glide / 12), at + range);
      }
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime((softer ? 0.54 : 0.7) / Math.sqrt(event.notes.length), at + Math.min(0.012, length / 4));
      gain.gain.setValueAtTime((softer ? 0.54 : 0.7) / Math.sqrt(event.notes.length), Math.max(at + length / 4, end - 0.045));
      gain.gain.linearRampToValueAtTime(0, end);
      source.connect(gain);
      gain.connect(audio.destination);
      active.add(source);
      source.onended = () => { active.delete(source); source.disconnect(); gain.disconnect(); };
      source.start(at);
      source.stop(end);
    }
    let cursor = -1;
    let shown = false;
    const update = () => {
      if (token !== revision) return;
      const t = audio.currentTime - start;
      if (t >= schedule.duration) { stop(); onEnded(); return; }
      let advanced = false;
      while (cursor + 1 < schedule.events.length && schedule.events[cursor + 1].at <= t) { cursor++; advanced = true; }
      const event = schedule.events[cursor];
      if (advanced && event) { onPosition(event); shown = true; }
      if (shown && event && event.at + event.duration <= t && !advanced) { onPosition(null); shown = false; }
      frame = requestAnimationFrame(update);
    };
    frame = requestAnimationFrame(update);
    return true;
  }

  function dispose() {
    stop();
    const audio = context;
    context = undefined;
    samples.clear();
    if (audio) void audio.close().catch(() => {});
  }

  return { play, stop, dispose };
}
