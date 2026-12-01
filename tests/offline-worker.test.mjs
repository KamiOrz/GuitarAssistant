import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../scripts/offline-worker.js', import.meta.url), 'utf8');
const base = 'https://example.test/GuitarAssistant/';
const cacheName = `guitar-assistant-static:${base}:test-release`;
const files = ['index.html', 'fretboard/index.html', 'fretboard-audio/reference.mp3'];
const release = { entries: files, digest: 'test-release', version: 'test', bytes: 6 };

function worker() {
  const data = new Map();
  const listeners = {};
  const failures = new Set();
  const cache = {
    async addAll(requests) {
      if (requests.some(request => failures.has(request.url))) throw new Error('Missing asset');
      for (const request of requests) data.set(request.url, 'abcdef');
    },
  };
  const caches = {
    async keys() { return data.size ? [cacheName] : []; },
    async open() { return cache; },
    async match(url) { return data.has(url) ? new Response(data.get(url), { headers: { 'Content-Type': 'audio/mpeg' } }) : undefined; },
    async delete() { data.clear(); },
  };
  const self = { registration: { scope: base }, addEventListener(name, callback) { listeners[name] = callback; } };
  runInNewContext(source, { self, OFFLINE_RELEASE: release, caches, URL, Request, Response, fetch: () => { throw new Error('Network offline'); } });

  function fire(name, payload) {
    let result;
    listeners[name]({ ...payload, respondWith(response) { result = response; }, waitUntil(task) { result = task; } });
    return result;
  }
  const navigate = path => fire('fetch', { request: { method: 'GET', mode: 'navigate', headers: new Headers(), url: new URL(path, base).href } });
  const ready = async () => {
    let status;
    await fire('message', { data: { type: 'STATUS' }, ports: [{ postMessage: value => { status = value; } }] });
    return status.ready;
  };
  return { fire, navigate, ready, failures };
}

test('offline install is complete before readiness and navigation preserves parameters', async () => {
  const sw = worker();
  assert.equal(await sw.ready(), false);
  await sw.fire('install');
  assert.equal(await sw.ready(), true);
  assert.equal(await (await sw.navigate('fretboard/?lang=zh-CN')).text(), 'abcdef');
  const redirect = await sw.navigate('fretboard?lang=zh-CN');
  assert.equal(redirect.status, 302);
  assert.equal(redirect.headers.get('Location'), base + 'fretboard/?lang=zh-CN');
  assert.equal(sw.navigate('unlisted-private-take.wav'), undefined);
});

test('failed offline install rolls back and partial tone reads respect byte ranges', async () => {
  const sw = worker();
  sw.failures.add(base + files[2]);
  await assert.rejects(sw.fire('install'));
  assert.equal(await sw.ready(), false);
  sw.failures.clear();
  await sw.fire('install');
  const piece = await sw.fire('fetch', { request: new Request(base + files[2], { headers: { Range: 'bytes=2-4' } }) });
  assert.equal(piece.status, 206);
  assert.equal(piece.headers.get('Content-Range'), 'bytes 2-4/6');
  assert.equal(await piece.text(), 'cde');
});
