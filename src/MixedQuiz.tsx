import { useEffect, useRef, useState } from 'react';
import { DrillFrame } from './DrillFrame';
import { FretboardGrid, fretName, stringName } from './FretboardGrid';
import { KeySignatureStaff } from './KeySignatureStaff';
import { StaffDiagram } from './StaffDiagram';
import type { Locale } from './locale';
import { positionKey, type StringPosition } from './music/fretboard';
import { makeQuiz, quizBreakdown, quizTopics, recordQuizAnswer, type QuizLevel, type QuizQuestion, type QuizRun, type QuizTopic } from './music/mixed-quiz';
import { pitchFromMidi, staffStep } from './music/note-reference';
import { formatPitch, semitoneIndex } from './music/pitch';
import { sightBoard, sightFretCount, sightRanges } from './music/sight-reading';
import { createTheoryAudio } from './music/theory-audio';
import './mixed-quiz.css';

const copy = {
  en: {
    topics: { fret: 'Sight-reading', interval: 'Interval listening', chord: 'Chord listening', scale: 'Scale listening', key: 'Key signatures', rhythm: 'Rhythm', melody: 'Melody' },
    prompts: { fret: 'Find a guitar position that sounds the written note.', interval: 'Play the pair and name the interval.', chord: 'Play the voicing and identify its quality.',
      scale: 'Play the run and choose the scale type.', key: 'Choose the tonic for the requested mode.', rhythm: 'Choose the length in quarter-note beats.', melody: 'Play the fragment, then select the scale degree of its second note.' },
    choices: { major: 'Major', minor: 'Natural minor', harmonic: 'Harmonic minor', melodic: 'Melodic minor', minorPentatonic: 'Minor pentatonic',
      majorPentatonic: 'Major pentatonic', blues: 'Blues', m: 'Minor', dim: 'Diminished', '7': 'Dominant seventh', maj7: 'Major seventh', m7: 'Minor seventh', TT: 'Tritone' } as Record<string, string>,
    count: 'Question count', level: 'Difficulty', common: 'Common', full: 'Expanded', timer: 'Time per question', untimed: 'Untimed', seconds: 's',
    feedback: 'Feedback', instant: 'After each answer', end: 'End of round', start: 'Start round', finish: 'End round', summary: 'Round results',
    retry: 'Retry missed topics', settings: 'New round', score: 'Correct', missed: 'Unanswered', right: 'Correct', wrong: 'Review',
    play: 'Play question', tonic: 'Hear tonic', frets: 'Matching positions', replay: 'Replay correct sound', stop: 'Stop', noAnswer: 'Unanswered', yourAnswer: 'Your answer', expected: 'Answer',
    minor: 'Minor', major: 'Major', staff: 'Guitar staff · Steps from bottom line', board: 'Guitar fretboard', practice: 'Open drill', error: 'Could not play audio.',
  },
  'zh-CN': {
    topics: { fret: '指板视谱', interval: '音程听辨', chord: '和弦听辨', scale: '音阶听辨', key: '调号', rhythm: '节奏时值', melody: '旋律辨识' },
    prompts: { fret: '在指板上找出能弹响谱面音的位置。', interval: '播放两音后选择音程。', chord: '播放指法音响后选择和弦品质。',
      scale: '听完整列后选择音阶类型。', key: '按给定调式选择对应主音。', rhythm: '选择这个记号的四分拍时值。', melody: '听短句后选出第二个音的级数。' },
    choices: { major: '大调', minor: '自然小调', harmonic: '和声小调', melodic: '旋律小调', minorPentatonic: '小调五声',
      majorPentatonic: '大调五声', blues: '布鲁斯', m: '小三和弦', dim: '减三和弦', '7': '属七和弦', maj7: '大七和弦', m7: '小七和弦', TT: '三全音',
      P1: '纯一度', m2: '小二度', M2: '大二度', m3: '小三度', M3: '大三度', P4: '纯四度', P5: '纯五度', m6: '小六度', M6: '大六度',
      m7interval: '小七度', M7: '大七度', P8: '纯八度' } as Record<string, string>,
    count: '题量', level: '难度', common: '常见', full: '扩展', timer: '单题限时', untimed: '不限时', seconds: '秒',
    feedback: '反馈时机', instant: '答后立即看', end: '整轮结束再看', start: '开始本轮', finish: '结束本轮', summary: '本轮结果',
    retry: '重练有错的题型', settings: '新一轮设置', score: '答对', missed: '未答', right: '答对了', wrong: '查看解析',
    play: '播放题目', tonic: '试听主音', frets: '同响弦品', replay: '试听正确项', stop: '停止', noAnswer: '未作答', yourAnswer: '你的答案', expected: '答案',
    minor: '小调', major: '大调', staff: '吉他谱 · 相对底线步数', board: '吉他指板', practice: '打开专项自测', error: '暂时无法播放音频。',
  },
} as const;
const glyphs = { half: '𝅗𝅥', quarter: '♩', dottedQuarter: '♩·', dottedEighth: '♪·', eighth: '♪', sixteenth: '𝅘𝅥𝅯',
  halfRest: '𝄼', quarterRest: '𝄽', eighthRest: '𝄾', sixteenthRest: '𝄿' };
