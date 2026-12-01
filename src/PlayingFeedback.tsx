import { useEffect, useMemo, useRef, useState } from 'react';
import { FretboardGrid, type FretboardMark } from './FretboardGrid';
import type { Locale } from './locale';
import { fretboardNotes, instruments, positionKey } from './music/fretboard';
import { standardTuning } from './music/guitar';
import { createOnsetTracker, feedbackPhrase, feedbackPhrases, gradePerformance, type FeedbackMode, type FeedbackPhrase, type HeardOnset } from './music/playing-feedback';
import { formatPitch, type SpelledPitch } from './music/pitch';
import { createRhythmDrillAudio } from './music/rhythm-drill-audio';
import { createTheoryAudio } from './music/theory-audio';
import { createTunerInput, type MicStatus } from './music/tuner-input';
import './playing-feedback.css';

const words = {
  en: {
    mode: 'Exercise', play: 'Play along', sing: 'Sing back', phrase: 'Phrase', bpm: 'BPM', demo: 'Hear the phrase', stopDemo: 'Stop playback',
    manual: 'Manual check', mic: 'Microphone input', enable: 'Enable microphone', release: 'Stop and release microphone', start: 'Start four-beat count-in',
    cancel: 'Cancel take', calibrating: 'Calibrating room noise', background: 'Room noise detected', ready: 'Ready for one note at a time',
    countIn: 'Get ready', take: 'Play now', singNow: 'Sing now', complete: 'Take complete', prompt: 'Play the notes in order after the count-in.',
    singPrompt: 'Sing the note names in any comfortable octave after the count-in.', board: 'Acoustic guitar fretboard', target: 'Target',
    reference: 'Hear', detected: 'Detected', tuning: 'Cents', timing: 'Approximate timing', unknown: 'Unknown', accurate: 'In pitch', different: 'Different',
    selfGood: 'Matched', selfUnsure: 'Unsure', nothing: '—', clear: 'Clear current checks', early: 'early', late: 'late', onTime: 'on time', error: 'Could not start playback.',
    statuses: { off: 'Microphone off', requesting: 'Waiting for microphone permission', listening: 'Microphone on', denied: 'Microphone access was declined',
      noDevice: 'No microphone detected', deviceError: 'Microphone is unavailable', unsupported: 'Microphone needs a supported browser on HTTPS or localhost' },
    phrases: { open: 'Open-position four notes', crossing: 'Crossing strings', minor: 'A-minor turn' },
  },
  'zh-CN': {
    mode: '练法', play: '跟弹', sing: '唱回', phrase: '短句', bpm: 'BPM', demo: '试听原句', stopDemo: '停止试听',
    manual: '手动核对', mic: '麦克风测量', enable: '开启麦克风', release: '停止并释放麦克风', start: '开始四拍预备',
    cancel: '取消本次测量', calibrating: '正在校准底噪', background: '检测到环境噪声', ready: '可以开始，每次弹一个音',
    countIn: '准备', take: '开始跟弹', singNow: '开始唱回', complete: '本次测量结束', prompt: '预备拍结束后，按顺序逐音跟弹。',
    singPrompt: '预备拍结束后逐音唱回，可以选择舒适的八度。', board: '木吉他指板', target: '目标实响',
    reference: '试听', detected: '检测音', tuning: '音分差', timing: '大致拍点', unknown: '未知', accurate: '音高到位', different: '音高有差异',
    selfGood: '对上了', selfUnsure: '不确定', nothing: '—', clear: '清空当前核对', early: '偏早', late: '偏晚', onTime: '准拍', error: '暂时无法播放音频。',
    statuses: { off: '麦克风已关闭', requesting: '等待麦克风授权', listening: '麦克风已开启', denied: '麦克风权限未获准',
      noDevice: '没有检测到麦克风', deviceError: '麦克风暂不可用', unsupported: '麦克风需要支持的浏览器及 HTTPS 或 localhost' },
    phrases: { open: '开放把位四音', crossing: '跨弦短句', minor: 'A 小调回转' },
  },
} as const;

type Manual = '' | 'good' | 'unsure';
type Capture = { at: number; end: number; events: HeardOnset[]; track: ReturnType<typeof createOnsetTracker> };
type Measurements = ReturnType<typeof gradePerformance>;
const fretCount = instruments.acoustic.defaultFretCount;
const boardPitches = new Map(fretboardNotes(standardTuning, 5, 0).map((note) => [positionKey(note), note.pitch]));

