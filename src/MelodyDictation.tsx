import { useEffect, useRef, useState } from 'react';
import { DrillFrame } from './DrillFrame';
import type { Locale } from './locale';
import { gradeMelody, melodyAudio, melodyDegrees, melodyLengths, melodyPitch, melodyQuestion, type MelodyDraft, type MelodyEvent, type MelodyLength, type MelodyMode, type MelodyPart, type MelodyRegister, type MelodySize } from './music/melody-dictation';
import { formatPitch } from './music/pitch';
import { createTheoryAudio, type TheoryNote, type TheorySound } from './music/theory-audio';
import './melody-dictation.css';

const content = {
  en: {
    mode: 'Key mode', major: 'Major', minor: 'Minor', size: 'Phrase', short: 'One bar', long: 'Two bars',
    tempo: 'BPM', voice: 'Sound', acoustic: 'Acoustic guitar', piano: 'Piano', tonic: 'Hear tonic', stop: 'Stop',
    all: 'Hear whole phrase', first: 'First half', second: 'Second half', step: 'Note', degree: 'Scale degree', register: 'Octave', duration: 'Beats',
    low: 'Lower', middle: 'Middle', high: 'Higher', clear: 'Clear this note', next: 'Next slot', repeat: 'Hear your answer', correct: 'Original',
    answer: 'Your notes', empty: 'Blank slot', pitchScore: 'Pitch', rhythmScore: 'Rhythm', missed: 'Missing', pitchWrong: 'Pitch differs', rhythmWrong: 'Duration differs',
    right: 'Correct', wrong: 'Check the phrase', hearNote: 'Hear original note', error: 'Could not play audio.',
    task: 'Hear the tonic and the phrase. Fill each slot with its scale degree, octave and length.',
  },
  'zh-CN': {
    mode: '调式', major: '大调', minor: '小调', size: '句长', short: '一小节', long: '两小节',
    tempo: 'BPM', voice: '音色', acoustic: '木吉他', piano: '钢琴', tonic: '试听主音', stop: '停止',
    all: '听完整句', first: '听前半句', second: '听后半句', step: '音符', degree: '级数', register: '八度', duration: '拍长',
    low: '低八度', middle: '原八度', high: '高八度', clear: '清空此格', next: '编辑下一格', repeat: '试听你的答案', correct: '原音',
    answer: '你的填音', empty: '空位', pitchScore: '音高', rhythmScore: '节奏', missed: '缺位', pitchWrong: '音高有差异', rhythmWrong: '时值有差异',
    right: '答对了', wrong: '核对旋律', hearNote: '试听原音', error: '暂时无法播放音频。',
    task: '先听主音和旋律，再逐格填写级数、八度及拍长。',
  },
} as const;
const parts = ['all', 'first', 'second'] as const;
const registers = [-1, 0, 1] as const;
const neutral: MelodyDraft = { register: 0, ticks: 4 };
const entryLabel = (entry: MelodyDraft) => entry.degree === undefined ? '—'
  : `${entry.degree}${entry.register === 1 ? '̇' : entry.register === -1 ? '̣' : ''}`;
const blank = (size: number) => Array.from({ length: size }, () => ({ ...neutral }));

