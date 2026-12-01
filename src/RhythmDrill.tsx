import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { DrillFrame } from './DrillFrame';
import type { Locale } from './locale';
import { createRhythmDrillAudio, type RhythmAudioEvent } from './music/rhythm-drill-audio';
import { matchRhythmTaps, rhythmDifferences, rhythmLatency, rhythmMeters, rhythmOnsets, rhythmQuestion, rhythmTicks, rhythmValues, type RhythmMeter, type RhythmValue } from './music/rhythm-drill';
import './rhythm-drill.css';

type Mode = 'read' | 'fill' | 'dictation' | 'tap';
type Capture = { kind: 'tap' | 'calibrate'; start: number; end: number; expected: number[]; taps: number[] };
type TapResult = ReturnType<typeof matchRhythmTaps>;

const labels = {
  en: {
    mode: 'Exercise', read: 'Read duration', fill: 'Complete a bar', dictation: 'Rhythm dictation', tap: 'Tap the rhythm', meter: 'Time signature',
    tempo: 'BPM', cues: 'Beat cue', on: 'On', off: 'Off', calibrate: 'Calibrate taps', stop: 'Stop', play: 'Hear pattern', tapStart: 'Start count-in',
    tapKey: 'Tap / Space', count: 'Get ready', tapping: 'Tap the notes', listen: 'Listen', early: 'early', late: 'late', onTime: 'on time',
    missing: 'Missed', extra: 'Extra taps', timing: 'Tap timing', elapsed: 'ms', notCalibrated: 'Tap at least three clicks to calibrate.',
    calibrated: 'Calibration offset', question: 'Pattern', answer: 'Your answer',
    chooseLength: 'How long is the highlighted symbol?', add: 'Add notes or rests in order.', dictationTask: 'Listen, then enter the notes and rests in order.',
    tapTask: 'Tap once at each note onset. Leave rests silent.', incomplete: 'Time left', excess: 'Over by', filled: 'Bar complete', reference: 'Reference',
    undo: 'Undo last', clear: 'Clear', right: 'Correct', wrong: 'Check your answer', unit: 'quarter-note beats', compoundUnit: 'eighth notes',
    compoundBeat: 'The main beat is a dotted quarter in 6/8.', audioError: 'Could not start audio.',
    rhythms: {
      half: 'Half note', quarter: 'Quarter note', dottedQuarter: 'Dotted quarter', dottedEighth: 'Dotted eighth', eighth: 'Eighth note', sixteenth: 'Sixteenth note',
      halfRest: 'Half rest', quarterRest: 'Quarter rest', eighthRest: 'Eighth rest', sixteenthRest: 'Sixteenth rest',
    },
  },
  'zh-CN': {
    mode: '题型', read: '读时值', fill: '补小节', dictation: '节奏听写', tap: '跟敲', meter: '拍号',
    tempo: 'BPM', cues: '主拍提示音', on: '开', off: '关', calibrate: '校准敲击延迟', stop: '停止', play: '试听节奏', tapStart: '开始预备拍',
    tapKey: '敲击／空格', count: '准备', tapping: '开始敲击', listen: '试听中', early: '偏早', late: '偏晚', onTime: '准拍',
    missing: '漏敲', extra: '多敲', timing: '敲击时间', elapsed: '毫秒', notCalibrated: '至少跟敲三次提示声才能校准。',
    calibrated: '校准偏移', question: '节奏题', answer: '你的答案',
    chooseLength: '高亮谱符有多长？', add: '按顺序添加音符或休止。', dictationTask: '听完后按顺序填入音符和休止。',
    tapTask: '每个起音敲一次，休止时留空。', incomplete: '还缺', excess: '多了', filled: '小节已填满', reference: '参考答案',
    undo: '撤销上一个', clear: '清空', right: '答对了', wrong: '核对答案', unit: '四分拍', compoundUnit: '个八分音符',
    compoundBeat: '6/8 以附点四分音符为主拍。', audioError: '暂时无法播放音频。',
    rhythms: {
      half: '二分音符', quarter: '四分音符', dottedQuarter: '附点四分音符', dottedEighth: '附点八分音符', eighth: '八分音符', sixteenth: '十六分音符',
      halfRest: '二分休止符', quarterRest: '四分休止符', eighthRest: '八分休止符', sixteenthRest: '十六分休止符',
    },
  },
} as const;
const glyphs: Record<RhythmValue, string> = {
  half: '𝅗𝅥', quarter: '♩', dottedQuarter: '♩·', dottedEighth: '♪·', eighth: '♪', sixteenth: '𝅘𝅥𝅯',
  halfRest: '𝄼', quarterRest: '𝄽', eighthRest: '𝄾', sixteenthRest: '𝄿',
};
const modes: Mode[] = ['read', 'fill', 'dictation', 'tap'];
const values = Object.keys(rhythmValues) as RhythmValue[];
const meters = Object.keys(rhythmMeters) as RhythmMeter[];