export default function PlayingFeedback({ locale, title, siteRoot }: { locale: Locale; title: string; siteRoot: string }) {
  const c = words[locale];
  const [mode, setMode] = useState<FeedbackMode>('play');
  const [phrase, setPhrase] = useState<FeedbackPhrase>('open');
  const [bpm, setBpm] = useState(72);
  const [source, setSource] = useState<'manual' | 'mic'>('manual');
  const [manual, setManual] = useState<Record<number, Manual>>({});
  const [status, setStatus] = useState<MicStatus>('off');
  const [calibrated, setCalibrated] = useState(false);
  const [noisy, setNoisy] = useState(false);
  const [measurement, setMeasurement] = useState<Measurements>();
  const [position, setPosition] = useState<number>();
  const [count, setCount] = useState<number>();
  const [attempt, setAttempt] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const events = useMemo(() => feedbackPhrase(phrase), [phrase]);
  const beat = 60000 / bpm;
  const calibrating = status === 'listening' && !calibrated;
  const noBackground = useRef({ total: 0, noisy: 0 });
  const capture = useRef<Capture | undefined>(undefined);
  const generation = useRef(0);
  const animation = useRef<number | undefined>(undefined);
  const [audio] = useState(() => createTheoryAudio(siteRoot));
  const [click] = useState(createRhythmDrillAudio);
  const [microphone] = useState(() => createTunerInput(setStatus, (reading) => {
    const current = capture.current;
    if (!current) {
      if (noBackground.current.total < 18) {
        noBackground.current.total++;
        if (reading.kind === 'tone' || reading.kind === 'unclear') noBackground.current.noisy++;
      }
      return;
    }
    const at = performance.now();
    if (at < current.at - 130 || at > current.end + 160) return;
    const onset = current.track(reading, at - current.at);
    if (onset) current.events.push(onset);
  }, true));

  function stopTime() {
    generation.current++;
    if (animation.current !== undefined) cancelAnimationFrame(animation.current);
    animation.current = undefined;
    capture.current = undefined;
    audio.stop();
    click.stop();
    setPlaying(false);
    setAttempt(false);
    setCount(undefined);
    setPosition(undefined);
  }

  function release() {
    stopTime();
    microphone.stop();
    setCalibrated(false);
  }

  useEffect(() => {
    const hide = () => release();
    window.addEventListener('pagehide', hide);
    return () => {
      window.removeEventListener('pagehide', hide);
      generation.current++;
      if (animation.current !== undefined) cancelAnimationFrame(animation.current);
      capture.current = undefined;
      microphone.dispose();
      audio.dispose();
      click.dispose();
    };
  }, [audio, microphone, click]);

  useEffect(() => {
    if (status !== 'listening') return;
    const timer = setTimeout(() => {
      setNoisy(noBackground.current.noisy >= 7);
      setCalibrated(true);
    }, 1100);
    return () => clearTimeout(timer);
  }, [status]);

  useEffect(() => {
    if (status === 'deviceError' || status === 'denied' || status === 'noDevice') {
      stopTime();
      setCalibrated(false);
    }
  }, [status]);

  function enable() {
    stopTime();
    setError(false);
    setNoisy(false);
    noBackground.current = { total: 0, noisy: 0 };
    void microphone.start();
  }

  function audition(pitches: readonly SpelledPitch[]) {
    if (attempt || calibrating) return;
    if (playing) { audio.stop(); setPlaying(false); setPosition(undefined); return; }
    setError(false);
    setPlaying(true);
    void audio.play(pitches.map((pitch, index) => ({ pitch, delay: index * beat, cue: pitches.length > 1 ? index : undefined })),
      'acoustic', beat * 0.82, () => { setPlaying(false); setPosition(undefined); },
      () => { setPlaying(false); setError(true); }, setPosition);
  }

  async function take() {
    if (status !== 'listening' || !calibrated) return;
    stopTime();
    setError(false);
    setMeasurement(undefined);
    setAttempt(true);
    setCount(4);
    const token = generation.current;
    try {
      const anchor = await click.start([0, 1, 2, 3].map((tick) => ({ tick, sound: tick === 0 ? 'accent' : 'beat' })), beat);
      if (anchor === undefined || token !== generation.current) return;
      const start = anchor + 4 * beat;
      const end = start + events.length * beat;
      capture.current = { at: start, end, events: [], track: createOnsetTracker() };
      const step = () => {
        if (token !== generation.current) return;
        const now = performance.now();
        if (now > end + 160) {
          const samples = capture.current?.events ?? [];
          release();
          setMeasurement(gradePerformance(events.map(({ pitch }) => pitch), samples, beat, mode, 45));
          return;
        }
        setCount(now < start ? Math.min(4, Math.ceil((start - now) / beat)) : undefined);
        setPosition(now < start ? undefined : Math.min(events.length - 1, Math.floor((now - start) / beat)));
        animation.current = requestAnimationFrame(step);
      };
      animation.current = requestAnimationFrame(step);
    } catch {
      if (token === generation.current) { release(); setError(true); }
    }
  }

  function reset() {
    release();
    setManual({});
    setMeasurement(undefined);
    setError(false);
  }

  const marks = new Map<string, FretboardMark>(events.map((note) => [positionKey(note), { label: formatPitch(note.pitch) }]));
  const selected = position === undefined ? null : events[position];
  const timing = (offset: number) => `${Math.abs(offset) <= 55 ? c.onTime : offset < 0 ? c.early : c.late} · ${offset > 0 ? '+' : ''}${offset} ms`;

  return <main className="site-width feedback-page" id="main-content" tabIndex={-1}>
    <h1>{title}</h1>
    <section className="note-panel">
      <div className="feedback-controls">
        <label>{c.mode}<select value={mode} onChange={(event) => { reset(); setMode(event.target.value as FeedbackMode); }}>
          <option value="play">{c.play}</option><option value="sing">{c.sing}</option></select></label>
        <label>{c.phrase}<select value={phrase} onChange={(event) => { reset(); setPhrase(event.target.value as FeedbackPhrase); }}>
          {feedbackPhrases.map((item) => <option key={item} value={item}>{c.phrases[item]}</option>)}</select></label>
        <label>{c.bpm}<select value={bpm} onChange={(event) => { release(); setMeasurement(undefined); setBpm(Number(event.target.value)); }}>
          {[48, 60, 72, 84, 96].map((value) => <option key={value}>{value}</option>)}</select></label>
        <button disabled={attempt || calibrating} onClick={() => audition(events.map(({ pitch }) => pitch))}>{playing ? c.stopDemo : c.demo}</button>
      </div>
      <p>{mode === 'play' ? c.prompt : c.singPrompt}</p>
      <div className="feedback-controls">
        <button aria-pressed={source === 'manual'} onClick={() => { release(); setSource('manual'); }}>{c.manual}</button>
        <button aria-pressed={source === 'mic'} onClick={() => { stopTime(); setSource('mic'); }}>{c.mic}</button>
      </div>
      {source === 'mic' && <div className="feedback-mic">
        <span role="status">{c.statuses[status]}{status === 'listening' && !attempt ? ' · ' + (calibrated ? noisy ? c.background : c.ready : c.calibrating) : ''}</span>
        <div className="feedback-controls">
          {status === 'listening' || status === 'requesting'
            ? <button onClick={release}>{c.release}</button>
            : <button onClick={enable}>{c.enable}</button>}
          {status === 'listening' && calibrated && !attempt && <button className="feedback-main" onClick={() => void take()}>{c.start}</button>}
          {attempt && <button onClick={release}>{c.cancel}</button>}
        </div>
      </div>}
      {attempt && <p className="feedback-count">{count !== undefined ? `${c.countIn} ${count}` : mode === 'play' ? c.take : c.singNow}</p>}
      {!attempt && measurement && <p className="feedback-count">{c.complete}</p>}
      {error && <p role="alert">{c.error}</p>}
    </section>
    {mode === 'play' && <section className="note-panel feedback-board">
      <h2>{c.board}</h2>
      <FretboardGrid locale={locale} title={c.board} instrument="acoustic" fretCount={fretCount} lastFret={5}
        capo={0} stringCount={6} pitches={boardPitches} marks={marks} selection={selected}
        onSelect={(_, pitch) => audition([pitch])} />
    </section>}
    <section className="note-panel">
      <div className="note-head"><h2>{c.manual} / {c.mic}</h2><button className="feedback-clear" onClick={() => { setManual({}); setMeasurement(undefined); }}>{c.clear}</button></div>
      <div className="feedback-results" role="region" tabIndex={0} aria-label={c.mic}>
        <table><thead><tr><th scope="col">{c.target}</th><th scope="col">{c.manual}</th><th scope="col">{c.detected}</th><th scope="col">{c.tuning}</th><th scope="col">{c.timing}</th></tr></thead>
          <tbody>{events.map(({ pitch }, index) => {
            const result = measurement?.[index];
            return <tr key={index} data-active={position === index} data-kind={result?.kind}>
              <th scope="row"><button disabled={attempt || calibrating} aria-label={`${c.reference} ${formatPitch(pitch)}`} onClick={() => audition([pitch])}>{formatPitch(pitch)}</button></th>
              <td><select value={manual[index] ?? ''} aria-label={`${c.manual} ${index + 1}`} onChange={(event) => setManual((value) => ({ ...value, [index]: event.target.value as Manual }))}>
                <option value="">{c.nothing}</option><option value="good">{c.selfGood}</option><option value="unsure">{c.selfUnsure}</option></select></td>
              <td>{!result ? c.nothing : result.kind === 'unknown' ? c.unknown : `${formatPitch(result.actual)} · ${c[result.kind]}`}</td>
              <td>{result && result.kind !== 'unknown' ? `${result.cents > 0 ? '+' : ''}${result.cents}¢` : c.nothing}</td>
              <td>{result && result.kind !== 'unknown' ? timing(result.offset) : c.nothing}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </section>
  </main>;
}
