import { importer, model } from '@coderline/alphatab';

const format = 'guitar-assistant-score';
export const scoreProjectExtension = '.ga-score.json';
export const scoreFileTypes = '.musicxml,.mxl,.xml,.gp,.gp3,.gp4,.gp5,.gpx,.json';
export const maxScoreBytes = 20 * 1024 * 1024;

export const originalScore = String.raw`
\title "Amber Steps"
\artist "Guitar Assistant"
\tempo 84
.
\track "Drop D Guitar" "Gtr."
\instrument 25
\tuning E4 B3 G3 D3 A2 D2
\ts 4 4
:4 0.6 2.4 0.3 1.2 |
:8 3.5 2.4 0.3 1.2 :4 0.1 1.2 |
:2 3.6 :4 0.3 3.2 |
:4 0.6 { d } :8 2.4 :4 1.2 0.1 |
:4 5.6 0.4 0.3 3.2 |
:4 0.6 r :2 2.3
\track "Bass" "Bass"
\instrument 33
\tuning G2 D2 A1 E1
:2 5.3 0.2 |
:2 3.3 3.2 |
:2 1.4 3.2 |
:4 5.3 0.2 :2 5.3 |
:2 3.4 0.3 |
:2 5.3 5.3
`;

export function loadOriginalScore() {
  return importer.ScoreLoader.loadAlphaTex(originalScore);
}

export function encodeScoreProject(score: model.Score) {
  return JSON.stringify({ format, version: 1, score: JSON.parse(model.JsonConverter.scoreToJson(score)) });
}

export function loadScoreProject(name: string, data: Uint8Array) {
  if (data.length === 0 || data.length > maxScoreBytes) throw new Error('Invalid score size.');
  let score: model.Score;
  if (/\.json$/iu.test(name)) {
    const parsed = JSON.parse(new TextDecoder().decode(data));
    if (parsed?.format !== format || parsed?.version !== 1 || !Array.isArray(parsed?.score?.tracks) || !Array.isArray(parsed?.score?.masterbars)) {
      throw new Error('Unsupported score project.');
    }
    score = model.JsonConverter.jsonToScore(JSON.stringify(parsed.score));
  } else {
    if (!/\.(?:musicxml|mxl|xml|gp|gp[345x])$/iu.test(name)) throw new Error('Unsupported score type.');
    score = importer.ScoreLoader.loadScoreFromBytes(data);
  }
  if (!score.tracks.length || !score.masterBars.length) throw new Error('Empty score.');
  return score;
}

type PlaybackBar = { start: number; end: number; masterBar: { index: number } };
export function scoreBarRange(bars: readonly PlaybackBar[], first: number, last: number) {
  const start = bars.findIndex(({ masterBar }) => masterBar.index === first - 1);
  const finish = bars.findIndex(({ masterBar }, index) => index >= start && masterBar.index === last - 1);
  return start >= 0 && finish >= start ? { startTick: bars[start].start, endTick: bars[finish].end } : undefined;
}

export function scoreBarAt(bars: readonly PlaybackBar[], tick: number) {
  let low = 0, high = bars.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (bars[mid].start <= tick) low = mid + 1;
    else high = mid;
  }
  return bars[Math.max(0, low - 1)] ? bars[Math.max(0, low - 1)].masterBar.index + 1 : 1;
}