const paths: Record<QuizTopic, string> = { fret: 'sight-reading/', interval: 'interval-drill/', chord: 'chord-drill/', scale: 'scale-drill/',
  key: 'key-signature-drill/', rhythm: 'rhythm-drill/', melody: 'melody-dictation/' };
const fretMap = new Map(sightBoard.filter(({ fret }) => fret <= 12).map((note) => [positionKey(note), note.pitch]));

export default function MixedQuiz({ locale, title, siteRoot, href }: { locale: Locale; title: string; siteRoot: string; href: (target: string) => string }) {
  const c = copy[locale];
  const [topics, setTopics] = useState<QuizTopic[]>(['fret', 'interval', 'key']);
  const [level, setLevel] = useState<QuizLevel>('common');
  const [count, setCount] = useState(5);
  const [limit, setLimit] = useState(0);
  const [instant, setInstant] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [seed, setSeed] = useState(0);
  const [deck, setDeck] = useState<QuizQuestion[]>([]);
  const [run, setRun] = useState<QuizRun>({ index: 0, answers: {} });
  const [finished, setFinished] = useState(false);
  const [choice, setChoice] = useState<string>();
  const [point, setPoint] = useState<StringPosition | null>(null);
  const [playing, setPlaying] = useState<string>();
  const [heard, setHeard] = useState(false);
  const [error, setError] = useState(false);
  const [audio] = useState(() => createTheoryAudio(siteRoot));
  const captured = useRef(-1);
  const question = deck[run.index];
  const mark = run.answers[run.index];
  const marks = [...Object.values(run.answers)];
  const correct = marks.filter((answer) => answer.correct).length;

  useEffect(() => () => audio.dispose(), [audio]);

  useEffect(() => {
    if (!question || finished || !limit || mark) return;
    const deadline = Date.now() + limit * 1000;
    setSeconds(limit);
    const timer = setInterval(() => {
      const next = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSeconds(next);
      if (next === 0) record(null);
    }, 130);
    return () => clearInterval(timer);
  }, [question, limit, finished, mark]);

  function stop() {
    audio.stop();
    setPlaying(undefined);
    setError(false);
  }

  function resetSelection() {
    stop();
    setPoint(null);
    setChoice(undefined);
    setHeard(false);
  }

  function start(selected = topics) {
    if (!selected.length) return;
    resetSelection();
    captured.current = -1;
    setTopics(selected);
    setDeck(makeQuiz(selected, count, level, seed));
    setSeed(seed + 1);
    setRun({ index: 0, answers: {} });
    setFinished(false);
  }

  function record(value: string | null) {
    if (!question || finished || captured.current === run.index) return;
    captured.current = run.index;
    if (instant) stop();
    setRun((current) => recordQuizAnswer(current, run.index, question, value, instant));
    if (!instant) resetSelection();
  }

  function next() {
    resetSelection();
    setRun((current) => current.index === run.index && current.answers[run.index] ? { ...current, index: current.index + 1 } : current);
  }

  function play(question: QuizQuestion, key: string, unlock = false) {
    if (playing === key) { stop(); return; }
    stop();
    if (!question.audio?.length) return;
    setPlaying(key);
    void audio.play(question.audio, 'acoustic', question.topic === 'chord' ? 680 : 370, () => {
      setPlaying(undefined);
      if (unlock) setHeard(true);
    }, () => { stop(); setError(true); });
  }

  function label(item: QuizQuestion, name: string) {
    if (item.topic === 'chord' && name === 'major') return locale === 'en' ? 'Major triad' : '大三和弦';
    if (item.topic === 'interval' && name === 'm7') return c.choices.m7interval ?? 'Minor seventh';
    return c.choices[name] ?? name;
  }

  function explanation(item: QuizQuestion, value?: string | null) {
    const expected = item.options.find((option) => option.id === item.expected);
    const answer = item.options.find((option) => option.id === value);
    return <>
      <p>{c.expected} · {expected && label(item, expected.label)} {item.detail}</p>
      <p>{c.yourAnswer} · {value == null ? c.noAnswer : answer ? label(item, answer.label) : item.topic === 'fret' ? formatPitch(pitchFromMidi(Number(value))) : value}</p>
      {item.topic === 'fret' && <p>{c.frets} · {sightBoard.filter((position) => position.fret <= 12 && String(semitoneIndex(position.pitch)) === item.expected)
        .map((position) => `${stringName(position.string, locale)} ${fretName(position.fret, 0, locale)}`).join(' · ')}</p>}
    </>;
  }

  if (!deck.length) return <main className="site-width drill-page mixed-quiz" id="main-content" tabIndex={-1}>
    <h1>{title}</h1>
    <section className="note-panel mixed-setup">
      <div className="mixed-topics">{quizTopics.map((topic) => <label key={topic}>
        <input type="checkbox" checked={topics.includes(topic)} onChange={(event) =>
          setTopics((current) => event.target.checked ? [...current, topic] : current.filter((item) => item !== topic))} />{c.topics[topic]}
      </label>)}</div>
      <div className="drill-controls">
        <label>{c.count}<select value={count} onChange={(event) => setCount(Number(event.target.value))}>{[5, 10, 15].map((value) => <option key={value}>{value}</option>)}</select></label>
        <label>{c.level}<select value={level} onChange={(event) => setLevel(event.target.value as QuizLevel)}><option value="common">{c.common}</option><option value="full">{c.full}</option></select></label>
        <label>{c.timer}<select value={limit} onChange={(event) => setLimit(Number(event.target.value))}>
          <option value={0}>{c.untimed}</option>{[15, 30, 60].map((value) => <option key={value} value={value}>{value} {c.seconds}</option>)}</select></label>
        <label>{c.feedback}<select value={String(instant)} onChange={(event) => setInstant(event.target.value === 'true')}>
          <option value="false">{c.end}</option><option value="true">{c.instant}</option></select></label>
        <button disabled={!topics.length} onClick={() => start()}>{c.start}</button>
      </div>
    </section>
  </main>;

  if (finished || !question) {
    const breakdown = quizBreakdown(deck, run);
    const needed = breakdown.filter((entry) => entry.correct !== entry.total).map(({ topic }) => topic);
    return <main className="site-width drill-page mixed-quiz" id="main-content" tabIndex={-1}>
      <div className="drill-header"><h1>{c.summary}</h1><div className="drill-progress"><span>{c.score} <strong>{correct}/{deck.length}</strong></span></div></div>
      <section className="note-panel">
        <div className="mixed-breakdown">{breakdown.map((entry) => <div key={entry.topic}>
          <strong>{c.topics[entry.topic]}</strong><span>{c.score} {entry.correct}/{entry.total}</span><small>{c.missed} {entry.missed}</small>
        </div>)}</div>
        <div className="drill-picks"><button disabled={!needed.length} onClick={() => start(needed)}>{c.retry}</button>
          <button onClick={() => { resetSelection(); setDeck([]); setFinished(false); }}>{c.settings}</button></div>
      </section>
      <section className="note-panel mixed-review">
        {deck.map((item, index) => {
          const answer = run.answers[index];
          return <details key={index}><summary>{index + 1} · {c.topics[item.topic]} · {answer?.correct ? c.right : answer?.value == null ? c.noAnswer : c.wrong}</summary>
            {explanation(item, answer?.value)}
            <div className="drill-picks">
              {item.audio && <button onClick={() => play(item, String(index))}>{playing === String(index) ? c.stop : c.replay}</button>}
              <a href={href(paths[item.topic])}>{c.practice} ↗</a>
            </div>
          </details>;
        })}
        {error && <p role="alert">{c.error}</p>}
      </section>
    </main>;
  }

  const feedback = mark && <div className="drill-result" data-correct={mark.correct} role="status">
    <strong>{mark.correct ? c.right : mark.value === null ? c.noAnswer : c.wrong}</strong>
    {explanation(question, mark.value)}
    <div className="drill-picks"><a href={href(paths[question.topic])}>{c.practice} ↗</a></div>
  </div>;

  return <DrillFrame locale={locale} title={title} number={run.index + 1} answered={marks.length} correct={correct}
    showScore={instant} resetLabel={c.finish} feedback={feedback} canSubmit={choice !== undefined && (!question.audio || heard)}
    onSubmit={() => { if (choice !== undefined && (!question.audio || heard)) record(choice); }}
    onNext={next} onReset={() => { stop(); setFinished(true); }}
    controls={<div className="mixed-clock"><strong>{run.index + 1} / {deck.length}</strong>{limit > 0 && <span>{seconds} {c.seconds}</span>}</div>}>
    <section className="note-panel mixed-question">
      <div className="note-head"><h2>{c.topics[question.topic]}{question.topic === 'key' ? ' · ' + (question.minor ? c.minor : c.major) : ''}</h2>
        {question.audio && <div className="drill-picks">
          {question.topic === 'melody' && question.note && <button onClick={() => play({ ...question, audio: [{ pitch: question.note!, delay: 0 }] }, 'tonic')}>
            {playing === 'tonic' ? c.stop : c.tonic}</button>}
          <button onClick={() => play(question, 'active', true)}>{playing === 'active' ? c.stop : c.play}</button>
        </div>}
      </div>
      <p>{c.prompts[question.topic]}</p>
      {question.signature && <KeySignatureStaff clef="treble" marks={question.signature}
        label={question.signature.map(({ name }) => name).join(' · ') || '0'} />}
      {question.rhythm && <div className="mixed-rhythm">{glyphs[question.rhythm]}</div>}
      {question.topic === 'fret' && question.note && <>
        <StaffDiagram clef="guitar" notes={[question.note]} range={sightRanges.usual}
          label={`${c.staff} ${staffStep(question.note, 'guitar')}${question.note.accidental === -1 ? ' · ♭' : question.note.accidental === 1 ? ' · ♯' : ''}`} />
        <FretboardGrid locale={locale} title={c.board} instrument="acoustic" stringCount={6} capo={0} fretCount={sightFretCount}
          lastFret={12} pitches={fretMap} selection={point} hidePitch={!mark}
          matchKeys={mark ? new Set([...fretMap].filter(([, note]) => String(semitoneIndex(note)) === question.expected).map(([key]) => key)) : undefined}
          onSelect={(value, pitch) => { if (!mark) { setPoint(value); setChoice(String(semitoneIndex(pitch))); } }} />
      </>}
      {question.options.length > 0 && <div className="drill-picks mixed-options">{question.options.map((option) => <button key={option.id}
        aria-pressed={choice === option.id} disabled={!!mark || !!question.audio && !heard} onClick={() => setChoice(option.id)}>{label(question, option.label)}</button>)}</div>}
      {error && <p role="alert">{c.error}</p>}
    </section>
  </DrillFrame>;
}
