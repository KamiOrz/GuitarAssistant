import { useEffect, useMemo, useRef, useState } from 'react';
import type { Locale } from './locale';
import { arrangementDrums, arrangementGridSteps, arrangementTracks, buildArrangement, defaultArrangement, transposeArrangementText, type ArrangementInput, type ArrangementPosition, type ArrangementSection, type ArrangementTrack, type HarmonyVoice, type VoiceLeading } from './music/arrangement';
import { createArrangementAudio, renderArrangementWav, type ArrangementMix } from './music/arrangement-audio';
import { encodeArrangementMidi, readArrangementMidi } from './music/arrangement-files';
import { keyTonics } from './music/capo';
import { type Voicing } from './music/chord-voicings';
import { jamGrooves, type Drum, type JamBass } from './music/jam-track';
import { formatPitch } from './music/pitch';
import type { RhythmMeter } from './music/rhythm-drill';
import { createTheoryAudio } from './music/theory-audio';
import './arrangement-editor.css';

const text = {
  en: {
    bpm: 'Quarter-note BPM', meter: 'Time signature', play: 'Play arrangement', stop: 'Stop', first: 'Start bar', last: 'End bar', loop: 'Loop selection',
    bars: 'bars', bar: 'Bar', length: 'Length', sections: 'Sections', section: 'Section name', chords: 'Chords by bar', repeats: 'Repeats',
    fill: 'Ending drum fill', add: 'Add section', remove: 'Remove section', jazz: 'Load ii–V–I', pop: 'Load pop arrangement',
    hint: 'Separate bars with |. Use C:2 for two quarter notes and N.C. for a rest.',
    invalid: 'Check the chord names and durations in the marked sections.', noShape: 'No guitar shape in this position', key: 'Current key',
    down: 'Transpose down', up: 'Transpose up', drums: 'Drum grid', kick: 'Kick', snare: 'Snare', hat: 'Hi-hat',
    bass: 'Bass line', bassModes: { root: 'Roots', fifth: 'Root and fifth', walk: 'Walking notes' },
    harmony: 'Harmony', voices: { strum: 'Guitar strum', arp: 'Guitar arpeggio', piano: 'Piano' },
    leading: 'Voice leading', compact: 'Compact shapes', connected: 'Keep shared sounding tones', position: 'Guitar position',
    positions: { any: 'Any', open: 'Open position', upper: 'Upper neck' }, compare: 'Compare voicings', choice: 'Choose voicing', auto: 'Automatic',
    hear: 'Hear', mixer: 'Mixer', track: { drums: 'Drums', bass: 'Bass', harmony: 'Harmony', midi: 'MIDI reference' }, volume: 'Volume', mute: 'Mute', solo: 'Solo',
    files: 'Files', import: 'Open MIDI reference', useMidi: 'Use MIDI tempo and meter', removeMidi: 'Remove reference', exportMidi: 'Download MIDI',
    exportWave: 'Download WAV', mix: 'Mix', rendering: 'Rendering WAV…', audioError: 'Could not play or render the arrangement.',
    midiError: 'This MIDI file could not be read.', limit: 'WAV export supports up to six minutes.',
  },
  'zh-CN': {
    bpm: '四分拍 BPM', meter: '拍号', play: '播放伴奏', stop: '停止', first: '起始小节', last: '结束小节', loop: '循环选区',
    bars: '小节', bar: '小节', length: '长度', sections: '段落', section: '段落名', chords: '小节和弦', repeats: '重复次数',
    fill: '结尾鼓过门', add: '添加段落', remove: '删除本段', jazz: '载入二五一', pop: '载入流行示范',
    hint: '用 | 分小节。C:2 表示两个四分拍，N.C. 表示休止。',
    invalid: '请检查标出的段落和弦及时值。', noShape: '此把位找不到指法', key: '当前调',
    down: '降半音移调', up: '升半音移调', drums: '鼓点格', kick: '底鼓', snare: '军鼓', hat: '闭镲',
    bass: '贝斯低音线', bassModes: { root: '根音', fifth: '根音加五度', walk: '走动低音' },
    harmony: '和声', voices: { strum: '吉他扫弦', arp: '吉他分解', piano: '钢琴' },
    leading: '声部连接', compact: '紧凑指法', connected: '保留共同实响', position: '吉他把位',
    positions: { any: '不限', open: '开放把位', upper: '上把位' }, compare: '指法对照', choice: '指定指法', auto: '自动',
    hear: '试听', mixer: '混音', track: { drums: '鼓', bass: '贝斯', harmony: '和声', midi: 'MIDI 参考' }, volume: '音量', mute: '静音', solo: '独奏',
    files: '文件', import: '打开 MIDI 参考', useMidi: '采用 MIDI 速度和拍号', removeMidi: '移除参考轨', exportMidi: '下载 MIDI',
    exportWave: '下载 WAV', mix: '混音', rendering: '正在渲染 WAV…', audioError: '暂时无法播放或渲染伴奏。',
    midiError: '无法读取该 MIDI 文件。', limit: 'WAV 支持六分钟以内的编排。',
  },
} as const;
const meters = ['4/4', '3/4', '6/8'] as const;
const initialMix: ArrangementMix = {
  drums: { volume: .82, mute: false }, bass: { volume: .83, mute: false }, harmony: { volume: .83, mute: false }, midi: { volume: .8, mute: false },
};
const fretText = (voice: Voicing) => voice.shape.strings.map((note) => note?.fret ?? '×').join(' · ');

