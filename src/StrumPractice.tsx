import { useEffect, useMemo, useRef, useState } from 'react';
import type { Locale } from './locale';
import { parseChordSymbol } from './music/chord-symbol';
import { findChordVoicings } from './music/chord-voicings';
import { instruments } from './music/fretboard';
import { createStrumAudio, type StrumCursor, type StrumPosition } from './music/strum-audio';
import { blankStrumBar, initialStrum, remapStrumBar, strumDivisions, type StrumBar, type StrumDivision, type StrumStroke } from './music/strum-pattern';
import './strum-practice.css';

const copy = {
  en: {
    chord: 'Chord', tempo: 'Tempo', meter: 'Beats per bar', subdivision: 'Subdivision', count: 'Count-in',
    start: 'Start', pause: 'Pause', resume: 'Resume', stop: 'Stop', ready: 'Ready', loading: 'Loading audio',
    bar: 'Bar', beat: 'Beat', round: 'Round', rhythm: 'Rhythm grid', sounds: 'Audio', click: 'Click', demo: 'Guitar',
    tool: 'Edit action', accent: 'Accent', unaccent: 'Remove accent', first: 'Loop start', last: 'Loop end',
    add: 'Add bar', copy: 'Duplicate last bar', remove: 'Remove last bar', reset: 'Reset rhythm',
    invalid: 'Enter a playable guitar chord.', error: 'Audio did not start. Try again.',
    division: { quarter: 'Quarter notes', eighth: 'Straight eighths', sixteenth: 'Sixteenths', triplet: 'Triplets', swing: 'Swing eighths' },
    stroke: { down: 'Downstroke', up: 'Upstroke', mute: 'Muted stroke', rest: 'Rest' },
  },
  'zh-CN': {
    chord: '和弦', tempo: '速度', meter: '每小节拍数', subdivision: '细分', count: '预备拍',
    start: '开始', pause: '暂停', resume: '继续', stop: '停止', ready: '就绪', loading: '正在加载音色',
    bar: '小节', beat: '拍', round: '轮次', rhythm: '节奏网格', sounds: '声音', click: '节拍声', demo: '吉他示范',
    tool: '编辑动作', accent: '重音', unaccent: '取消重音', first: '循环起始', last: '循环结束',
    add: '添加小节', copy: '复制末小节', remove: '删除末小节', reset: '重置节奏',
    invalid: '请输入可弹奏的吉他和弦。', error: '音频启动失败，请重试。',
    division: { quarter: '四分音符', eighth: '直八', sixteenth: '十六分音符', triplet: '三连音', swing: '摇摆八分' },
    stroke: { down: '下扫', up: '上扫', mute: '闷音', rest: '休止' },
  },
} as const;

const strokes = { down: '↓', up: '↑', mute: '×', rest: '·' };
const strokeNames = Object.keys(strokes) as StrumStroke[];
const divisions = Object.keys(strumDivisions) as StrumDivision[];
type Tool = StrumStroke | 'accent';
type Playback = 'ready' | 'loading' | 'playing' | 'paused';
const defaultChord = () => parseChordSymbol(new URLSearchParams(window.location.search).get('chord') ?? '')?.name ?? 'G';

