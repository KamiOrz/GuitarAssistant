import { mdiPlay, mdiPause, mdiStop } from '@mdi/js';
import { Icon } from '@mdi/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChordDiagram } from './ChordLibrary';
import type { Locale } from './locale';
import type { Meter } from './music/beat-clock';
import { practiceFrame, practicePreset, practicePresets, practiceTimeline, transposePractice, type PracticePreset, type PracticeSlot } from './music/chord-practice';
import { parseChordSymbol } from './music/chord-symbol';
import { findChordVoicings, type Voicing } from './music/chord-voicings';
import { instruments } from './music/fretboard';
import { keyAt, keys } from './music/key-signatures';
import { createMetronomeAudio, type MetronomeSettings } from './music/metronome-audio';
import { createNotePlayer } from './music/note-player';
import type { SpelledPitch } from './music/pitch';
import './chord-practice.css';

const labels = {
  en: {
    current: 'Current chord', next: 'Next chord', sound: 'Listen', shape: 'Voicing', measure: 'Bar', round: 'Round', ready: 'Ready',
    count: 'Count-in', paused: 'Paused', starting: 'Starting', play: 'Start', pause: 'Pause', stop: 'Stop', click: 'Click',
    setup: 'Practice settings', meter: 'Beats per bar', first: 'First bar', last: 'Last bar', tempo: 'Start BPM', cap: 'BPM limit', step: 'BPM per round',
    chords: 'Set the chords', preset: 'Preset', key: 'Major key', transpose: 'Transpose current chords', load: 'Load preset', chord: 'Chord', beats: 'Beats', down: 'Move down', up: 'Move up',
    remove: 'Remove', add: 'Add chord', difficulty: 'Voicing difficulty', any: 'Recommended', easy: 'No barre', upper: 'Higher position',
    invalid: 'Check the chord symbols before starting.', noShape: 'No voicing fits this setting.', error: 'Audio did not start. Try again.',
    review: 'How did the changes feel?', smooth: 'Smooth', slow: 'Needs practice',
    presets: { change: 'Two-chord change', pop: 'Pop · I–V–vi–IV', jazz: 'Jazz · ii–V–I', blues: '12-bar blues' },
  },
  'zh-CN': {
    current: '当前和弦', next: '下一和弦', sound: '试听', shape: '指法', measure: '小节', round: '轮次', ready: '就绪',
    count: '预备拍', paused: '已暂停', starting: '正在启动', play: '开始', pause: '暂停', stop: '停止', click: '节拍声',
    setup: '练习设置', meter: '每小节拍数', first: '起始小节', last: '结束小节', tempo: '起始 BPM', cap: 'BPM 上限', step: '每轮提速',
    chords: '编排和弦', preset: '预设', key: '大调', transpose: '整组移调', load: '载入预设', chord: '和弦', beats: '拍数', down: '下移', up: '上移',
    remove: '移除', add: '添加和弦', difficulty: '指法难度', any: '推荐指法', easy: '不含横按', upper: '高把位',
    invalid: '开始前请检查和弦符号。', noShape: '当前筛选下没有适用指法。', error: '音频启动失败，请重试。',
    review: '这轮换形感觉如何？', smooth: '顺畅', slow: '需要再练',
    presets: { change: '双和弦换形', pop: '流行 · I–V–vi–IV', jazz: '爵士 · 二五一', blues: '十二小节布鲁斯' },
  },
} as const;

type Difficulty = 'any' | 'easy' | 'upper';
type Playing = 'ready' | 'loading' | 'playing' | 'paused';
const fretCount = instruments.acoustic.defaultFretCount;
const defaultBeat: MetronomeSettings = { bpm: 60, meter: 4, subdivision: 1, voice: 'wood', accent: true };
const tempoValue = (value: number) => Math.min(220, Math.max(35, value));
const initialSlots = () => {
  const symbol = new URLSearchParams(window.location.search).get('chord');
  const parsed = symbol ? parseChordSymbol(symbol) : null;
  return parsed
    ? [{ symbol: parsed.name, beats: 4 }, { symbol: parsed.name === 'D' ? 'G' : 'D', beats: 4 }]
    : practicePreset('change', keyAt(1));
};

