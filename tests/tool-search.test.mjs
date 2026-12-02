import assert from 'node:assert/strict';
import test from 'node:test';
import { searchTools } from '../src/tool-search.ts';
import { localizedHref } from '../src/locale.ts';

test('dominant aliases find a real fingering and related quiz in either language', () => {
  for (const q of ['属七', 'dominant 7', 'dom7', 'ＤＯＭ７']) {
    for (const lang of ['en', 'zh-CN']) {
      const results = searchTools(q, lang);
      assert.equal(results[0].route, 'chords/?chord=G7');
      assert.ok(results[0].label.endsWith(' · G7'));
      assert.ok(results.some(result => result.route === 'chord-drill/'));
      assert.ok(results.some(result => result.route.startsWith('glossary/?q=')));
    }
  }
});

test('concrete chord names and file formats go to the right projects with language preserved', () => {
  assert.equal(searchTools('Ｆ＃ｍ７', 'en')[0].route, 'chords/?chord=F%E2%99%AFm7');
  assert.equal(localizedHref(new URL('https://example.com/GuitarAssistant/'), './', searchTools('C/E', 'zh-CN')[0].route, 'zh-CN'),
    '/GuitarAssistant/chords/?chord=C%2FE&lang=zh-CN');
  assert.equal(searchTools('musicxml', 'zh-CN')[0].route, 'score-player/');
});

test('terms link to actual glossary entries and an unknown query has no results', () => {
  assert.match(searchTools('闷音', 'en')[0].route, /glossary\/\?q=Palm\+mute/u);
  assert.deepEqual(searchTools('  ', 'en'), []);
  assert.deepEqual(searchTools('zzyyxx', 'zh-CN'), []);
});

test('instrument search links to the classical guitar and the other current stage entries', () => {
  for (const term of ['古典吉他', 'classical guitar', 'nylon guitar', '尼龙弦吉他']) {
    assert.equal(searchTools(term, 'zh-CN')[0].route, 'instruments/?instrument=classical');
  }
  assert.equal(searchTools('virtual acoustic guitar', 'en')[0].route, 'instruments/?instrument=acoustic');
  assert.equal(searchTools('virtual bass', 'en')[0].route, 'instruments/?instrument=bass');
  for (const term of ['小提琴', 'glockenspiel', 'virtual ukulele', 'virtual xylophone']) {
    assert.ok(!searchTools(term, 'en').some(result => result.route.startsWith('instruments/')));
  }
});