export function StrumPractice({ locale, title, siteRoot }: { locale: Locale; title: string; siteRoot: string }) {
  const c = copy[locale];
  const [bars, setBars] = useState<StrumBar[]>(() => [initialStrum()]);
  const [division, setDivision] = useState<StrumDivision>('eighth');
  const [meter, setMeter] = useState(4);
  const [bpm, setBpm] = useState(76);
  const [countIn, setCountIn] = useState(4);
  const [range, setRange] = useState({ first: 0, last: 0 });
  const [chordText, setChordText] = useState(defaultChord);
  const [tool, setTool] = useState<Tool>('down');
  const [demo, setDemo] = useState(true);
  const [click, setClick] = useState(true);
  const [stage, setStage] = useState<Playback>('ready');
  const [position, setPosition] = useState<StrumPosition>();
  const [error, setError] = useState(false);
  const cursor = useRef<StrumCursor | undefined>(undefined);
  const [audio] = useState(() => createStrumAudio(siteRoot, setPosition));
  const chord = useMemo(() => {
    const parsed = parseChordSymbol(chordText);
    if (!parsed) return;
    return findChordVoicings(parsed, { fretCount: instruments.acoustic.defaultFretCount, position: 'any', maxSpan: 4, allowBarre: true, completeOnly: false })[0];
  }, [chordText]);
  const playing = stage === 'playing' || stage === 'loading';
  const steps = strumDivisions[division].length;
  const active = position && !position.count;

  useEffect(() => () => audio.dispose(), [audio]);
  useEffect(() => audio.sound(demo, click), [audio, demo, click]);

  function stop() {
    audio.stop();
    cursor.current = undefined;
    setStage('ready');
    setPosition(undefined);
    setError(false);
  }

  async function toggle() {
    if (playing) {
      if (stage === 'playing') cursor.current = audio.pause();
      else audio.stop();
      setStage('paused');
      return;
    }
    if (!chord) return;
    setError(false);
    setStage('loading');
    try {
      if (await audio.start({ bars, division, strings: chord.pitches, meter, bpm, countIn, ...range }, cursor.current)) setStage('playing');
    } catch {
      stop();
      setError(true);
    }
  }

  function changeDivision(next: StrumDivision, beats: number) {
    stop();
    setBars(bars.map((bar) => remapStrumBar(bar, division, next, beats)));
    setDivision(next);
    setMeter(beats);
  }

  function updateCell(barIndex: number, index: number) {
    stop();
    setBars(bars.map((bar, b) => b === barIndex ? bar.map((cell, i) => {
      if (i !== index) return cell;
      if (tool === 'accent') return cell.stroke === 'rest' ? cell : { ...cell, accent: !cell.accent };
      return { stroke: tool, accent: tool !== 'rest' && cell.accent };
    }) : bar));
  }

  function append(duplicate: boolean) {
    stop();
    setBars([...bars, duplicate ? [...bars[bars.length - 1]] : blankStrumBar(meter, division)]);
    if (range.last === bars.length - 1) setRange({ ...range, last: bars.length });
  }

  function remove() {
    stop();
    const last = bars.length - 2;
    setBars(bars.slice(0, -1));
    setRange({ first: Math.min(range.first, last), last: Math.min(range.last, last) });
  }

  return <main id="main-content" className="site-width strum-page" tabIndex={-1}>
    <h1>{title}</h1>
    <section className="strum-console" aria-label={c.rhythm}>
      <div className="strum-top">
        <div className="strum-rate"><strong>{bpm}</strong><span>BPM</span>
          <small>{stage === 'loading' ? c.loading : position?.count ? `${c.count} ${position.count}/${countIn}`
            : active ? `${c.round} ${position.round} · ${c.bar} ${position.bar + 1} · ${c.beat} ${position.beat + 1}` : c.ready}</small>
        </div>
        <div className="strum-actions">
          <button type="button" className="strum-play" disabled={!chord} onClick={() => void toggle()}>{playing ? 'Ⅱ' : '▶'} <span>{playing ? c.pause : stage === 'paused' ? c.resume : c.start}</span></button>
          <button type="button" onClick={stop}>■ <span>{c.stop}</span></button>
        </div>
        <div className="strum-actions" role="group" aria-label={c.sounds}>
          <label><input type="checkbox" checked={demo} onChange={(event) => setDemo(event.target.checked)} />{c.demo}</label>
          <label><input type="checkbox" checked={click} onChange={(event) => setClick(event.target.checked)} />{c.click}</label>
        </div>
      </div>
      <div className="strum-fields">
        <label>{c.chord}<input value={chordText} maxLength={32} aria-invalid={!chord} onChange={(event) => { stop(); setChordText(event.target.value); }} /></label>
        <label>{c.tempo}<input type="range" min={35} max={220} value={bpm} onChange={(event) => { stop(); setBpm(Number(event.target.value)); }} /></label>
        <label>{c.meter}<select value={meter} onChange={(event) => changeDivision(division, Number(event.target.value))}>{[2, 3, 4].map((value) => <option key={value}>{value}</option>)}</select></label>
        <label>{c.subdivision}<select value={division} onChange={(event) => changeDivision(event.target.value as StrumDivision, meter)}>
          {divisions.map((value) => <option key={value} value={value}>{c.division[value]}</option>)}
        </select></label>
        <label>{c.count}<select value={countIn} onChange={(event) => { stop(); setCountIn(Number(event.target.value)); }}>{[0, 2, 3, 4, 8].map((value) => <option key={value}>{value}</option>)}</select></label>
      </div>
      {!chord && <p role="status">{c.invalid}</p>}
      {error && <p role="alert">{c.error}</p>}
    </section>
    <section className="strum-console strum-score" aria-label={c.rhythm}>
      <div className="strum-actions strum-palette" role="group" aria-label={c.tool}>
        {strokeNames.map((stroke) => <button key={stroke} type="button" aria-pressed={tool === stroke} onClick={() => setTool(stroke)}>
          <strong aria-hidden="true">{strokes[stroke]}</strong>{c.stroke[stroke]}
        </button>)}
        <button type="button" aria-pressed={tool === 'accent'} onClick={() => setTool('accent')}><strong aria-hidden="true">›</strong>{c.accent}</button>
      </div>
      {bars.map((bar, barIndex) => <div className="strum-bar" key={barIndex} data-loop={barIndex >= range.first && barIndex <= range.last}>
        <h2>{c.bar} {barIndex + 1}</h2>
        <div className="strum-beats">
          {Array.from({ length: meter }, (_, beat) => <div className="strum-beat" key={beat}>
            <small>{beat + 1}</small>
            <div className="strum-cells">
              {bar.slice(beat * steps, (beat + 1) * steps).map((cell, step) => {
                const isActive = active && position.bar === barIndex && position.beat === beat && position.step === step;
                return <button type="button" key={step} data-stroke={cell.stroke} data-live={!!isActive}
                  aria-label={`${c.bar} ${barIndex + 1} · ${c.beat} ${beat + 1}.${step + 1} · ${c.stroke[cell.stroke]}${cell.accent ? ` · ${c.accent}` : ''}`}
                  onClick={() => updateCell(barIndex, beat * steps + step)}>
                  {cell.accent && <i aria-hidden="true">›</i>}<span aria-hidden="true">{strokes[cell.stroke]}</span>
                </button>;
              })}
            </div>
          </div>)}
        </div>
      </div>)}
      <div className="strum-end">
        <div className="strum-fields">
          <label>{c.first}<select value={range.first} onChange={(event) => {
            const first = Number(event.target.value); stop(); setRange({ first, last: Math.max(first, range.last) });
          }}>{bars.map((_, i) => <option key={i} value={i}>{i + 1}</option>)}</select></label>
          <label>{c.last}<select value={range.last} onChange={(event) => {
            const last = Number(event.target.value); stop(); setRange({ first: Math.min(last, range.first), last });
          }}>{bars.map((_, i) => <option key={i} value={i}>{i + 1}</option>)}</select></label>
        </div>
        <div className="strum-actions">
          <button type="button" disabled={bars.length >= 8} onClick={() => append(false)}>{c.add}</button>
          <button type="button" disabled={bars.length >= 8} onClick={() => append(true)}>{c.copy}</button>
          <button type="button" disabled={bars.length === 1} onClick={remove}>{c.remove}</button>
          <button type="button" onClick={() => {
            stop(); setBars([remapStrumBar(initialStrum(), 'eighth', division, meter)]); setRange({ first: 0, last: 0 });
          }}>{c.reset}</button>
        </div>
      </div>
    </section>
  </main>;
}
