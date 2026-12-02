import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { navPages, toolPages } from '../src/siteCopy.ts';

const artifact = 'dist';
const root = new URL('https://example.test/GuitarAssistant/');
const worker = await readFile(join(artifact, 'offline-worker.js'), 'utf8');
const pack = JSON.parse(worker.match(/^const \{ version, digest, entries, bytes \} = (\{.*\});$/m)[1]);
const project = JSON.parse(await readFile('package.json', 'utf8'));
const lock = JSON.parse(await readFile('package-lock.json', 'utf8'));
assert.equal(pack.version, project.version);
assert.equal(lock.version, project.version);
assert.equal(lock.packages[''].version, project.version);
const template = await readFile('scripts/offline-worker.js', 'utf8');
assert.equal(worker, template.replace('OFFLINE_RELEASE', JSON.stringify(pack)));

const entries = new Set(pack.entries);
const hash = createHash('sha256').update(pack.version).update(template);
let size = 0;
for (const path of pack.entries) {
  const contents = await readFile(join(artifact, path));
  hash.update(path + '\0').update(contents);
  size += contents.length;
}
assert.equal(entries.size, pack.entries.length, 'Offline entries must be unique');
assert.equal(hash.digest('hex').slice(0, 20), pack.digest);
assert.equal(size, pack.bytes);

const pages = Object.values(navPages).flat();
assert.equal(new Set(pages).size, pages.length);
assert.deepEqual([...pages].sort(), [...toolPages, 'capo', 'fretboard'].sort());
const routes = ['index.html', ...pages.map(page => `${page}/index.html`)];
for (const [index, route] of routes.entries()) {
  const html = await readFile(join(artifact, route), 'utf8');
  const documentUrl = new URL(route, root);
  assert.match(html, new RegExp(`data-page="${index ? pages[index - 1] : 'home'}"`));
  assert.ok(entries.has(route), `Offline route missing: ${route}`);
  const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => match[1]);
  assert.ok(refs.some(ref => ref.endsWith('guitar-assistant.webmanifest')));
  assert.ok(refs.some(ref => ref.endsWith('.js')));
  for (const ref of refs) {
    const url = new URL(ref, documentUrl);
    if (url.origin !== root.origin) continue;
    assert.ok(url.pathname.startsWith(root.pathname), `Path escapes Pages base: ${route} → ${ref}`);
    assert.ok(entries.has(url.pathname.slice(root.pathname.length)), `Missing build reference: ${route} → ${ref}`);
  }
}
for (const name of ['steel', 'nylon', 'single-coil', 'humbucker', 'electric', 'ukulele', 'bass', 'violin', 'glockenspiel', 'xylophone']) {
  assert.ok(entries.has(`instrument-photos/${name}.webp`), `Missing instrument image: ${name}`);
}
for (const name of ['steel', 'steel-2400', 'nylon', 'single-coil', 'humbucker', 'bass']) {
  assert.ok(entries.has(`instrument-photos/${name}.avif`), `Missing instrument stage asset: ${name}`);
}
const iconManifest = JSON.parse(await readFile(join(artifact, 'guitar-assistant.webmanifest'), 'utf8'));
for (const icon of iconManifest.icons) assert.ok(entries.has(icon.src.replace(/^\.\//, '')));
for (const required of [
  'fretboard-audio/acoustic-E2.mp3', 'fretboard-audio/electric-A2.mp3', 'fretboard-audio/ukulele-G4.mp3', 'fretboard-audio/bass-B1.mp3',
  'instrument-audio/nylon-E2.mp3', 'instrument-audio/violin-E6.mp3', 'instrument-audio/glockenspiel-C6.mp3', 'instrument-audio/xylophone-C6.mp3',
  'licenses/virtual-instruments.html', 'score-engine/soundfont/sonivox.sf3', 'score-engine/font/Bravura.woff2', 'licenses/GuitarAssistant-MIT.txt',
  'licenses/CC0-1.0.txt', 'licenses/alphaTab-MPL-2.0.txt', 'licenses/SignalsmithStretch-MIT.txt', 'licenses/README.md',
]) assert.ok(entries.has(required), `Missing release asset: ${required}`);
console.log(`${project.version} · ${routes.length} routes · ${entries.size} offline files · ${pack.digest}`);

if (process.argv[2]) {
  const live = new URL(process.argv[2]);
  assert.ok(live.href.endsWith('/'), 'Use a base URL with a trailing slash');
  const targets = ['offline-worker.js', ...pack.entries];
  for (let index = 0; index < targets.length; index += 8) {
    await Promise.all(targets.slice(index, index + 8).map(async path => {
      const url = new URL(path.endsWith('index.html') ? path.replace(/index\.html$/, '') : path, live);
      const expected = await readFile(join(artifact, path));
      // Retry only network errors. An unexpected asset or status should fail loudly.
      let response;
      for (let attempt = 0; attempt < 3 && !response; attempt++) {
        try { response = await fetch(url, { signal: AbortSignal.timeout(12000) }); }
        catch (error) { if (attempt === 2) throw error; }
      }
      assert.ok(response?.ok, `Unexpected HTTP status ${response?.status} for ${url}`);
      const actual = Buffer.from(await response.arrayBuffer());
      assert.ok(expected.equals(actual), `Online bytes differ: ${url}`);
    }));
  }
  console.log(`${targets.length} online files match the build at ${live.href}`);
}