export function ChordPractice({ locale, title, siteRoot, href }: { locale: Locale; title: string; siteRoot: string; href: (target: string) => string }) {
  const c = labels[locale];
  const [slots, setSlots] = useState(initialSlots);
  const [preset, setPreset] = useState<PracticePreset>('change');
  const [key, setKey] = useState(1);
  const [appliedKey, setAppliedKey] = useState(1);
  const [presetApplied, setPresetApplied] = useState(!new URLSearchParams(window.location.search).has('chord'));
  const [difficulty, setDifficulty] = useState<Difficulty>('any');
  const [fingers, setFingers] = useState<Record<number, string>>({});
  const [meter, setMeter] = useState<Meter>(4);
  const [precount, setPrecount] = useState(4);
  const [range, setRange] = useState({ first: 1, last: 2 });
  const [startBpm, setStartBpm] = useState(60);
  const [capBpm, setCapBpm] = useState(100);
  const [increment, setIncrement] = useState(0);
  const [click, setClick] = useState(true);
  const [playing, setPlaying] = useState<Playing>('ready');
  const [pulse, setPulse] = useState(-1);
  const [played, setPlayed] = useState(false);
  const [rating, setRating] = useState<'smooth' | 'slow'>();
  const [error, setError] = useState(false);
  const basePulse = useRef(0);
  const timeline = useMemo(() => practiceTimeline(slots, meter), [slots, meter]);
  const settings = { meter, countIn: precount, range, startBpm, capBpm, increment };
  const plan = useRef({ timeline, settings });
  const [player] = useState(() => createNotePlayer(siteRoot));
  const [clock] = useState(() => createMetronomeAudio(defaultBeat, (position) => {
    if (position) setPulse(basePulse.current + position.pulse);
  }, (position) => {
    const { timeline: current, settings: options } = plan.current;
    const frame = practiceFrame(current, options, basePulse.current + position);
    return { ...defaultBeat, bpm: frame.bpm, meter: options.meter, downbeat: frame.atDownbeat };
  }));
  const performance = practiceFrame(timeline, settings, Math.max(0, pulse));
  const selected = useMemo(() => {
    const interpretations = new Map<string, { chord: ReturnType<typeof parseChordSymbol>; voicings: Voicing[] }>();
    return slots.map(({ symbol }) => {
      const cached = interpretations.get(symbol);
      if (cached) return cached;
      const chord = parseChordSymbol(symbol);
      const voicings = chord ? findChordVoicings(chord, {
        fretCount, position: difficulty === 'upper' ? 'upper' : 'any', maxSpan: 4,
        allowBarre: difficulty !== 'easy', completeOnly: false,
      }).slice(0, 8) : [];
      const data = { chord, voicings };
      interpretations.set(symbol, data);
      return data;
    });
  }, [slots, difficulty]);
  const invalid = selected.some(({ chord }) => !chord);

  useEffect(() => () => { clock.dispose(); player.dispose(); }, [clock, player]);
  useEffect(() => clock.setVolume(click ? 0.7 : 0), [click, clock]);

  function stop() {
    clock.stop();
    player.stop();
    basePulse.current = 0;
    setPulse(-1);
    setPlaying('ready');
    setError(false);
  }

  async function toggle() {
    if (playing === 'playing' || playing === 'loading') {
      clock.stop();
      setPlaying('paused');
      return;
    }
    if (invalid) return;
    player.stop();
    plan.current = { timeline, settings };
    basePulse.current = playing === 'paused' ? pulse + 1 : 0;
    setError(false);
    setRating(undefined);
    setPlaying('loading');
    try {
      if (await clock.start()) {
        setPlaying('playing');
        setPlayed(true);
      }
    } catch {
      stop();
      setError(true);
    }
  }

  function edit(next: PracticeSlot[], preservePreset = false) {
    stop();
    setSlots(next);
    setFingers({});
    setPresetApplied(preservePreset);
    const bars = practiceTimeline(next, meter).bars;
    setRange({ first: 1, last: bars });
  }

  function changeMeter(value: Meter) {
    stop();
    setMeter(value);
    setRange({ first: 1, last: practiceTimeline(slots, value).bars });
  }

  function updateSlot(index: number, patch: Partial<PracticeSlot>) {
    stop();
    const changed = slots.map((slot, i) => i === index ? { ...slot, ...patch } : slot);
    setSlots(changed);
    setPresetApplied(false);
    setFingers((old) => Object.fromEntries(Object.entries(old).filter(([key]) => Number(key) !== index)));
    const bars = practiceTimeline(changed, meter).bars;
    setRange(({ first, last }) => ({ first: Math.min(first, bars), last: Math.min(last, bars) }));
  }

  function move(index: number, direction: -1 | 1) {
    const moved = [...slots];
    [moved[index], moved[index + direction]] = [moved[index + direction], moved[index]];
    edit(moved);
  }

  function audition(voicing: Voicing, target: number | 'strum' | 'arpeggio') {
    const notes = typeof target === 'number' ? [voicing.pitches[target]] : voicing.pitches;
    void player.playNotes(notes.filter((note): note is SpelledPitch => note !== null), 'acoustic',
      target === 'arpeggio' ? 0.18 : 0.023).catch(() => setError(true));
  }

  function card(index: number, next: boolean) {
    const { chord, voicings } = selected[index];
    const shape = voicings.find(({ key }) => fingers[index] === key) ?? voicings[0];
    return <section className="practice-chord-card" data-next={next} aria-label={next ? c.next : c.current}>
      <div className="practice-chord-head"><div><small>{next ? c.next : c.current}</small><h2>{chord?.name ?? (slots[index].symbol || '—')}</h2></div>
        {shape && <button type="button" onClick={() => audition(shape, 'strum')}><Icon path={mdiPlay} size={0.72} aria-hidden="true" />{c.sound}</button>}
      </div>
      {chord && shape ? <>
        <ChordDiagram chord={chord} voicing={shape} instrument="acoustic" fretCount={fretCount} playing={[]} locale={locale} onPlay={(target) => audition(shape, target)} />
        <label className="practice-chord-field">{c.shape}<select value={shape.key} onChange={(e) => setFingers({ ...fingers, [index]: e.target.value })}>
          {voicings.map(({ key, shape }, i) => <option key={key} value={key}>{i + 1} · {shape.strings.map((fingering) => fingering?.fret ?? '×').join(' ')}</option>)}
        </select></label>
      </> : <p>{c.noShape}</p>}
    </section>;
  }

  const status = playing === 'playing' && performance.count ? `${c.count} ${performance.count}/${precount}`
    : playing === 'paused' ? c.paused : playing === 'loading' ? c.starting : playing === 'playing' ? `${c.measure} ${performance.bar}` : c.ready;
  const running = playing === 'playing' || playing === 'loading';

  return <main className="site-width practice-chords-page" id="main-content" tabIndex={-1}>
    <h1>{title}</h1>
    <section className="practice-chord-console" aria-label={title}>
      <div className="practice-chord-meter">
        <div><small>{c.round} {performance.round} · {status}</small><strong>{performance.bpm} <span>BPM</span></strong></div>
        <ol className="practice-beats" aria-label={c.meter}>
          {Array.from({ length: performance.count ? Math.max(precount, meter) : meter }, (_, index) =>
            <li key={index} data-live={playing === 'playing' && (performance.count ? performance.count - 1 === index : performance.beat === index)}>{index + 1}</li>)}
        </ol>
        <div className="practice-chord-actions">
          <button className="practice-chord-play" type="button" disabled={invalid} onClick={() => void toggle()}>
            <Icon path={running ? mdiPause : mdiPlay} size={0.93} aria-hidden="true" />{running ? c.pause : c.play}
          </button>
          <button type="button" onClick={stop}><Icon path={mdiStop} size={0.86} aria-hidden="true" />{c.stop}</button>
        </div>
      </div>
      <div className="practice-cards">{card(performance.slot, false)}{card(performance.next, true)}</div>
      <ol className="practice-chord-roadmap">
        {slots.map((slot, index) => <li key={index} data-active={performance.slot === index}>{slot.symbol || '—'}<small>{slot.beats}</small></li>)}
      </ol>
      {!invalid && <a href={href(`strum-practice/?${new URLSearchParams({ chord: slots[performance.slot].symbol })}`)}>
        {locale === 'zh-CN' ? '用这个和弦练扫弦' : 'Practice strumming this chord'} ↗
      </a>}
      {invalid && <p role="status">{c.invalid}</p>}
      {error && <p role="alert">{c.error}</p>}
      {played && !running && <div className="practice-chord-actions">
        <span>{c.review}</span>
        <button type="button" aria-pressed={rating === 'smooth'} onClick={() => setRating('smooth')}>{c.smooth}</button>
        <button type="button" aria-pressed={rating === 'slow'} onClick={() => setRating('slow')}>{c.slow}</button>
      </div>}
    </section>
    <details className="practice-chord-panel" open>
      <summary>{c.setup}</summary>
      <div className="practice-chord-fields">
        <label className="practice-chord-field">{c.meter}<select value={meter} onChange={(e) => changeMeter(Number(e.target.value) as Meter)}>
          {[2, 3, 4].map((beats) => <option key={beats}>{beats}</option>)}
        </select></label>
        <label className="practice-chord-field">{c.count}<select value={precount} onChange={(e) => { stop(); setPrecount(Number(e.target.value)); }}>
          {Array.from({ length: 9 }, (_, count) => <option key={count}>{count}</option>)}
        </select></label>
        <label className="practice-chord-field">{c.first}<select value={range.first} onChange={(e) => {
          stop(); const first = Number(e.target.value); setRange({ first, last: Math.max(range.last, first) });
        }}>{Array.from({ length: timeline.bars }, (_, index) => <option key={index}>{index + 1}</option>)}</select></label>
        <label className="practice-chord-field">{c.last}<select value={range.last} onChange={(e) => {
          stop(); const last = Number(e.target.value); setRange({ first: Math.min(range.first, last), last });
        }}>{Array.from({ length: timeline.bars }, (_, index) => <option key={index}>{index + 1}</option>)}</select></label>
        <label className="practice-chord-field">{c.tempo}<input key={startBpm} type="number" min={35} max={220} defaultValue={startBpm} onBlur={(e) => {
          const value = tempoValue(Math.round(e.target.valueAsNumber || startBpm));
          if (value !== startBpm) { stop(); setStartBpm(value); setCapBpm(Math.max(capBpm, value)); }
          e.target.value = String(value);
        }} /></label>
        <label className="practice-chord-field">{c.cap}<input key={capBpm} type="number" min={startBpm} max={220} defaultValue={capBpm} onBlur={(e) => {
          const value = Math.max(startBpm, tempoValue(Math.round(e.target.valueAsNumber || capBpm)));
          if (value !== capBpm) { stop(); setCapBpm(value); }
          e.target.value = String(value);
        }} /></label>
        <label className="practice-chord-field">{c.step}<input key={increment} type="number" min={0} max={40} defaultValue={increment} onBlur={(e) => {
          const value = Math.min(40, Math.max(0, Math.round(e.target.valueAsNumber || 0)));
          if (value !== increment) { stop(); setIncrement(value); }
          e.target.value = String(value);
        }} /></label>
        <label className="practice-chord-field">{c.difficulty}<select value={difficulty} onChange={(e) => { stop(); setFingers({}); setDifficulty(e.target.value as Difficulty); }}>
          {(['any', 'easy', 'upper'] as const).map((value) => <option key={value} value={value}>{c[value]}</option>)}
        </select></label>
        <label className="practice-click"><input type="checkbox" checked={click} onChange={(e) => setClick(e.target.checked)} />{c.click}</label>
      </div>
    </details>
    <details className="practice-chord-panel">
      <summary>{c.chords}</summary>
      <div className="practice-chord-fields">
        <label className="practice-chord-field">{c.preset}<select value={preset} onChange={(e) => setPreset(e.target.value as PracticePreset)}>
          {practicePresets.map((value) => <option key={value} value={value}>{c.presets[value]}</option>)}
        </select></label>
        <label className="practice-chord-field">{c.key}<select value={key} onChange={(e) => {
          const value = Number(e.target.value); setKey(value);
          if (presetApplied) { edit(practicePreset(preset, keyAt(value)), true); setAppliedKey(value); }
        }}>{keys.map((value) => <option key={value.fifths} value={value.fifths}>{value.major}</option>)}</select></label>
        <button type="button" onClick={() => { edit(practicePreset(preset, keyAt(key)), true); setAppliedKey(key); }}>{c.load}</button>
        {!presetApplied && <button type="button" disabled={invalid || appliedKey === key} onClick={() => {
          edit(transposePractice(slots, keyAt(appliedKey), keyAt(key))); setAppliedKey(key);
        }}>{c.transpose} · {keyAt(appliedKey).major} → {keyAt(key).major}</button>}
      </div>
      <ol className="practice-chord-editor">
        {slots.map((slot, index) => <li key={index}>
          <label className="practice-chord-field">{c.chord} {index + 1}<input value={slot.symbol} maxLength={32}
            onChange={(e) => updateSlot(index, { symbol: e.target.value })} aria-invalid={!selected[index].chord} /></label>
          <label className="practice-chord-field">{c.beats}<select value={slot.beats} onChange={(e) => updateSlot(index, { beats: Number(e.target.value) })}>
            {Array.from({ length: 16 }, (_, beat) => <option key={beat}>{beat + 1}</option>)}
          </select></label>
          <div className="practice-chord-actions">
            <button type="button" disabled={index === 0} onClick={() => move(index, -1)} aria-label={`${c.up} ${index + 1}`}>↑</button>
            <button type="button" disabled={index === slots.length - 1} onClick={() => move(index, 1)} aria-label={`${c.down} ${index + 1}`}>↓</button>
            <button type="button" disabled={slots.length <= 2} onClick={() => edit(slots.filter((_, i) => i !== index))} aria-label={`${c.remove} ${index + 1}`}>×</button>
          </div>
        </li>)}
      </ol>
      <button type="button" disabled={slots.length >= 24} onClick={() => edit([...slots, { symbol: 'C', beats: meter }])}>{c.add}</button>
    </details>
  </main>;
}
