import { useEffect, useRef, useState } from 'react';
import { DrillFrame } from './DrillFrame';
import { FretboardGrid, type FretboardMark } from './FretboardGrid';
import type { Locale } from './locale';
import { fretboardNotes, instruments, positionKey, type StringPosition } from './music/fretboard';
import { standardTuning } from './music/guitar';
import { formatPitch, noteName, pitchClass, sameSpelling, type SpelledPitch } from './music/pitch';
import { compareScaleTypes, gradeScaleMissing, scaleDrillFamilies, scaleDrillNotes, scaleDrillQuestion, scaleMissingChoices, scaleOrderChoices, scaleOrderMatches, type ScaleDrillFamily, type ScaleDrillMode } from './music/scale-drill';
import { createScale, scalePositions, type ScaleType } from './music/scales';
import { createTheoryAudio, type TheorySound } from './music/theory-audio';
import './scale-drill.css';

const labels = {
  en: {
    mode: 'Exercise', family: 'Scale family', pentatonic: 'Pentatonic and blues', majorMinor: 'Major and minor', modes: 'Modes',
    hear: 'Hear the scale', complete: 'Fill the missing note', order: 'Put notes in order', voice: 'Sound', acoustic: 'Acoustic guitar', piano: 'Piano',
    play: 'Play question', reference: 'Hear tonic', stop: 'Stop', tonic: 'Tonic', remove: 'Undo last note', replay: 'Hear correct scale', compare: 'Hear your answer',
    wrong: 'Check the scale', right: 'Correct', answer: 'Your answer', missing: 'Missing from your answer', extra: 'Extra in your answer',
    sound: 'Sounding pitch', spelling: 'Spelling', correct: 'Correct', different: 'Different', error: 'Could not play audio.',
    board: 'Scale positions', open: 'Open scale patterns', unknown: 'Missing note',
    prompt: { hear: 'Listen, then choose the scale type.', complete: 'Choose the note that fits the open slot.', order: 'Choose the remaining notes from low to high.' },
    names: { major: 'Major', minor: 'Natural minor', harmonic: 'Harmonic minor', melodic: 'Melodic minor', majorPentatonic: 'Major pentatonic',
      minorPentatonic: 'Minor pentatonic', blues: 'Blues', dorian: 'Dorian', phrygian: 'Phrygian', lydian: 'Lydian', mixolydian: 'Mixolydian', locrian: 'Locrian' },
  },
  'zh-CN': {
    mode: '题型', family: '音阶组', pentatonic: '五声和布鲁斯', majorMinor: '大调和小调', modes: '调式',
    hear: '听辨音阶', complete: '补音', order: '按音高排序', voice: '音色', acoustic: '木吉他', piano: '钢琴',
    play: '播放题目', reference: '试听主音', stop: '停止', tonic: '主音', remove: '撤销最后一音', replay: '试听正确音阶', compare: '试听你的答案',
    wrong: '核对音阶', right: '答对了', answer: '你的答案', missing: '缺少', extra: '多出',
    sound: '实响', spelling: '拼写', correct: '正确', different: '有差异', error: '暂时无法播放音频。',
    board: '音阶弦品', open: '打开音阶指型', unknown: '缺音',
    prompt: { hear: '先听，再选你听到的音阶。', complete: '选择空位上对应的音名。', order: '从低到高选出剩下的音。' },
    names: { major: '大调', minor: '自然小调', harmonic: '和声小调', melodic: '旋律小调', majorPentatonic: '大调五声',
      minorPentatonic: '小调五声', blues: '布鲁斯', dorian: '多利亚', phrygian: '弗里几亚', lydian: '利底亚', mixolydian: '混合利底亚', locrian: '洛克里亚' },
  },
} as const;

const fretCount = instruments.acoustic.defaultFretCount;
const viewFrets = 12;
const basePitches = new Map(fretboardNotes(standardTuning, viewFrets, 0).map((point) => [positionKey(point), point.pitch]));
const degrees = (degree: string) => degree.replaceAll('b', '♭').replaceAll('#', '♯');

