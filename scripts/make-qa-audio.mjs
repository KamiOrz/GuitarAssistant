import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { encodePcmWav } from '../src/music/wav.ts';

const path = resolve(process.argv[2] || 'guitar-assistant-qa.wav');
const rate = 44100;
const tone = Float32Array.from({ length: rate * 6 }, (_, sample) => {
  const time = sample / rate;
  return 0.25 * Math.sin(2 * Math.PI * 440 * time) * Math.min(1, time * 100, (6 - time) * 100);
});
await writeFile(path, Buffer.from(encodePcmWav([tone], rate)), { flag: 'wx' });
console.log(path);
