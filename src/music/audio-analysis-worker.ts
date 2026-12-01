import { analyseAudio } from './audio-analysis';

self.onmessage = (event: MessageEvent<{ signal: Float32Array; rate: number }>) => {
  self.postMessage(analyseAudio(event.data.signal, event.data.rate));
};