export default function ScaleDrill({ locale, title, siteRoot, href }: {
  locale: Locale; title: string; siteRoot: string; href: (target: string) => string;
}) {
  const c = labels[locale];
  const [mode, setMode] = useState<ScaleDrillMode>('hear');
  const [family, setFamily] = useState<ScaleDrillFamily>('pentatonic');
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState({ answered: 0, correct: 0 });
  const [type, setType] = useState<ScaleType>();
  const [note, setNote] = useState<SpelledPitch>();
  const [order, setOrder] = useState<SpelledPitch[]>([]);
  const [checked, setChecked] = useState<boolean>();
  const [voice, setVoice] = useState<TheorySound>('acoustic');
  const [heard, setHeard] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const [point, setPoint] = useState<StringPosition | null>(null);
  const [focused, setFocused] = useState<number>();
  const [audio] = useState(() => createTheoryAudio(siteRoot));
  const submitted = useRef(false);
  const question = scaleDrillQuestion(index, family, mode);
  const { scale, tonic, notes, missing } = question;
  const root = noteName(tonic);
  const expected = scaleDrillNotes(scale, tonic.octave);
  const diff = checked !== undefined && type ? compareScaleTypes(root, scale.type, type) : undefined;
  const fillGrade = checked !== undefined && note ? gradeScaleMissing(notes[missing], note) : undefined;
  const matchedOrder = checked !== undefined && mode === 'order' ? scaleOrderMatches(notes.slice(1), order) : undefined;
  const routeLink = new URLSearchParams({ root, type: scale.type });

  useEffect(() => () => audio.dispose(), [audio]);

  function stop() {
    audio.stop();
    setPlaying(false);
    setError(false);
  }

  function play(pitches: readonly SpelledPitch[], question = false, one = false) {
    if (playing && !one) { stop(); return; }
    setError(false);
    setPlaying(!one);
    void audio.play(pitches.map((pitch, i) => ({ pitch, delay: i * 245 })), voice, one ? 580 : 215, () => {
      setPlaying(false);
      if (question) setHeard(true);
    }, () => { stop(); setError(true); });
  }

  function clear() {
    stop();
    submitted.current = false;
    setChecked(undefined);
    setType(undefined);
    setNote(undefined);
    setOrder([]);
    setPoint(null);
    setFocused(undefined);
    setHeard(false);
  }

  function restart() {
    clear();
    setIndex(0);
    setScore({ answered: 0, correct: 0 });
  }

  const canSubmit = mode === 'hear' ? heard && !!type : mode === 'complete' ? !!note : order.length === notes.length - 1;
  function submit() {
    if (!canSubmit || submitted.current) return;
    submitted.current = true;
    const correct = mode === 'hear' ? type === scale.type : mode === 'complete' ? sameSpelling(notes[missing], note!)
      : scaleOrderMatches(notes.slice(1), order).every(Boolean);
    setChecked(correct);
    setScore((current) => ({ answered: current.answered + 1, correct: current.correct + Number(correct) }));
  }

  function hearAnswer() {
    if (mode === 'hear' && type) play(scaleDrillNotes(createScale(root, type), tonic.octave));
    else if (mode === 'complete' && note) play(expected.map((pitch, i) => i === missing ? note : pitch));
    else if (mode === 'order') play([tonic, ...order, expected.at(-1)!]);
  }

  function chooseTone(pitch: SpelledPitch) {
    setFocused(pitchClass(pitch));
    setPoint(null);
    play([pitch], false, true);
  }

  const marks = new Map<string, FretboardMark>();
  const boardPitches = new Map(basePitches);
  if (checked !== undefined) for (const position of scalePositions(scale, viewFrets)) {
    const key = positionKey(position);
    boardPitches.set(key, position.pitch);
    marks.set(key, {
      label: noteName(position.pitch), detail: degrees(position.degree), tonic: position.degree === '1',
      region: focused === pitchClass(position.pitch) ? 'current' : undefined,
    });
  }

  const feedback = checked !== undefined && <div className="drill-result" role="status" data-correct={checked}>
    <strong>{checked ? c.right : c.wrong}</strong>
    <p>{root} · {c.names[scale.type]} · {notes.map(noteName).join(' · ')}</p>
    {diff && type && <><p>{c.answer} · {c.names[type]}</p><p>
      {c.missing} {diff.missing.map(({ degree, pitch }) => `${noteName(pitch)} (${degrees(degree)})`).join(' · ') || '—'}
      {' · '}{c.extra} {diff.extra.map(({ degree, pitch }) => `${noteName(pitch)} (${degrees(degree)})`).join(' · ') || '—'}
    </p></>}
    {fillGrade && note && <p>{c.answer} {noteName(note)} · {c.sound} {fillGrade.sound ? c.correct : c.different} · {c.spelling} {fillGrade.spelling ? c.correct : c.different}</p>}
    <div className="drill-picks"><button onClick={() => play(expected)}>{playing ? c.stop : c.replay}</button><button onClick={hearAnswer}>{c.compare}</button>
      <a href={href(`scales/?${routeLink}`)}>{c.open} ↗</a></div>
  </div>;

  return <DrillFrame title={title} locale={locale} number={index + 1} answered={score.answered} correct={score.correct}
    feedback={feedback || undefined} canSubmit={canSubmit} onSubmit={submit} onNext={() => { clear(); setIndex((value) => value + 1); }} onReset={restart}
    controls={<>
      <label>{c.mode}<select value={mode} onChange={(event) => { restart(); setMode(event.target.value as ScaleDrillMode); }}>
        {(['hear', 'complete', 'order'] as const).map((value) => <option key={value} value={value}>{c[value]}</option>)}</select></label>
      <label>{c.family}<select value={family} onChange={(event) => { restart(); setFamily(event.target.value as ScaleDrillFamily); }}>
        {(Object.keys(scaleDrillFamilies) as ScaleDrillFamily[]).map((value) => <option key={value} value={value}>{c[value]}</option>)}</select></label>
      <label>{c.voice}<select value={voice} onChange={(event) => { stop(); setVoice(event.target.value as TheorySound); }}>
        <option value="acoustic">{c.acoustic}</option><option value="piano">{c.piano}</option></select></label>
    </>}>
    <section className="note-panel scale-drill-question">
      <div className="note-head"><h2>{c[mode]} · {formatPitch(tonic)}</h2><div className="drill-picks">
        <button onClick={() => play([tonic], false, true)}>{c.reference}</button>
        {(mode === 'hear' || checked !== undefined) && <button onClick={() => play(expected, true)}>{playing ? c.stop : c.play}</button>}
      </div></div>
      <p>{c.prompt[mode]}</p>
      {mode === 'hear' && <div className="drill-picks">{scaleDrillFamilies[family].map((option) => <button key={option} aria-pressed={type === option}
        disabled={!heard || checked !== undefined} onClick={() => setType(option)}>{c.names[option]}</button>)}</div>}
      {mode === 'complete' && <>
        <strong>{c.names[scale.type]}</strong>
        <div className="scale-drill-slots">{notes.map((pitch, i) => <span key={i} data-slot={i === missing}>
          {i === missing && checked === undefined ? note ? noteName(note) : <b aria-label={c.unknown}>?</b> : noteName(pitch)}</span>)}</div>
        <div className="drill-picks">{scaleMissingChoices(notes[missing]).map((pitch) => <button key={formatPitch(pitch)}
          disabled={checked !== undefined} aria-pressed={!!note && sameSpelling(note, pitch)} onClick={() => setNote(pitch)}>{noteName(pitch)}</button>)}</div>
      </>}
      {mode === 'order' && <>
        <div className="scale-drill-slots"><span>{root}</span>{notes.slice(1).map((_, i) => <span key={i} data-match={matchedOrder?.[i]}>
          {order[i] ? noteName(order[i]) : '—'}</span>)}</div>
        <div className="drill-picks">{scaleOrderChoices(notes).map((pitch) => <button key={formatPitch(pitch)}
          disabled={checked !== undefined || order.some((other) => sameSpelling(other, pitch))}
          onClick={() => setOrder((current) => [...current, pitch])}>{noteName(pitch)}</button>)}
          <button disabled={checked !== undefined || order.length === 0} onClick={() => setOrder((current) => current.slice(0, -1))}>{c.remove}</button>
        </div>
      </>}
      {error && <p role="alert">{c.error}</p>}
    </section>
    {checked !== undefined && <section className="note-panel scale-drill-board">
      <h2>{c.board}</h2>
      <div className="drill-picks">{scale.tones.map(({ degree }, i) => <button key={degree} aria-pressed={focused === pitchClass(notes[i])}
        onClick={() => chooseTone(notes[i])}>{degrees(degree)} · {noteName(notes[i])}</button>)}</div>
      <FretboardGrid locale={locale} title={c.board} instrument="acoustic" fretCount={fretCount} lastFret={viewFrets}
        stringCount={6} capo={0} pitches={boardPitches} marks={marks} selection={point}
        onSelect={(position, pitch) => { chooseTone(pitch); setPoint(position); }} />
    </section>}
  </DrillFrame>;
}
