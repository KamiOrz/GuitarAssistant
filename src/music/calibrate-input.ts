import processor from './calibration-processor.js?url&no-inline';
import { calibrationTone, levelDb, measuredDelay } from './recording';

const modules = new WeakMap<AudioContext, Promise<void>>();

export async function calibrateInput(context: AudioContext, input: MediaStreamAudioSourceNode, echo: boolean, signal: AbortSignal) {
  let module = modules.get(context);
  if (!module) {
    module = context.audioWorklet.addModule(processor).catch(error => {
      modules.delete(context);
      throw error;
    });
    modules.set(context, module);
  }
  await module;
  signal.throwIfAborted();
  const rate = context.sampleRate;
  const silenceFrames = Math.round(1.15 * rate);
  const startFrame = Math.ceil((context.currentTime + 0.15) * rate);
  const signalAt = silenceFrames + Math.round(.1 * rate);
  const frames = echo ? signalAt + rate : silenceFrames;
  const capture = new AudioWorkletNode(context, 'guitar-assistant-calibration', {
    numberOfInputs: 1, numberOfOutputs: 0, processorOptions: { startFrame, frames },
  });
  const tone = calibrationTone(rate);
  let source: AudioBufferSourceNode | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let abort: (() => void) | undefined;
  try {
    const finished = new Promise<Float32Array>((resolve, reject) => {
      abort = () => reject(signal.reason);
      signal.addEventListener('abort', abort, { once: true });
      capture.port.onmessage = event => resolve(event.data);
      capture.onprocessorerror = reject;
      timeout = setTimeout(() => reject(new Error('Calibration timeout')), 4000);
    });
    input.connect(capture);
    if (echo) {
      const buffer = context.createBuffer(1, tone.length, rate);
      buffer.copyToChannel(new Float32Array(tone), 0);
      source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start((startFrame + signalAt) / rate);
    }
    const samples = await finished;
    return { noise: Math.round(levelDb(samples.subarray(0, silenceFrames))), delay: echo ? measuredDelay(samples, tone, rate, signalAt) : undefined, echo };
  } finally {
    clearTimeout(timeout);
    if (abort) signal.removeEventListener('abort', abort);
    if (source) { source.stop(); source.disconnect(); }
    try { input.disconnect(capture); } catch { /* The input may already be closed. */ }
    capture.port.close();
  }
}
