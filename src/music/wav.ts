export function encodePcmWav(samples: readonly Float32Array[], sampleRate: number): ArrayBuffer {
  const channels = samples.length;
  const bits = 16;
  const frameBytes = channels * bits / 8;
  const dataBytes = samples[0].length * frameBytes;
  const payload = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(payload);
  view.setUint32(0, 0x52494646);
  view.setUint32(4, payload.byteLength - 8, true);
  view.setUint32(8, 0x57415645);
  view.setUint32(12, 0x666d7420);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * frameBytes, true);
  view.setUint16(32, frameBytes, true);
  view.setUint16(34, bits, true);
  view.setUint32(36, 0x64617461);
  view.setUint32(40, dataBytes, true);
  for (let channel = 0; channel < channels; channel++) {
    const data = samples[channel];
    for (let i = 0; i < data.length; i++) {
      const sample = Math.min(1, Math.max(-1, data[i]));
      view.setInt16(44 + i * frameBytes + channel * 2, Math.round(sample * (sample < 0 ? 32768 : 32767)), true);
    }
  }
  return payload;
}
