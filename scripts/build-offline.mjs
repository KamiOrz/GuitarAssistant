import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';

const root = resolve('dist');
const manifest = 'guitar-assistant.webmanifest';
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const template = await readFile(new URL('./offline-worker.js', import.meta.url), 'utf8');

async function list(dir, prefix = '') {
  const files = await readdir(dir, { withFileTypes: true });
  return (await Promise.all(files.map(async file => {
    const path = prefix + file.name;
    return file.isDirectory() ? list(resolve(dir, file.name), path + '/') : [path];
  }))).flat();
}

const entries = (await list(root)).filter(path =>
  path.endsWith('/index.html') || path === 'index.html' || path === manifest ||
  /^(?:assets|score-engine|fretboard-audio|instrument-audio|instrument-photos|icons|community|licenses)\//.test(path) ||
  path === 'accessibility-cue.wav' || path === 'fretboard-preview.webp',
).sort();
const hash = createHash('sha256').update(version).update(template);
let bytes = 0;
for (const path of entries) {
  const output = resolve(root, path);
  let contents = await readFile(output);
  if (path.endsWith('.html')) {
    const base = relative(dirname(output), root);
    const href = base ? base + '/' : './';
    contents = Buffer.from(contents.toString().replace('</head>', [
      `    <link rel="manifest" href="${href + manifest}">`,
      `    <link rel="icon" href="${href}icons/guitar-assistant-192.png">`,
      `    <link rel="apple-touch-icon" href="${href}icons/guitar-assistant-192.png">`,
      '  </head>',
    ].join('\n')));
    await writeFile(output, contents);
  }
  bytes += contents.byteLength;
  hash.update(path + '\0');
  hash.update(contents);
}
const release = { version, digest: hash.digest('hex').slice(0, 20), entries, bytes };
await writeFile(resolve(root, 'offline-worker.js'), template.replace('OFFLINE_RELEASE', JSON.stringify(release)));
console.log(`Offline pack: ${entries.length} files, ${(bytes / 1024 ** 2).toFixed(2)} MiB, ${release.digest}`);
