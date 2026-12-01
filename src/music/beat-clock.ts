export type Meter = 2 | 3 | 4;
export type Subdivision = 1 | 2 | 4;
export type BeatSettings = { bpm: number; meter: Meter; subdivision: Subdivision };
export type Beat = BeatSettings & { at: number; index: number; duration: number };

export const minBpm = 30;
export const maxBpm = 240;

export function clampBpm(value: number) {
  return Math.min(maxBpm, Math.max(minBpm, Math.round(value)));
}

/** The beat that begins at the next boundary on an audio time axis. */
export function nextBeat(settings: BeatSettings, startAt: number, previous?: Beat): Beat {
  const at = previous ? previous.at + previous.duration : startAt;
  const index = previous ? (previous.index + 1) % previous.meter : 0;
  const meter = previous && index !== 0 ? previous.meter : settings.meter;
  return { ...settings, meter, at, index, duration: 60 / settings.bpm };
}

export function createTapTempo() {
  let taps: number[] = [];

  return (now: number) => {
    const last = taps.at(-1);
    if (last !== undefined && now - last > 2500) taps = [];
    taps.push(now);
    if (taps.length > 5) taps.shift();
    if (taps.length < 3) return;
    const interval = (now - taps[0]) / (taps.length - 1);
    if (interval <= 0) return;
    const bpm = Math.round(60000 / interval);
    if (bpm >= minBpm && bpm <= maxBpm) return bpm;
  };
}