export default function ArrangementEditor({ locale, title, siteRoot }: { locale: Locale; title: string; siteRoot: string }) {
  const c = text[locale];
  const [input, setInput] = useState<ArrangementInput>(defaultArrangement);
  const [sectionIndex, setSectionIndex] = useState(0);
  const [tempoDraft, setTempoDraft] = useState('92');
  const [position, setPosition] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loop, setLoop] = useState(false);
  const [first, setFirst] = useState(1);
  const [last, setLast] = useState<number>();
  const [mix, setMix] = useState(initialMix);
  const [solo, setSolo] = useState<ArrangementTrack>();
  const [key, setKey] = useState('G');
  const [compareChord, setCompareChord] = useState('');
  const [stem, setStem] = useState<ArrangementTrack | 'mix'>('mix');
  const [status, setStatus] = useState<'audioError' | 'midiError' | 'limit'>();
  const [rendering, setRendering] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const fileRevision = useRef(0);
  const available = useRef(true);
  const [audio] = useState(() => createArrangementAudio(siteRoot, setPosition, () => setPlaying(false)));
  const [preview] = useState(() => createTheoryAudio(siteRoot));

  const timeline = useMemo(() => buildArrangement(input), [input]);
  const count = timeline.length / timeline.meter.length;
  const totalSeconds = timeline.length * 60 / input.bpm / 12;
  const rangeLast = Math.min(count, last ?? count);
  const rangeFirst = Math.min(rangeLast, first);
  const currentBar = position === null ? undefined : Math.floor(position / timeline.meter.length);
  const step = position === null ? undefined : Math.floor(position % timeline.meter.length / 3);
  const selected = Math.min(sectionIndex, input.sections.length - 1);
  const current = input.sections[selected];
  const barOptions = Array.from({ length: count }, (_, index) => index + 1);
  const choices = [...timeline.candidates.keys()];
  const selectedChord = timeline.candidates.has(compareChord) ? compareChord : choices[0] ?? '';
  const voicings = timeline.candidates.get(selectedChord);
  const tracks = arrangementTracks.filter((item) => item !== 'midi' || input.midi);
  const enabled = timeline.invalid.length === 0 && count > 0;
  const fileName = 'Guitar Assistant arrangement';

  useEffect(() => {
    available.current = true;
    return () => {
      available.current = false;
      fileRevision.current++;
      audio.dispose();
      preview.dispose();
    };
  }, [audio, preview]);
  useEffect(() => audio.mix(mix, solo), [audio, mix, solo]);
  useEffect(() => setTempoDraft(String(input.bpm)), [input.bpm]);

  function stop() {
    audio.stop();
    preview.stop();
    setPlaying(false);
  }
  function update(next: Partial<ArrangementInput>) {
    stop();
    setStatus(undefined);
    setInput((current) => ({ ...current, ...next }));
  }
  function patchSection(index: number, patch: Partial<ArrangementSection>) {
    update({ sections: input.sections.map((item, i) => i === index ? { ...item, ...patch } : item) });
  }
  function setDrum(voice: Drum, hit: number) {
    const values = current.grid[voice];
    patchSection(selected, { grid: { ...current.grid, [voice]: values.includes(hit) ? values.filter((item) => item !== hit) : [...values, hit] } });
  }
  function transpose(shift: number) {
    const currentKey = { tonic: key, mode: 'major' as const };
    const parts = input.sections.map((item) => ({ item, next: transposeArrangementText(item.body, currentKey, shift) }));
    setKey(parts[0].next.target.tonic);
    update({ voicings: {}, sections: parts.map(({ item, next }) => ({ ...item, body: next.body })) });
  }
  function play() {
    if (playing) { stop(); return; }
    if (!enabled) return;
    preview.stop();
    setStatus(undefined);
    setPlaying(true);
    void audio.play(timeline, input.bpm, (rangeFirst - 1) * timeline.meter.length, rangeLast * timeline.meter.length, loop, mix, solo)
      .catch(() => { stop(); setStatus('audioError'); });
  }
  function selectSolo(track: ArrangementTrack) {
    if (mix[track].mute) setMix((value) => ({ ...value, [track]: { ...value[track], mute: false } }));
    setSolo(solo === track ? undefined : track);
  }
  function audition(voice: Voicing) {
    stop();
    const notes = voice.pitches.flatMap((pitch) => pitch ? [pitch] : []);
    void preview.play(notes.map((pitch, index) => ({ pitch, delay: index * 18 })), 'acoustic', 680, () => {}, () => setStatus('audioError'));
  }
  async function importMidi(candidate?: File) {
    if (!candidate) return;
    const revision = ++fileRevision.current;
    try {
      if (candidate.size <= 0 || candidate.size > 8 * 1024 * 1024) throw new Error('Invalid size');
      const imported = readArrangementMidi(candidate.name, new Uint8Array(await candidate.arrayBuffer()));
      if (revision === fileRevision.current) update({ midi: imported });
    } catch {
      if (revision === fileRevision.current) setStatus('midiError');
    }
  }
  function save(buffer: BlobPart, name: string, mimeType: string) {
    const blob = URL.createObjectURL(new Blob([buffer], { type: mimeType }));
    const link = document.createElement('a');
    link.href = blob;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(blob), 1000);
  }
  async function exportWave() {
    if (rendering) return;
    if (totalSeconds > 360) { setStatus('limit'); return; }
    setRendering(true);
    setStatus(undefined);
    try {
      const target = stem === 'mix' ? solo : stem;
      const levels = stem === 'mix' ? mix : { ...mix, [stem]: { ...mix[stem], mute: false } };
      const wav = await renderArrangementWav(siteRoot, timeline, input.bpm, levels, target);
      if (available.current) save(wav, `${fileName}${stem === 'mix' ? '' : ' - ' + stem}.wav`, 'audio/wav');
    } catch {
      if (available.current) setStatus('audioError');
    } finally {
      if (available.current) setRendering(false);
    }
  }
  function reset(jazz: boolean) {
    fileRevision.current++;
    setSectionIndex(0); setCompareChord(''); setFirst(1); setLast(undefined); setKey(jazz ? 'C' : 'G');
    setSolo(undefined); setStem('mix');
    const next = { ...defaultArrangement(), midi: undefined };
    update(jazz ? { ...next, sections: [
      { name: 'A', body: 'Dm7 | G7 | Cmaj7', repeats: 2, fill: false, grid: jamGrooves.jazz.drums },
      { name: 'B', body: 'Fmaj7 | Dm7 G7 | Cmaj7', repeats: 1, fill: true, grid: jamGrooves.jazz.drums },
    ] } : next);
  }
  function sectionLabels(index: number, label: string) {
    return `${label} ${index + 1}`;
  }

  return <main className="site-width arrangement-page" id="main-content" tabIndex={-1}>
    <h1>{title}</h1>
    <section className="note-panel arrangement-transport">
      <div className="arrangement-controls">
        <button className="arrangement-main" disabled={!enabled && !playing} onClick={play}>{playing ? c.stop : c.play}</button>
        <label>{c.bpm}<input type="number" min={40} max={200} value={tempoDraft} onChange={(event) => setTempoDraft(event.target.value)}
          onBlur={(event) => {
            const value = event.target.valueAsNumber;
            const bpm = Number.isFinite(value) ? Math.min(200, Math.max(40, Math.round(value))) : input.bpm;
            setTempoDraft(String(bpm));
            if (bpm !== input.bpm) update({ bpm });
          }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
        <label>{c.meter}<select value={input.meter} onChange={(event) => update({ meter: event.target.value as RhythmMeter })}>
          {meters.map((item) => <option key={item}>{item}</option>)}</select></label>
        <label>{c.first}<select value={rangeFirst} onChange={(event) => { stop(); setFirst(Number(event.target.value)); }}>
          {barOptions.filter((value) => value <= rangeLast).map((value) => <option key={value}>{value}</option>)}</select></label>
        <label>{c.last}<select value={rangeLast} onChange={(event) => { stop(); setLast(Number(event.target.value)); }}>
          {barOptions.filter((value) => value >= rangeFirst).map((value) => <option key={value}>{value}</option>)}</select></label>
        <label className="arrangement-check"><input type="checkbox" checked={loop} onChange={(event) => { stop(); setLoop(event.target.checked); }} />{c.loop}</label>
      </div>
      <div className="arrangement-readouts"><strong>{count} {c.bars}</strong><span>{c.length} · {totalSeconds.toFixed(2)} s</span>
        {currentBar !== undefined && <b>{c.bar} {currentBar + 1}/{count}</b>}</div>
      <div className="arrangement-timeline" tabIndex={0}>{barOptions.map((number) => {
        const bar = timeline.bars[number - 1];
        return <button key={number} data-active={currentBar === number - 1} onClick={() => { stop(); setFirst(number); if (rangeLast < number) setLast(undefined); }}>
          <small>{number} · {bar?.name ?? c.track.midi}</small><strong>{bar?.chords.map(({ symbol }) => symbol).join(' · ') ?? '—'}</strong>
        </button>;
      })}</div>
    </section>
    <section className="note-panel">
      <div className="note-head"><h2>{c.sections}</h2><div className="arrangement-controls">
        <button onClick={() => reset(false)}>{c.pop}</button><button onClick={() => reset(true)}>{c.jazz}</button>
        <button disabled={input.sections.length >= 8} onClick={() => {
          update({ sections: [...input.sections, { name: String.fromCharCode(65 + input.sections.length), body: 'C | G', repeats: 1, fill: false, grid: jamGrooves.pop.drums }] });
          setSectionIndex(input.sections.length);
        }}>{c.add}</button>
      </div></div>
      <div className="arrangement-controls">
        <label>{c.key}<select value={key} onChange={(event) => setKey(event.target.value)}>{keyTonics.map((item) => <option key={item}>{item}</option>)}</select></label>
        <button onClick={() => transpose(-1)}>{c.down}</button><button onClick={() => transpose(1)}>{c.up}</button>
      </div>
      <small>{c.hint}</small>
      <div className="arrangement-sections">{input.sections.map((item, index) => <article key={index} data-invalid={timeline.invalid.includes(index)} data-selected={selected === index}>
        <div className="arrangement-controls">
          <label>{sectionLabels(index, c.section)}<input value={item.name} maxLength={26} onChange={(event) => patchSection(index, { name: event.target.value })} /></label>
          <label>{sectionLabels(index, c.repeats)}<select value={item.repeats} onChange={(event) => patchSection(index, { repeats: Number(event.target.value) })}>
            {[1, 2, 3, 4, 6, 8].map((value) => <option key={value}>{value}</option>)}</select></label>
          <label className="arrangement-check"><input type="checkbox" checked={item.fill} onChange={(event) => patchSection(index, { fill: event.target.checked })} />{c.fill}</label>
        </div>
        <label>{sectionLabels(index, c.chords)}<textarea value={item.body} maxLength={2000} spellCheck={false}
          onChange={(event) => patchSection(index, { body: event.target.value })} /></label>
        <div className="arrangement-controls">
          <button aria-pressed={selected === index} onClick={() => setSectionIndex(index)}>{c.drums} · {item.name}</button>
          <button disabled={input.sections.length < 2} onClick={() => update({ sections: input.sections.filter((_, i) => i !== index) })}>{c.remove}</button>
        </div>
      </article>)}</div>
      {timeline.invalid.length > 0 && <p role="alert">{c.invalid}</p>}
    </section>
    <section className="note-panel">
      <h2>{c.drums} · {current.name}</h2>
      <div className="arrangement-grid" tabIndex={0} aria-label={c.drums} role="region"><table><tbody>
        {arrangementDrums.map((drum) => <tr key={drum}><th scope="row">{c[drum]}</th>
          {Array.from({ length: arrangementGridSteps(input.meter) }, (_, i) => <td key={i}><button
            aria-label={`${c[drum]} ${i + 1}`} aria-pressed={current.grid[drum].includes(i)}
            data-active={step === i && currentBar !== undefined && timeline.bars[currentBar]?.section === selected}
            onClick={() => setDrum(drum, i)}>{i + 1}</button></td>)}</tr>)}
      </tbody></table></div>
      <div className="arrangement-controls">
        <label>{c.harmony}<select value={input.harmony} onChange={(event) => update({ harmony: event.target.value as HarmonyVoice })}>
          {(['strum', 'arp', 'piano'] as const).map((value) => <option key={value} value={value}>{c.voices[value]}</option>)}</select></label>
        <label>{c.bass}<select value={input.bass} onChange={(event) => update({ bass: event.target.value as JamBass })}>
          {(['root', 'fifth', 'walk'] as const).map((value) => <option key={value} value={value}>{c.bassModes[value]}</option>)}</select></label>
        <label>{c.leading}<select value={input.leading} onChange={(event) => update({ leading: event.target.value as VoiceLeading })}>
          <option value="compact">{c.compact}</option><option value="connected">{c.connected}</option></select></label>
        <label>{c.position}<select value={input.position} onChange={(event) => update({ position: event.target.value as ArrangementPosition, voicings: {} })}>
          {(['any', 'open', 'upper'] as const).map((value) => <option key={value} value={value}>{c.positions[value]}</option>)}</select></label>
      </div>
      {timeline.missing.length > 0 && <p>{c.noShape} · {timeline.missing.join(' · ')}</p>}
      {voicings && <div className="arrangement-controls">
        <label>{c.compare}<select value={selectedChord} onChange={(event) => setCompareChord(event.target.value)}>
          {choices.map((value) => <option key={value}>{value}</option>)}</select></label>
        {([['compact', voicings.compact], ['connected', voicings.connected]] as const).map(([variant, voice]) => voice && <div key={variant} className="arrangement-voice">
          <small>{c[variant]}</small><strong>{fretText(voice)}</strong><small>{voice.pitches.filter(Boolean).map((pitch) => formatPitch(pitch!)).join(' · ')}</small>
          <button onClick={() => audition(voice)}>{c.hear} · {c[variant]}</button>
        </div>)}
        {voicings.options.length > 0 && <label>{c.choice}<select value={input.voicings[selectedChord] ?? ''} onChange={(event) => update({
          voicings: { ...input.voicings, [selectedChord]: event.target.value },
        })}><option value="">{c.auto}</option>{voicings.options.map((value) => <option key={value.key} value={value.key}>{fretText(value)}</option>)}</select></label>}
      </div>}
    </section>

    <section className="note-panel">
      <h2>{c.mixer}</h2>
      <div className="arrangement-mixer">{tracks.map((track) => <article key={track} data-solo={solo === track}>
        <strong>{c.track[track]}</strong>
        <label>{c.volume} · {Math.round(mix[track].volume * 100)}%<input type="range" min={0} max={1} step={.01} value={mix[track].volume}
          aria-label={`${c.volume} ${c.track[track]}`} onChange={(event) => {
            const volume = Number(event.target.value);
            setMix((value) => ({ ...value, [track]: { ...value[track], volume } }));
          }} /></label>
        <div className="arrangement-controls">
          <button aria-label={`${c.mute} ${c.track[track]}`} aria-pressed={mix[track].mute} onClick={() => {
            setMix((value) => ({ ...value, [track]: { ...value[track], mute: !value[track].mute } }));
            if (solo === track) setSolo(undefined);
          }}>{c.mute}</button>
          <button aria-label={`${c.solo} ${c.track[track]}`} aria-pressed={solo === track} onClick={() => selectSolo(track)}>{c.solo}</button>
        </div>
      </article>)}</div>
    </section>
    <section className="note-panel">
      <h2>{c.files}</h2>
      <div className="arrangement-controls">
        <input hidden type="file" accept=".mid,.midi,audio/midi" ref={file} onChange={(event) => {
          const candidate = event.target.files?.[0]; event.target.value = ''; void importMidi(candidate);
        }} />
        <button onClick={() => file.current?.click()}>{c.import}</button>
        {input.midi && <>
          <strong>{input.midi.name} · {input.midi.bpm} BPM {input.midi.meter}</strong>
          <button onClick={() => update({ bpm: Math.min(200, Math.max(40, input.midi!.bpm)), meter: input.midi!.meter ?? input.meter })}>{c.useMidi}</button>
          <button onClick={() => { fileRevision.current++; if (solo === 'midi') setSolo(undefined); if (stem === 'midi') setStem('mix'); update({ midi: undefined }); }}>{c.removeMidi}</button>
        </>}
        <button disabled={!enabled} onClick={() => save(encodeArrangementMidi(timeline, input.bpm, input.meter), fileName + '.mid', 'audio/midi')}>{c.exportMidi}</button>
        <select aria-label={c.exportWave} value={stem} onChange={(event) => setStem(event.target.value as typeof stem)}>
          <option value="mix">{c.mix}</option>{tracks.map((track) => <option key={track} value={track}>{c.track[track]}</option>)}</select>
        <button className="arrangement-main" disabled={!enabled || rendering} onClick={() => void exportWave()}>{rendering ? c.rendering : c.exportWave}</button>
      </div>
      {status && <p role="alert">{c[status]}</p>}
    </section>
  </main>;
}
