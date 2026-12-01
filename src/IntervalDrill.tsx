import { useEffect, useRef, useState } from 'react';
import { DrillFrame } from './DrillFrame';
import { StaffDiagram } from './StaffDiagram';
import type { Locale } from './locale';
import { arrangeIntervalAudio, intervalDrillOptions, intervalDrillQuestion, scoreIntervalChoice, scoreIntervalConstruction, type IntervalChoice, type IntervalDrillMode, type IntervalLevel } from './music/interval-drill';
import { constructInterval, intervalBetween, intervalChoices } from './music/intervals';
import { staffStep } from './music/note-reference';
import { formatPitch, type Accidental, type NoteLetter, type SpelledPitch } from './music/pitch';
import { createTheoryAudio, type TheorySound } from './music/theory-audio';
import './interval-drill.css';

const labels = {
  en: {
    mode: 'Exercise', read: 'Read the staff', build: 'Build an interval', hear: 'Hear the interval', level: 'Range', common: 'Common intervals', full: 'All within an octave',
    up: 'Ascending', down: 'Descending', together: 'Together', playback: 'Playback', sound: 'Sound', piano: 'Piano', acoustic: 'Acoustic guitar',
    replay: 'Play question', stop: 'Stop', origin: 'Starting note', letter: 'Letter', accidental: 'Accidental', octave: 'Octave',
    right: 'Correct', wrong: 'Check the interval', answer: 'Your answer', pitch: 'Sounding pitch', spelling: 'Spelling', same: 'Correct', different: 'Different',
    compare: 'Hear your answer', solution: 'Hear correct interval', finder: 'Open interval finder', distance: 'semitones', error: 'Could not play audio.',
    prompt: { read: 'Choose the interval shown on the staff.', build: 'Find the other note, including its spelling and octave.', hear: 'Listen, then choose the interval you hear.' },
    names: ['Perfect unison', 'Minor second', 'Major second', 'Minor third', 'Major third', 'Perfect fourth', 'Augmented fourth', 'Diminished fifth', 'Perfect fifth',
      'Minor sixth', 'Major sixth', 'Minor seventh', 'Major seventh', 'Perfect octave'],
    tritone: 'Tritone', staff: 'Concert treble · Steps from bottom line', natural: 'natural',
  },
  'zh-CN': {
    mode: '题型', read: '看谱认音程', build: '构造音程', hear: '听辨音程', level: '出题范围', common: '常见音程', full: '八度内全部',
    up: '上行', down: '下行', together: '同时', playback: '听法', sound: '音色', piano: '钢琴', acoustic: '木吉他',
    replay: '播放题目', stop: '停止', origin: '起音', letter: '字母', accidental: '升降号', octave: '八度',
    right: '答对了', wrong: '核对音程', answer: '你的答案', pitch: '实响', spelling: '拼写', same: '正确', different: '有差异',
    compare: '试听你的答案', solution: '试听正确音程', finder: '打开音程查找', distance: '个半音', error: '暂时无法播放音频。',
    prompt: { read: '选择谱面上两音构成的音程。', build: '选择另一个音，确认拼写及八度。', hear: '听完后选择你听到的音程。' },
    names: ['纯一度', '小二度', '大二度', '小三度', '大三度', '纯四度', '增四度', '减五度', '纯五度',
      '小六度', '大六度', '小七度', '大七度', '纯八度'],
    tritone: '三全音', staff: '实响高音谱号 · 相对谱表底线的线间步数', natural: '自然音',
  },
} as const;

const letters: readonly NoteLetter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const signs = ['𝄫', '♭', '♮', '♯', '𝄪'];
const modes = ['read', 'build', 'hear'] as const;
const sounds = ['piano', 'acoustic'] as const;
const playbackModes = ['up', 'down', 'together'] as const;
type Playback = typeof playbackModes[number];
type AppliedAnswer = { correct: boolean; choice?: IntervalChoice; note?: SpelledPitch; sound?: boolean; spelling?: boolean };

