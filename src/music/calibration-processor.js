class CalibrationCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const { startFrame, frames } = options.processorOptions;
    this.start = startFrame;
    this.samples = new Float32Array(frames);
  }

  process(inputs) {
    const channel = inputs[0]?.[0];
    if (!channel) return true;
    const relative = currentFrame - this.start;
    const low = Math.max(0, -relative);
    const high = Math.min(channel.length, this.samples.length - relative);
    if (low < high) this.samples.set(channel.subarray(low, high), relative + low);
    if (relative + channel.length < this.samples.length) return true;
    this.port.postMessage(this.samples, [this.samples.buffer]);
    return false;
  }
}

registerProcessor('guitar-assistant-calibration', CalibrationCapture);
