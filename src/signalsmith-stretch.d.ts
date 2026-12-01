declare module 'signalsmith-stretch' {
  type Schedule = {
    active: boolean;
    input: number;
    output: number;
    rate: number;
    semitones: number;
    loopStart: number;
    loopEnd: number;
  };

  export interface StretchNode extends AudioWorkletNode {
    addBuffers(buffers: Float32Array[], transfer?: ArrayBuffer[]): Promise<number>;
    schedule(options: Schedule): Promise<Schedule>;
    latency(): Promise<number>;
  }

  export default function createStretch(context: BaseAudioContext, options: AudioWorkletNodeOptions): Promise<StretchNode>;
}
