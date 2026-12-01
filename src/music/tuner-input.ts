import { createPitchDetector, type PitchEstimate } from './tuner.ts';

export type MicStatus = 'off' | 'requesting' | 'listening' | 'denied' | 'noDevice' | 'deviceError' | 'unsupported';

interface Session {
  audio: AudioContext;
  stream?: MediaStream;
  source?: MediaStreamAudioSourceNode;
  timer?: ReturnType<typeof setInterval>;
}

function inputError(error: unknown): MicStatus {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') return 'denied';
    if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError') return 'noDevice';
  }
  return 'deviceError';
}

export function createTunerInput(onStatus: (status: MicStatus) => void, onPitch: (pitch: PitchEstimate) => void, strictSingleTone = false) {
  let current: Session | undefined;

  function release(status?: MicStatus) {
    const session = current;
    current = undefined;
    if (session) {
      clearInterval(session.timer);
      session.source?.disconnect();
      session.stream?.getTracks().forEach((track) => track.stop());
      void session.audio.close().catch(() => {});
    }
    if (status) onStatus(status);
  }

  async function start() {
    if (current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioContext === 'undefined') {
      onStatus('unsupported');
      return;
    }

    let session: Session | undefined;
    try {
      const active: Session = { audio: new AudioContext() };
      session = active;
      current = active;
      onStatus('requesting');

      const audioReady = active.audio.resume();
      const inputReady = navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      }).then((stream) => {
        if (current !== active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        active.stream = stream;
      });

      await Promise.all([audioReady, inputReady]);
      if (current !== active || !active.stream) return;

      for (const track of active.stream.getAudioTracks()) {
        if (track.readyState === 'ended') {
          release('deviceError');
          return;
        }
        track.addEventListener('ended', () => {
          if (current === active) release('deviceError');
        }, { once: true });
      }

      const analyser = active.audio.createAnalyser();
      analyser.fftSize = 4096;
      const highpass = active.audio.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 65;
      highpass.Q.value = -3;
      const lowpass = active.audio.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 2200;
      lowpass.Q.value = -3;
      active.source = active.audio.createMediaStreamSource(active.stream);
      active.source.connect(highpass).connect(lowpass).connect(analyser);
      const frame = new Float32Array(analyser.fftSize);
      const detect = createPitchDetector(active.audio.sampleRate, analyser.fftSize, strictSingleTone);
      onStatus('listening');
      active.timer = setInterval(() => {
        analyser.getFloatTimeDomainData(frame);
        onPitch(detect(frame));
      }, 60);
    } catch (error) {
      if (current === session) release(inputError(error));
    }
  }

  return {
    start,
    stop: () => release('off'),
    dispose: () => release(),
  };
}
