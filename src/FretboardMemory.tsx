import { useEffect, useMemo, useRef, useState } from 'react';
import { FretboardGrid, fretName, stringName } from './FretboardGrid';
import type { Locale } from './locale';
import { fretboardNotes, instruments, positionKey, type StringPosition } from './music/fretboard';
import { answerPositions, gradeMemory, memoryQuestion, relativeFret, type MemoryMode, type MemoryQuestion, type MemoryResult } from './music/fretboard-memory';
import { createNotePlayer } from './music/note-player';
import { formatPitch, semitoneIndex, type SpelledPitch } from './music/pitch';
import './fretboard-memory.css';

const copy = {
  en: {
    modes: { find: 'Find a note', name: 'Name a fret', tab: 'Read TAB', technique: 'TAB techniques' },
    prompt: { find: 'Find this pitch', name: 'Name the highlighted pitch', tab: 'Find this TAB position', technique: 'Find where the technique lands' },
    strings: 'String limit', any: 'Any string', target: 'Pitch focus', anyPitch: 'Any pitch', capo: 'Capo', tuning: 'Tuning', standard: 'Standard',
    first: 'First fret', last: 'Last fret', time: 'Time limit', off: 'Off', seconds: 'seconds', settings: 'Practice settings',
    board: 'Answer on the fretboard', next: 'Next question', reset: 'Reset score', score: 'Correct / attempted', play: 'Hear answer',
    empty: 'There are no questions for these settings. Try more frets, another string, or a different pitch.',
    correct: 'Correct', wrong: 'That is a different pitch', octave: 'Right note name, different octave', string: 'Right pitch, wrong string',
    position: 'TAB requires that exact string and fret', timeout: 'Time is up', targetString: 'Use string', answer: 'Answer',
    another: 'Another pitch', relative: 'TAB fret is relative to the capo', techniques: { hammer: 'Hammer-on', pull: 'Pull-off', slide: 'Slide' },
    audioError: 'Could not play the sample.',
  },
  'zh-CN': {
    modes: { find: '看音找品', name: '看品认音', tab: 'TAB 落点', technique: 'TAB 技法' },
    prompt: { find: '在指板上找这个音', name: '选出高亮弦品的音高', tab: '找出 TAB 对应弦品', technique: '找出技法的最后落点' },
    strings: '限定弦号', any: '自由选弦', target: '练习音高', anyPitch: '不限音高', capo: '变调夹', tuning: '调弦', standard: '标准调弦',
    first: '起始品', last: '结束品', time: '每题限时', off: '不限时', seconds: '秒', settings: '练习设置',
    board: '指板作答', next: '下一题', reset: '清零分数', score: '答对 / 作答', play: '试听答案',
    empty: '这些设置下没有可用题目，请扩大品位范围、换弦或调整音高。',
    correct: '回答正确', wrong: '音高不符', octave: '音名正确，八度不符', string: '音高正确，弦号不符',
    position: 'TAB 需要准确的弦号和品位', timeout: '时间到', targetString: '指定弦号', answer: '正确答案',
    another: '其他音高', relative: 'TAB 品号从变调夹起算', techniques: { hammer: '击弦', pull: '勾弦', slide: '滑音' },
    audioError: '无法播放这一音色。',
  },
} as const;

const modes = ['find', 'name', 'tab', 'technique'] as const;
const strings = [1, 2, 3, 4, 5, 6];
const count = instruments.acoustic.defaultFretCount;
const frets = Array.from({ length: count + 1 }, (_, index) => index);
const symbols = { hammer: 'h', pull: 'p', slide: '/' };

