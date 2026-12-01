import assert from 'node:assert/strict';
import { test } from 'node:test';
import { crc32, deflateRawSync } from 'node:zlib';
import { exporter } from '@coderline/alphatab';
import { encodeScoreProject, loadOriginalScore, loadScoreProject, scoreBarAt, scoreBarRange } from '../src/music/score-project.ts';

const musicXml = `<?xml version="1.0" encoding="UTF-8"?>
<score-partwise version="4.0">
  <work><work-title>Original import exercise</work-title></work>
  <part-list><score-part id="P1"><part-name>Acoustic Guitar</part-name></score-part></part-list>
  <part id="P1"><measure number="1">
    <attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time>
    <clef><sign>G</sign><line>2</line></clef></attributes>
    <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration><type>quarter</type></note>
    <note><rest/><duration>12</duration><type>half</type><dot/></note>
  </measure></part>
</score-partwise>`;

function zippedMusicXml() {
  const entries = [
    ['META-INF/container.xml', '<?xml version="1.0"?><container><rootfiles><rootfile full-path="score.musicxml" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>'],
    ['score.musicxml', musicXml],
  ];
  const files = [];
  const catalog = [];
  let offset = 0;
  for (const [filename, contents] of entries) {
    const path = Buffer.from(filename);
    const raw = Buffer.from(contents);
    const compressed = deflateRawSync(raw);
    const signature = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(signature, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(path.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(signature, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(path.length, 28);
    central.writeUInt32LE(offset, 42);
    files.push(local, path, compressed);
    catalog.push(central, path);
    offset += local.length + path.length + compressed.length;
  }
  const directory = Buffer.concat(catalog);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...files, directory, end]);
}

test('original guitar and bass project retains tunings, all six bars and dotted values on reopen', () => {
  const original = loadOriginalScore();
  const text = encodeScoreProject(original);
  const restored = loadScoreProject('original.ga-score.json', new TextEncoder().encode(text));
  const information = (score) => score.tracks.map((track) => [track.name, track.staves[0].tuning,
    track.staves[0].bars.map((bar) => bar.voices[0].beats.map((beat) => [beat.duration, beat.dots, beat.notes.map((note) => [note.string, note.fret])]))]);
  assert.equal(restored.title, 'Amber Steps');
  assert.equal(restored.tracks.length, 2);
  assert.equal(restored.masterBars.length, 6);
  assert.deepEqual(restored.tracks[0].staves[0].tuning, [64, 59, 55, 50, 45, 38]);
  assert.equal(restored.tracks[0].staves[0].bars[2].voices[0].beats[0].duration, 2);
  assert.equal(restored.tracks[0].staves[0].bars[3].voices[0].beats[0].dots, 1);
  assert.deepEqual(information(restored), information(original));
});

test('loads original raw MusicXML, compressed MusicXML and Guitar Pro examples through the project adapter', () => {
  for (const [name, data] of [['exercise.musicxml', new TextEncoder().encode(musicXml)], ['exercise.mxl', zippedMusicXml()]]) {
    const score = loadScoreProject(name, data);
    assert.equal(score.tracks.length, 1);
    assert.equal(score.masterBars.length, 1);
    const beats = score.tracks[0].staves[0].bars[0].voices[0].beats;
    assert.equal(beats[0].notes[0].realValue, 60);
    assert.equal(beats[1].dots, 1);
  }
  const guitarPro = new exporter.Gp7Exporter().export(loadOriginalScore());
  const imported = loadScoreProject('exercise.gp', guitarPro);
  assert.equal(imported.tracks.length, 2);
  assert.equal(imported.tracks[0].staves[0].tuning.at(-1), 38);
  assert.throws(() => loadScoreProject('invalid.json', new TextEncoder().encode('{}')));
  assert.throws(() => loadScoreProject('wrong.txt', new TextEncoder().encode(musicXml)));
});

test('bar ranges include the full last bar and respect playback order', () => {
  const bars = [0, 1, 2, 3, 1, 2, 3, 4].map((index, time) => ({
    start: 3840 * time, end: 3840 * (time + 1), masterBar: { index },
  }));
  assert.deepEqual(scoreBarRange(bars, 2, 4), { startTick: 3840, endTick: 15360 });
  assert.equal(scoreBarAt(bars, 15360), 2);
  assert.equal(scoreBarAt(bars, 15359), 4);
  assert.equal(scoreBarRange(bars, 3, 6), undefined);
});