export default function MelodyDictation({ locale, title, siteRoot }: { locale: Locale; title: string; siteRoot: string }) {
  const c = content[locale];
  const [mode, setMode] = useState<MelodyMode>('major');
  const [size, setSize] = useState<MelodySize>('short');
  const [number, setNumber] = useState(0);
  const [bpm, setBpm] = useState(84);
  const [voice, setVoice] = useState<TheorySound>('acoustic');
  const [score, setScore] = useState({ answered: 0, correct: 0 });
  const [entries, setEntries] = useState(() => blank(melodyQuestion(0, 'major', 'short').events.length));
  const [cursor, setCursor] = useState(0);
  const [part, setPart] = useState<MelodyPart | 'answer'>();
  const [active, setActive] = useState<number>();
  const [heard, setHeard] = useState(false);
  const [grade, setGrade] = useState<ReturnType<typeof gradeMelody>>();
  const [error, setError] = useState(false);
  const [audio] = useState(() => createTheoryAudio(siteRoot));
  const submitted = useRef(false);
  const question = melodyQuestion(number, mode, size);
  const current = entries[cursor];

  useEffect(() => () => audio.dispose(), [audio]);

  function stop() {
    audio.stop();
    setPart(undefined);
    setActive(undefined);
    setError(false);
  }

  function play(notes: TheoryNote[], label?: typeof part, questionAudio = false) {
    if (label && part === label) { stop(); return; }
    stop();
    setPart(label);
    void audio.play(notes, voice, 520, () => {
      setPart(undefined);
      setActive(undefined);
      if (questionAudio) setHeard(true);
    }, () => { stop(); setError(true); }, setActive);
  }

  function setEntry(change: Partial<MelodyDraft>) {
    setEntries((current) => current.map((entry, index) => index === cursor ? { ...entry, ...change } : entry));
  }

  function reset(next: number, nextMode: MelodyMode, nextSize: MelodySize) {
    stop();
    setNumber(next);
    setMode(nextMode);
    setSize(nextSize);
    setEntries(blank(melodyQuestion(next, nextMode, nextSize).events.length));
    setCursor(0);
    setGrade(undefined);
    setHeard(false);
    submitted.current = false;
  }

  function restart(nextMode = mode, nextSize = size) {
    reset(0, nextMode, nextSize);
    setScore({ answered: 0, correct: 0 });
  }

  function submit() {
    if (!heard || submitted.current) return;
    submitted.current = true;
    const result = gradeMelody(question.events, entries);
    setGrade(result);
    setScore((current) => ({ answered: current.answered + 1, correct: current.correct + Number(result.correct) }));
  }

  function matchNote(event: MelodyEvent) {
    play([{ pitch: melodyPitch(question, event), delay: 0 }]);
  }

  const feedback = grade && <div className="drill-result" role="status" data-correct={grade.correct}>
    <strong>{grade.correct ? c.right : c.wrong}</strong>
    <p>{c.pitchScore} {grade.pitchCount}/{grade.rows.length} · {c.rhythmScore} {grade.rhythmCount}/{grade.rows.length}</p>
    <div className="drill-picks"><button disabled={!entries.some(({ degree }) => degree !== undefined)}
      onClick={() => play(melodyAudio(question, entries, bpm, 'all'), 'answer')}>{part === 'answer' ? c.stop : c.repeat}</button></div>
  </div>;

  return <DrillFrame locale={locale} title={title} number={number + 1} answered={score.answered} correct={score.correct} feedback={feedback}
    canSubmit={heard} onSubmit={submit} onNext={() => reset(number + 1, mode, size)} onReset={() => restart()}
    controls={<>
      <label>{c.mode}<select value={mode} onChange={(event) => restart(event.target.value as MelodyMode)}>
        <option value="major">{c.major}</option><option value="minor">{c.minor}</option></select></label>
      <label>{c.size}<select value={size} onChange={(event) => restart(mode, event.target.value as MelodySize)}>
        <option value="short">{c.short}</option><option value="long">{c.long}</option></select></label>
      <label>{c.tempo}<select value={bpm} onChange={(event) => { stop(); setBpm(Number(event.target.value)); }}>
        {[48, 60, 72, 84, 96, 120].map((value) => <option key={value}>{value}</option>)}</select></label>
      <label>{c.voice}<select value={voice} onChange={(event) => { stop(); setVoice(event.target.value as TheorySound); }}>
        <option value="acoustic">{c.acoustic}</option><option value="piano">{c.piano}</option></select></label>
    </>}>
    <section className="note-panel melody-question">
      <div className="note-head"><h2>{question.root} {c[mode]}</h2><div className="drill-picks">
        <button onClick={() => play([{ pitch: question.tonic, delay: 0 }])}>{c.tonic}</button>
        {parts.map((value) => <button key={value}
          onClick={() => play(melodyAudio(question, question.events, bpm, value), value, true)}>{part === value ? c.stop : c[value]}</button>)}
      </div></div>
      <p>{c.task}</p>
      <h3>{c.answer}</h3>
      <div className="melody-slots drill-picks">
        {entries.map((entry, index) => <button key={index} aria-label={`${c.step} ${index + 1}`}
          aria-description={entry.degree === undefined ? c.empty : `${entryLabel(entry)} · ${entry.ticks / 4} ${c.duration}`}
          aria-pressed={cursor === index} data-sounding={active === index} data-missing={grade?.rows[index].missing}
          onClick={() => setCursor(index)}>
          <small>{index + 1}</small><strong>{entryLabel(entry)}</strong><small>{entry.degree !== undefined ? entry.ticks / 4 : '—'}</small>
        </button>)}
      </div>
      {!grade && <div className="melody-editor">
        <div className="drill-picks" aria-label={c.degree}>{melodyDegrees.map((degree) =>
          <button key={degree} aria-pressed={current.degree === degree} onClick={() => setEntry({ degree })}>{degree}</button>)}</div>
        <div className="drill-picks">
          <label>{c.register}<select value={current.register} onChange={(event) => setEntry({ register: Number(event.target.value) as MelodyRegister })}>
            {registers.map((value) => <option value={value} key={value}>{c[value < 0 ? 'low' : value > 0 ? 'high' : 'middle']}</option>)}</select></label>
          <label>{c.duration}<select value={current.ticks} onChange={(event) => setEntry({ ticks: Number(event.target.value) as MelodyLength })}>
            {melodyLengths.map((ticks) => <option key={ticks} value={ticks}>{ticks / 4}</option>)}</select></label>
          <button onClick={() => setEntry({ ...neutral, degree: undefined })}>{c.clear}</button>
          <button disabled={cursor === entries.length - 1} onClick={() => setCursor(cursor + 1)}>{c.next}</button>
        </div>
      </div>}
      {grade && <div className="melody-review drill-picks">
        {grade.rows.map(({ target, missing, pitch, rhythm }, index) => <article key={index} aria-current={cursor === index ? 'true' : undefined} data-match={pitch && rhythm}>
          <strong>{index + 1} · {entryLabel(target)} · {formatPitch(melodyPitch(question, target))} · {target.ticks / 4}</strong>
          {!pitch || !rhythm ? <small>{missing ? c.missed : [!pitch && c.pitchWrong, !rhythm && c.rhythmWrong].filter(Boolean).join(' · ')}</small> : <small>{c.right}</small>}
          <button onClick={() => matchNote(target)}>{c.hearNote}</button>
        </article>)}
      </div>}
      {error && <p role="alert">{c.error}</p>}
    </section>
  </DrillFrame>;
}