export function FretboardMemory({ locale, title, siteRoot }: { locale: Locale; title: string; siteRoot: string }) {
  const c = copy[locale];
  const [mode, setMode] = useState<MemoryMode>('find');
  const [tuning, setTuning] = useState<'standard' | 'dropD'>('standard');
  const [capo, setCapo] = useState(0);
  const [first, setFirst] = useState(0);
  const [last, setLast] = useState(12);
  const [string, setString] = useState(0);
  const [target, setTarget] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [question, setQuestion] = useState<MemoryQuestion>();
  const [result, setResult] = useState<MemoryResult>();
  const [chosen, setChosen] = useState<StringPosition | null>(null);
  const [chosenNote, setChosenNote] = useState<string>();
  const [attempts, setAttempts] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [error, setError] = useState(false);
  const [player] = useState(() => createNotePlayer(siteRoot));
  const graded = useRef(false);
  const notes = useMemo(() => fretboardNotes(instruments.acoustic.tunings[tuning], count, capo), [tuning, capo]);
  const pitches = useMemo(() => new Map(notes.map((note) => [positionKey(note), note.pitch])), [notes]);
  const visible = useMemo(() => notes.filter(({ fret }) => fret >= first && fret <= last), [notes, first, last]);
  const targets = useMemo(() => [...new Map(visible.filter((note) => !string || note.string === string)
    .sort((a, b) => semitoneIndex(a.pitch) - semitoneIndex(b.pitch))
    .map(({ pitch }) => [formatPitch(pitch), pitch])).keys()], [visible, string]);
  const pool = useMemo(() => ({ mode, visible, string, target: mode === 'find' && targets.includes(target) ? target : '' }), [mode, visible, string, target, targets]);
  const solutions = question ? answerPositions(question, visible, string) : [];
  const highlights = new Set(result ? solutions.map(positionKey) : []);
  const selected = mode === 'name' ? question?.note ?? null : chosen;

  useEffect(() => () => player.dispose(), [player]);

  function fresh(next?: MemoryQuestion) {
    graded.current = false;
    player.stop();
    setQuestion(next);
    setResult(undefined);
    setChosen(null);
    setChosenNote(undefined);
    setRemaining(seconds);
    setError(false);
  }

  useEffect(() => { fresh(memoryQuestion(pool)); }, [pool, seconds]);

  useEffect(() => {
    if (!seconds || !question) return;
    const expires = performance.now() + seconds * 1000;
    const timer = window.setInterval(() => {
      if (graded.current) return;
      const left = Math.max(0, Math.ceil((expires - performance.now()) / 1000));
      setRemaining(left);
      if (!left) finish('timeout');
    }, 100);
    return () => window.clearInterval(timer);
  }, [question, seconds]);

  function finish(outcome: MemoryResult) {
    if (graded.current) return;
    graded.current = true;
    setAttempts((total) => total + 1);
    if (outcome === 'correct') setCorrect((total) => total + 1);
    setResult(outcome);
  }

  function listen(pitch: SpelledPitch) {
    setError(false);
    void player.play(pitch, 'acoustic').catch(() => setError(true));
  }

  function answerBoard(position: StringPosition, pitch: SpelledPitch) {
    if (!question) return;
    if (graded.current) { listen(pitch); return; }
    if (mode === 'name') return;
    setChosen(position);
    finish(gradeMemory(question, { ...position, pitch }, string));
  }

  function answerNote(pitch: SpelledPitch) {
    if (!question || graded.current) return;
    setChosenNote(formatPitch(pitch));
    finish(gradeMemory(question, pitch, string));
  }

  function changeCapo(next: number) {
    setCapo(next);
    setFirst(Math.max(next, first));
    setLast(Math.max(next, last));
  }

  return <main id="main-content" className="site-width memory-page" tabIndex={-1}>
    <h1>{title}</h1>
    <div className="memory-actions" role="group" aria-label={c.settings}>
      {modes.map((entry) => <button key={entry} type="button" aria-pressed={mode === entry} onClick={() => setMode(entry)}>{c.modes[entry]}</button>)}
    </div>
    <section className="memory-panel">
      <div className="memory-head">
        <div><small>{c.prompt[mode]}</small>
          <h2>{mode === 'find' && question ? formatPitch(question.note.pitch) : question?.technique ? c.techniques[question.technique] : c.modes[mode]}</h2>
          {string > 0 && <p>{c.targetString} · {stringName(string, locale)}</p>}
        </div>
        <div className="memory-score">
          {!!seconds && question && <span aria-label={c.time}>{remaining}s</span>}
          <div><small>{c.score}</small><strong>{correct} / {attempts}</strong></div>
        </div>
      </div>
      {!question && <p role="status">{c.empty}</p>}
      {question && (mode === 'tab' || mode === 'technique') && <>
        <div className="memory-tab" aria-label={c.modes[mode]}>
          {strings.map((line) => <div key={line}><span>{line}</span>
            <b>{line !== question.note.string ? '─' : question.from && question.technique
              ? `${relativeFret(question.from, capo)}${symbols[question.technique]}${relativeFret(question.note, capo)}`
              : relativeFret(question.note, capo)}</b>
          </div>)}
        </div>
        {capo > 0 && <p>{c.relative}</p>}
      </>}
      <div className="memory-neck" data-result={result}>
        <FretboardGrid locale={locale} title={c.board} instrument="acoustic" fretCount={count} stringCount={6}
          firstFret={first} lastFret={last} capo={capo} pitches={pitches} selection={selected}
          hidePitch={!result} matchKeys={highlights} onSelect={answerBoard} />
      </div>
      {question && mode === 'name' && <div className="memory-options">
        {question.options.map((pitch) => <button key={formatPitch(pitch)} type="button" aria-pressed={chosenNote === formatPitch(pitch)}
          data-correct={!!result && semitoneIndex(pitch) === semitoneIndex(question.note.pitch)}
          disabled={!!result} onClick={() => answerNote(pitch)}>{formatPitch(pitch)}</button>)}
      </div>}
      {result && question && <div className="memory-feedback" role="status" data-correct={result === 'correct'}>
        <strong>{c[result]}</strong>
        <p>{c.answer} · {formatPitch(question.note.pitch)} · {solutions.map((note) =>
          `${stringName(note.string, locale)} ${fretName(note.fret, capo, locale)}`).join(' / ')}</p>
        <button type="button" onClick={() => listen(question.note.pitch)}>{c.play}</button>
      </div>}
      {error && <p role="alert">{c.audioError}</p>}
      <div className="memory-actions">
        <button type="button" className="memory-next" disabled={!result} onClick={() => fresh(memoryQuestion(pool, question))}>{c.next}</button>
        <button type="button" onClick={() => { setAttempts(0); setCorrect(0); fresh(memoryQuestion(pool)); }}>{c.reset}</button>
      </div>
    </section>
    <details className="memory-panel" open>
      <summary>{c.settings}</summary>
      <div className="memory-fields">
        <label>{c.strings}<select value={string} onChange={(event) => { setString(Number(event.target.value)); setTarget(''); }}>
          <option value={0}>{c.any}</option>{strings.map((line) => <option key={line} value={line}>{stringName(line, locale)}</option>)}
        </select></label>
        {mode === 'find' && <label>{c.target}<select value={targets.includes(target) ? target : ''} onChange={(event) => setTarget(event.target.value)}>
          <option value="">{c.anyPitch}</option>{targets.map((name) => <option key={name}>{name}</option>)}</select></label>}
        <label>{c.tuning}<select value={tuning} onChange={(event) => setTuning(event.target.value as typeof tuning)}>
          <option value="standard">{c.standard}</option><option value="dropD">Drop D</option>
        </select></label>
        <label>{c.capo}<select value={capo} onChange={(event) => changeCapo(Number(event.target.value))}>
          {frets.slice(0, 13).map((fret) => <option key={fret}>{fret}</option>)}</select></label>
        <label>{c.first}<select value={first} onChange={(event) => {
          const fret = Number(event.target.value); setFirst(fret); setLast(Math.max(fret, last));
        }}>{frets.slice(capo).map((fret) => <option key={fret}>{fret}</option>)}</select></label>
        <label>{c.last}<select value={last} onChange={(event) => {
          const fret = Number(event.target.value); setLast(fret); setFirst(Math.min(fret, first));
        }}>{frets.slice(capo).map((fret) => <option key={fret}>{fret}</option>)}</select></label>
        <label>{c.time}<select value={seconds} onChange={(event) => setSeconds(Number(event.target.value))}>
          <option value={0}>{c.off}</option>{[5, 10, 20, 30].map((time) => <option key={time} value={time}>{time} {c.seconds}</option>)}</select></label>
      </div>
    </details>
  </main>;
}