export default function IntervalDrill({ locale, title, siteRoot, href }: {
  locale: Locale; title: string; siteRoot: string; href: (target: string) => string;
}) {
  const c = labels[locale];
  const [mode, setMode] = useState<IntervalDrillMode>('read');
  const [level, setLevel] = useState<IntervalLevel>('full');
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState({ answered: 0, correct: 0 });
  const [choice, setChoice] = useState<IntervalChoice>();
  const [tone, setTone] = useState<{ letter: NoteLetter | ''; accidental: Accidental; octave?: number }>({ letter: '', accidental: 0 });
  const [result, setResult] = useState<AppliedAnswer>();
  const [voice, setVoice] = useState<TheorySound>('acoustic');
  const [playback, setPlayback] = useState<Playback>('up');
  const [heard, setHeard] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const submitted = useRef(false);
  const [audio] = useState(() => createTheoryAudio(siteRoot));

  const pair = intervalDrillQuestion(index, mode, level);
  const exact = intervalBetween(...pair);
  const options = intervalDrillOptions(level, mode);
  const resolved = tone.letter ? { letter: tone.letter, accidental: tone.accidental, octave: tone.octave ?? pair[0].octave } : undefined;
  const name = (symbol: string) => c.names[intervalChoices.findIndex(([key]) => key === symbol)] ?? symbol;
  const finderQuery = new URLSearchParams({ a: formatPitch(pair[0]), b: formatPitch(pair[1]) });
  const staffLabel = `${c.staff} · ${pair.map((note) => `${staffStep(note, 'treble')} (${note.accidental ? signs[note.accidental + 2] : c.natural})`).join(' · ')}`;

  useEffect(() => () => audio.dispose(), [audio]);

  function stop() {
    audio.stop();
    setPlaying(false);
    setError(false);
  }

  function play(notes: readonly [SpelledPitch, SpelledPitch], question = false) {
    if (playing) { stop(); return; }
    setPlaying(true);
    setError(false);
    void audio.play(arrangeIntervalAudio(notes, playback), voice, playback === 'together' ? 670 : 390, () => {
      setPlaying(false);
      if (question) setHeard(true);
    }, () => { stop(); setError(true); });
  }

  function clear() {
    stop();
    submitted.current = false;
    setTone({ letter: '', accidental: 0 });
    setChoice(undefined);
    setResult(undefined);
    setHeard(false);
  }

  function restart() {
    clear();
    setIndex(0);
    setScore({ answered: 0, correct: 0 });
  }

  function submit() {
    if (submitted.current) return;
    let answer: AppliedAnswer;
    if (mode === 'build') {
      if (!resolved) return;
      const grade = scoreIntervalConstruction(pair, resolved);
      answer = { ...grade, correct: grade.spelling, note: resolved };
    } else {
      if (!choice || mode === 'hear' && !heard) return;
      answer = { choice, correct: scoreIntervalChoice(mode, pair, choice) };
    }
    submitted.current = true;
    setScore((value) => ({ answered: value.answered + 1, correct: value.correct + Number(answer.correct) }));
    setResult(answer);
  }

  function compare() {
    if (result?.note) { play([pair[0], result.note]); return; }
    if (!result?.choice) return;
    const comparison = intervalDrillOptions('full', 'read').find(([symbol]) => symbol === result.choice?.[0]);
    if (comparison) {
      const other = comparison[0] === exact.symbol ? pair[1] : constructInterval(pair[0], comparison, exact.direction < 0 ? -1 : 1);
      if (other) play([pair[0], other]);
    }
  }

  const feedback = result && <div className="drill-result" data-correct={result.correct} role="status">
    <strong>{result.correct ? c.right : c.wrong}</strong>
    <p>{formatPitch(pair[0])} → {formatPitch(pair[1])} · {name(exact.symbol)} · {exact.semitones} {c.distance}</p>
    {result.choice && <p>{c.answer} · {mode === 'hear' && result.choice[2] === 6 ? c.tritone : name(result.choice[0])}</p>}
    {result.note && <p>{c.answer} {formatPitch(result.note)} · {c.pitch} {result.sound ? c.same : c.different} · {c.spelling} {result.spelling ? c.same : c.different}</p>}
    <div className="drill-picks">
      <button onClick={() => play(pair)}>{playing ? c.stop : c.solution}</button>
      <button onClick={compare}>{c.compare}</button>
      <a href={href(`interval-finder/?${finderQuery}`)}>{c.finder} ↗</a>
    </div>
  </div>;

  return <DrillFrame locale={locale} title={title} number={index + 1} answered={score.answered} correct={score.correct}
    onReset={restart} onSubmit={submit} onNext={() => { clear(); setIndex((value) => value + 1); }} feedback={feedback}
    canSubmit={mode === 'build' ? !!resolved : !!choice && (mode !== 'hear' || heard)}
    controls={<>
      <label>{c.mode}<select value={mode} onChange={(event) => { restart(); setMode(event.target.value as IntervalDrillMode); }}>
        {modes.map((value) => <option key={value} value={value}>{c[value]}</option>)}</select></label>
      <label>{c.level}<select value={level} onChange={(event) => { restart(); setLevel(event.target.value as IntervalLevel); }}>
        <option value="common">{c.common}</option><option value="full">{c.full}</option></select></label>
      <label>{c.sound}<select value={voice} onChange={(event) => { stop(); setVoice(event.target.value as TheorySound); }}>
        {sounds.map((value) => <option key={value} value={value}>{c[value]}</option>)}</select></label>
      <label>{c.playback}<select value={playback} onChange={(event) => { stop(); setPlayback(event.target.value as Playback); }}>
        {playbackModes.map((value) => <option key={value} value={value}>{c[value]}</option>)}</select></label>
    </>}>
    <section className="note-panel interval-drill-question">
      <div className="note-head"><h2>{c[mode]}</h2>
        {(mode !== 'build' || result) && <div className="drill-picks"><button onClick={() => play(pair, true)}>{playing ? c.stop : c.replay}</button></div>}
      </div>
      <p>{c.prompt[mode]}</p>
      {(mode === 'read' || result) && <StaffDiagram notes={pair} clef="treble"
        range={[Math.min(-4, ...pair.map((note) => staffStep(note, 'treble'))), Math.max(12, ...pair.map((note) => staffStep(note, 'treble')))]} label={staffLabel} />}
      {mode === 'build' ? <>
        <div className="interval-drill-origin"><small>{c.origin}</small><strong>{formatPitch(pair[0])}</strong><span>{exact.direction < 0 ? c.down : c.up} · {name(exact.symbol)}</span></div>
        <div className="drill-picks">
          <label>{c.letter}<select value={tone.letter} disabled={!!result} onChange={(event) => setTone({ ...tone, letter: event.target.value as NoteLetter })}>
            <option value="">—</option>{letters.map((letter) => <option key={letter}>{letter}</option>)}</select></label>
          <label>{c.accidental}<select value={tone.accidental} disabled={!!result} onChange={(event) => setTone({ ...tone, accidental: Number(event.target.value) as Accidental })}>
            {signs.map((sign, i) => <option key={sign} value={i - 2}>{sign}</option>)}</select></label>
          <label>{c.octave}<select value={tone.octave ?? pair[0].octave} disabled={!!result} onChange={(event) => setTone({ ...tone, octave: Number(event.target.value) })}>
            {[1, 2, 3, 4, 5, 6].map((octave) => <option key={octave}>{octave}</option>)}</select></label>
        </div>
      </> : <div className="drill-picks interval-drill-options">{options.map((option) => <button key={option[0]} aria-pressed={choice === option}
        disabled={!!result || mode === 'hear' && !heard} onClick={() => setChoice(option)}>
        {mode === 'hear' && option[2] === 6 ? c.tritone : name(option[0])}
      </button>)}</div>}
      {error && <p role="alert">{c.error}</p>}
    </section>
  </DrillFrame>;
}