function PulseStrip({ values, active, names, marked, missing, symbolsOnly }: {
  values: readonly RhythmValue[]; active?: number; names: Record<RhythmValue, string>; marked?: number; missing?: number; symbolsOnly?: boolean;
}) {
  let start = 0;
  return <div className="rhythm-strip">
    {values.map((value, index) => {
      const ticks = rhythmValues[value];
      const sounding = active !== undefined && active >= start && active < start + ticks;
      start += ticks;
      return <div key={index} className="rhythm-token" style={{ '--ticks': ticks } as CSSProperties}
        data-marked={index === marked} data-active={sounding}>
        <b role="img" aria-label={names[value]}>{glyphs[value]}</b>{!symbolsOnly && <small aria-hidden="true">{names[value]}</small>}
      </div>;
    })}
    {!!missing && <span className="rhythm-gap" style={{ '--ticks': missing } as CSSProperties}>…</span>}
  </div>;
}

export default function RhythmDrill({ locale, title }: { locale: Locale; title: string }) {
  const c = labels[locale];
  const [mode, setMode] = useState<Mode>('fill');
  const [meter, setMeter] = useState<RhythmMeter>('4/4');
  const [bpm, setBpm] = useState(88);
  const [cue, setCue] = useState(true);
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState({ answered: 0, correct: 0 });
  const [answer, setAnswer] = useState<RhythmValue[]>([]);
  const [length, setLength] = useState<number>();
  const [checked, setChecked] = useState<boolean>();
  const [started, setStarted] = useState<'play' | 'tap' | 'calibrate'>();
  const [active, setActive] = useState<number>();
  const [heard, setHeard] = useState(false);
  const [tapCount, setTapCount] = useState(0);
  const [taps, setTaps] = useState<TapResult>();
  const [latency, setLatency] = useState<number>();
  const [calibrationError, setCalibrationError] = useState(false);
  const [failure, setFailure] = useState(false);
  const capture = useRef<Capture | undefined>(undefined);
  const frame = useRef<number | undefined>(undefined);
  const generation = useRef(0);
  const submitted = useRef(false);
  const [audio] = useState(createRhythmDrillAudio);

  const { phrase, marked, incomplete, completion } = rhythmQuestion(meter, index);
  const measure = rhythmMeters[meter];
  const left = measure.length - rhythmTicks([...incomplete, ...answer]);
  const units = c[meter === '6/8' ? 'compoundUnit' : 'unit'];

  function stop() {
    generation.current++;
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = undefined;
    capture.current = undefined;
    audio.stop();
    setActive(undefined);
    setStarted(undefined);
  }

  useEffect(() => () => {
    generation.current++;
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    audio.dispose();
  }, [audio]);

  function hit() {
    const current = capture.current;
    if (!current) return;
    const now = performance.now();
    if (now < current.start - 140 || now > current.end + 120 || current.taps.length >= 96) return;
    current.taps.push(now);
    setTapCount(current.taps.length);
  }

  useEffect(() => {
    function handle(event: KeyboardEvent) {
      if (!capture.current || event.code !== 'Space' || event.repeat
        || (event.target instanceof Element && event.target.closest('select,input,textarea,[contenteditable]'))) return;
      event.preventDefault();
      hit();
    }
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, []);

  async function run(kind: 'play' | 'tap' | 'calibrate') {
    stop();
    setFailure(false);
    setCalibrationError(false);
    setTapCount(0);
    setStarted(kind);
    if (kind === 'tap') setTaps(undefined);
    const request = generation.current;
    const tickMs = 60000 / bpm / measure.beat;
    const countIn = measure.length;
    const exerciseLength = kind === 'calibrate' ? measure.beat * 6 : measure.length;
    const finishAt = countIn + exerciseLength;
    const tickOffsets = kind === 'calibrate' ? Array.from({ length: 6 }, (_, i) => i * measure.beat) : rhythmOnsets(phrase);
    const events: RhythmAudioEvent[] = [];
    for (let tick = 0; tick < finishAt; tick += measure.beat) {
      if (tick < countIn || kind === 'calibrate' || kind === 'tap' && cue) {
        events.push({ tick, sound: tick % measure.length === 0 ? 'accent' : 'beat' });
      }
    }
    if (kind === 'play') for (const tick of tickOffsets) events.push({ tick: countIn + tick, sound: 'phrase' });
    try {
      const start = await audio.start(events, tickMs);
      if (start === undefined || request !== generation.current) return;
      const captureStart = start + countIn * tickMs;
      const captureEnd = start + finishAt * tickMs;
      if (kind !== 'play') capture.current = {
        kind, start: captureStart, end: captureEnd, expected: tickOffsets.map((tick) => captureStart + tick * tickMs), taps: [],
      };
      const update = () => {
        if (request !== generation.current) return;
        const now = performance.now();
        if (now > captureEnd + (kind === 'play' ? 10 : 120)) {
          const recording = capture.current;
          stop();
          if (kind === 'play') setHeard(true);
          else if (recording?.kind === 'tap') setTaps(matchRhythmTaps(recording.expected, recording.taps, latency));
          else if (recording) {
            const calculated = rhythmLatency(recording.expected, recording.taps);
            if (calculated === undefined) setCalibrationError(true);
            else setLatency(calculated);
          }
          return;
        }
        setActive(Math.floor((now - captureStart) / tickMs));
        frame.current = requestAnimationFrame(update);
      };
      frame.current = requestAnimationFrame(update);
    } catch {
      if (request === generation.current) { stop(); setFailure(true); }
    }
  }

  function resetQuestion() {
    stop();
    submitted.current = false;
    setChecked(undefined);
    setAnswer([]);
    setLength(undefined);
    setTaps(undefined);
    setTapCount(0);
    setHeard(false);
    setFailure(false);
    setCalibrationError(false);
  }

  function restart() {
    resetQuestion();
    setIndex(0);
    setScore({ answered: 0, correct: 0 });
  }

  function submit() {
    if (submitted.current || started) return;
    submitted.current = true;
    const correct = mode === 'read' ? length === rhythmValues[phrase[marked]] : mode === 'fill' ? left === 0
      : mode === 'dictation' ? rhythmDifferences(phrase, answer).every(({ equal }) => equal) : Boolean(taps?.correct);
    setChecked(correct);
    setScore((current) => ({ answered: current.answered + 1, correct: current.correct + Number(correct) }));
  }

  function append(value: RhythmValue) {
    if (checked === undefined && answer.length < 24) setAnswer((current) => [...current, value]);
  }

  const feedback = checked !== undefined && <div className="drill-result" data-correct={checked} role="status">
    <strong>{checked ? c.right : c.wrong}</strong>
    {mode === 'read' && <p>{c.rhythms[phrase[marked]]} · {rhythmValues[phrase[marked]] / measure.unit} {units}</p>}
    {mode === 'fill' && <p>{c.reference} · {c.rhythms[completion]} · {rhythmValues[completion] / measure.unit} {units}</p>}
    {mode === 'dictation' && <ol className="rhythm-differences">{rhythmDifferences(phrase, answer).map(({ target, actual, equal }, i) =>
      <li key={i} data-match={equal}>{target ? c.rhythms[target] : '—'} · {actual ? c.rhythms[actual] : '—'}</li>)}</ol>}
    {mode === 'tap' && taps && <><p>{c.timing} · {c.extra} {taps.extra.length}</p>
      <ol className="rhythm-differences">{taps.marks.map(({ offset }, i) => {
        const within = offset !== undefined && Math.abs(offset) <= taps.tolerance;
        return <li key={i} data-match={within}>{offset === undefined ? c.missing
          : `${within ? c.onTime : offset < 0 ? c.early : c.late} · ${offset > 0 ? '+' : ''}${offset} ${c.elapsed}`}</li>;
      })}</ol></>}
  </div>;

  return <DrillFrame locale={locale} title={title} number={index + 1} answered={score.answered} correct={score.correct}
    feedback={feedback || undefined} canSubmit={!started && (mode === 'read' ? length !== undefined : mode === 'tap' ? !!taps : answer.length > 0)}
    onSubmit={submit} onNext={() => { resetQuestion(); setIndex((i) => i + 1); }} onReset={restart}
    controls={<>
      <label>{c.mode}<select value={mode} onChange={(event) => { restart(); setMode(event.target.value as Mode); }}>
        {modes.map((value) => <option key={value} value={value}>{c[value]}</option>)}</select></label>
      <label>{c.meter}<select value={meter} onChange={(event) => { restart(); setMeter(event.target.value as RhythmMeter); }}>
        {meters.map((value) => <option key={value}>{value}</option>)}</select></label>
      <label>{c.tempo}<select value={bpm} onChange={(event) => { stop(); setBpm(Number(event.target.value)); }}>
        {[48, 60, 72, 88, 100, 120, 144].map((value) => <option key={value}>{value}</option>)}</select></label>
      {mode === 'tap' && <label>{c.cues}<select value={cue ? 'on' : 'off'} onChange={(event) => { stop(); setCue(event.target.value === 'on'); }}>
        <option value="on">{c.on}</option><option value="off">{c.off}</option></select></label>}
    </>}>
    <section className="note-panel rhythm-question">
      <div className="note-head"><h2>{c.question} · {meter}</h2>
        <div className="drill-picks">
          {started ? <button onClick={stop}>{c.stop}</button> : <>
            {mode === 'tap' && checked === undefined && <><button className="rhythm-main" onClick={() => void run('tap')}>{c.tapStart}</button>
              <button onClick={() => void run('calibrate')}>{c.calibrate}</button></>}
            {mode !== 'fill' || checked !== undefined ? <button onClick={() => void run('play')}>{c.play}</button> : null}
          </>}
        </div>
      </div>
      {meter === '6/8' && <small>{c.compoundBeat}</small>}
      {mode === 'dictation' && !feedback ? <p>{c.dictationTask}</p> : <PulseStrip
        values={mode === 'fill' && !feedback ? incomplete : phrase}
        missing={mode === 'fill' && !feedback ? rhythmValues[completion] : undefined}
        active={started === 'tap' || started === 'play' ? active : undefined}
        marked={mode === 'read' ? marked : undefined} names={c.rhythms} symbolsOnly={mode === 'read' && checked === undefined} />}
      {started && <p className="rhythm-timer" aria-live="off">{active === undefined || active < 0
        ? `${c.count}${active !== undefined ? ' ' + Math.ceil(-active / measure.beat) : ''}`
        : started === 'play' ? c.listen : `${c.tapping} · ${tapCount}`}</p>}
      {mode === 'tap' && <>
        <p>{c.tapTask}</p>
        <div className="drill-picks"><button className="rhythm-pad" disabled={started !== 'tap' && started !== 'calibrate'} onClick={hit}>{c.tapKey}</button>
          {latency !== undefined && <span>{c.calibrated} · {latency} {c.elapsed}</span>}
        </div>
        {calibrationError && <p role="alert">{c.notCalibrated}</p>}
      </>}
      {failure && <p role="alert">{c.audioError}</p>}
      {mode === 'read' && <div className="drill-picks"><p>{c.chooseLength}</p>
        {[3, 6, 9, 12, 18, 24].map((value) => <button key={value} aria-pressed={value === length} disabled={checked !== undefined}
          onClick={() => setLength(value)}>{value / measure.unit} {units}</button>)}</div>}
      {(mode === 'fill' || mode === 'dictation') && <div className="rhythm-editor">
        <h3>{c.answer}</h3>
        {mode === 'fill' && <p aria-live="polite" className="rhythm-remainder">{left === 0 ? c.filled : `${left > 0 ? c.incomplete : c.excess} ${Math.abs(left) / measure.unit} ${units}`}</p>}
        <PulseStrip values={answer} names={c.rhythms} />
        {checked === undefined && <>
          <p>{c.add}</p>
          <div className="drill-picks rhythm-values">{values.map((value) => <button key={value} onClick={() => append(value)} disabled={answer.length >= 24 || mode === 'dictation' && !heard}>
            <b aria-hidden="true">{glyphs[value]}</b><span>{c.rhythms[value]}</span>
          </button>)}</div>
          <div className="drill-picks"><button disabled={!answer.length} onClick={() => setAnswer((current) => current.slice(0, -1))}>{c.undo}</button>
            <button disabled={!answer.length} onClick={() => setAnswer([])}>{c.clear}</button></div>
        </>}
      </div>}
    </section>
  </DrillFrame>;
}
