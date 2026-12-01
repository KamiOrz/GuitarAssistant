import { useEffect, useRef, useState } from 'react';
import { DrillFrame } from './DrillFrame';
import { FretboardGrid, focusFretCell, fretName, stringName } from './FretboardGrid';
import type { Locale } from './locale';
import { findPositions, positionKey, type StringPosition } from './music/fretboard';
import { createNotePlayer } from './music/note-player';
import { pitchFromStaff, referenceClefs, staffStep, staffWritten, type ReferenceClef } from './music/note-reference';
import { formatPitch, sameSpelling, type Accidental, type NoteLetter, type SpelledPitch } from './music/pitch';
import { firstSightNote, sightBoard, sightFretCount, sightGrade, sightPool, sightRanges, type SightMode, type SightRange } from './music/sight-reading';
import './sight-reading.css';

const content = {
  en: {
    mode: 'Exercise', fret: 'Find the fret', name: 'Name the note', staff: 'Write the note', clef: 'Clef', range: 'Staff range',
    ranges: { staff: 'Five lines', usual: 'Typical range', ledger: 'Extra ledger lines' },
    clefs: { guitar: 'Guitar treble', treble: 'Concert treble', bass: 'Bass', alto: 'Alto', tenor: 'Tenor' },
    notes: 'Notes', natural: 'Naturals', chromatic: 'Accidentals', fretRange: 'Frets', question: 'Read the staff',
    fretTask: 'Choose a guitar position that sounds this note.', nameTask: 'Choose the sounding note’s spelling and octave.',
    staffTask: 'Place this sounding note on the staff and select its accidental.',
    letter: 'Letter', choose: 'Choose a letter', accidental: 'Accidental', octave: 'Octave', position: 'Your selection', board: 'Acoustic guitar',
    right: 'Correct', wrong: 'Check this note', sound: 'Sounding pitch', spelling: 'Spelling', written: 'Written pitch',
    yes: 'Correct', no: 'Different', hear: 'Hear correct pitch', answer: 'Your note', valid: 'Matching frets', audioError: 'Could not play this pitch.',
    onStaff: 'Staff step from bottom line',
  },
  'zh-CN': {
    mode: '题型', fret: '读谱找弦品', name: '读谱认音', staff: '看音填谱', clef: '谱号', range: '出题范围',
    ranges: { staff: '谱内', usual: '常用音域', ledger: '含更多加线' },
    clefs: { guitar: '吉他高音谱号', treble: '实响高音谱号', bass: '低音谱号', alto: '中音谱号', tenor: '次中音谱号' },
    notes: '临时记号', natural: '自然音', chromatic: '带升降号', fretRange: '指板品位', question: '读谱',
    fretTask: '在指板上选一个能弹出此音的位置。', nameTask: '选择实响的字母、升降号及八度。',
    staffTask: '把这个实响音填到谱表，选对临时记号。', letter: '字母', choose: '选择字母', accidental: '升降号', octave: '八度',
    position: '你的落点', board: '木吉他指板', right: '答对了', wrong: '核对这个音', sound: '实响', spelling: '拼写',
    written: '谱面音名', yes: '正确', no: '有差异', hear: '试听正确音', answer: '你的答案', valid: '正确弦品', audioError: '暂时无法播放这个音。',
    onStaff: '相对谱表底线的线间步数',
  },
} as const;
const letters: readonly NoteLetter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const signs = ['𝄫', '♭', '♮', '♯', '𝄪'];
const clefs = { guitar: '𝄞', treble: '𝄞', bass: '𝄢', alto: '𝄡', tenor: '𝄡' };
const clefAnchor = { guitar: 2, treble: 2, bass: 6, alto: 4, tenor: 6 };
const pitches = new Map(sightBoard.map((note) => [positionKey(note), note.pitch]));

function Staff({ clef, note, range, label, onChange }: {
  clef: ReferenceClef; note?: SpelledPitch; range: SightRange; label: string; onChange?: (step: number) => void;
}) {
  const [lowest, highest] = sightRanges[range];
  const bottom = Math.min(-3, lowest - 1);
  const top = Math.max(11, highest + 1);
  const unit = 152 / (top - bottom);
  const y = (step: number) => 16 + (top - step) * unit;
  const clefSize = unit * (clef === 'guitar' || clef === 'treble' ? 6.3 : 5.2);
  const line = note ? staffStep(note, clef) : undefined;
  const ledger = line === undefined ? [] : Array.from({ length: Math.abs(line) + 1 }, (_, i) => i * 2 * Math.sign(line))
    .filter((step) => line < 0 ? step <= -2 && step >= line : step >= 10 && step <= line);
  const renderLines = <>
    {[0, 2, 4, 6, 8].map((step) => <span key={step} className="note-staff-line" style={{ top: y(step) }} />)}
    <b className="sight-clef" data-clef={clef} style={{ top: y(clefAnchor[clef]), fontSize: clefSize }}>{clefs[clef]}{clef === 'guitar' && <sub>8</sub>}</b>
    {ledger.map((step) => <span key={step} className="note-ledger" style={{ top: y(step) }} />)}
    {note && line !== undefined && <span className="note-headmark" style={{ top: y(line) }}>{note.accidental === 0 ? '' : signs[note.accidental + 2]}</span>}
  </>;
  const choose = (step: number) => onChange?.(Math.min(highest, Math.max(lowest, step)));
  if (!onChange) return <div className="note-staff sight-staff" role="img" aria-label={label}>{renderLines}</div>;
  return <button type="button" className="note-staff sight-staff" aria-label={label}
    onClick={(event) => choose(event.detail ? Math.round(top - (event.clientY - event.currentTarget.getBoundingClientRect().top - 17) / unit) : line ?? 4)}
    onKeyDown={(event) => {
      if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
        event.preventDefault();
        choose((line ?? 4) + (event.key === 'ArrowUp' ? 1 : -1));
      }
    }}>{renderLines}</button>;
}

type Settings = { mode: SightMode; clef: ReferenceClef; range: SightRange; chromatic: boolean; lastFret: number };
type Grade = ReturnType<typeof sightGrade>;

export default function SightReading({ locale, title, siteRoot }: { locale: Locale; title: string; siteRoot: string }) {
  const c = content[locale];
  const [settings, setSettings] = useState<Settings>({ mode: 'fret', clef: 'guitar', range: 'usual', chromatic: false, lastFret: 12 });
  const { mode, clef, range, chromatic, lastFret } = settings;
  const pool = sightPool(clef, range, mode, chromatic, lastFret);
  const [question, setQuestion] = useState(() => firstSightNote(pool, clef));
  const [number, setNumber] = useState(1);
  const [score, setScore] = useState({ answered: 0, correct: 0 });
  const [result, setResult] = useState<Grade>();
  const submitted = useRef(false);
  const [point, setPoint] = useState<StringPosition | null>(null);
  const [name, setName] = useState<{ letter: NoteLetter | ''; accidental: Accidental; octave: number }>({ letter: '', accidental: 0, octave: 4 });
  const [line, setLine] = useState<number>();
  const [sign, setSign] = useState<Accidental>(0);
  const [error, setError] = useState(false);
  const [audio] = useState(() => createNotePlayer(siteRoot));
  const board = useRef<HTMLDivElement>(null);

  useEffect(() => () => audio.dispose(), [audio]);

  const selectedPitch = mode === 'fret' ? point && pitches.get(positionKey(point))
    : mode === 'name' ? name.letter && { ...name, letter: name.letter } : line === undefined ? undefined : pitchFromStaff(line, clef, sign);
  const matches = result ? findPositions(sightBoard.filter((note) => note.fret <= lastFret), question, false) : [];
  const answerStaffLabel = selectedPitch ? `${c.position} · ${c.onStaff} ${staffStep(selectedPitch, clef)}` : c.position;

  function clear() {
    audio.stop();
    submitted.current = false;
    setResult(undefined);
    setPoint(null);
    setLine(undefined);
    setSign(0);
    setName({ letter: '', accidental: 0, octave: 4 });
    setError(false);
  }

  function reset(next: Settings) {
    clear();
    setSettings(next);
    setScore({ answered: 0, correct: 0 });
    setNumber(1);
    setQuestion(firstSightNote(sightPool(next.clef, next.range, next.mode, next.chromatic, next.lastFret), next.clef));
  }

  function next() {
    const choices = pool.filter((note) => !sameSpelling(note, question));
    clear();
    setQuestion(choices.length ? choices[Math.floor(Math.random() * choices.length)] : question);
    setNumber((value) => value + 1);
  }

  function check() {
    if (!selectedPitch || submitted.current) return;
    submitted.current = true;
    const grade = sightGrade(mode, question, selectedPitch);
    setResult(grade);
    setScore((value) => ({ answered: value.answered + 1, correct: value.correct + Number(grade.correct) }));
  }

  function hear() {
    setError(false);
    void audio.play(question, 'acoustic').catch(() => setError(true));
  }

  const signOptions = signs.map((symbol, index) => <option key={symbol} value={index - 2}>{symbol}</option>);
  const feedback = result && <div className="drill-result" data-correct={result.correct} role="status">
    <strong>{result.correct ? c.right : c.wrong}</strong>
    <p>{c.written} {formatPitch(staffWritten(question, clef))} · {c.sound} {formatPitch(question)} · {c.answer} {selectedPitch && formatPitch(selectedPitch)}</p>
    {mode !== 'fret' && <p>{c.sound} {result.sound ? c.yes : c.no} · {c.spelling} {result.spelling ? c.yes : c.no}</p>}
    <div className="drill-picks"><button onClick={hear}>{c.hear}</button></div>
    {error && <small>{c.audioError}</small>}
  </div>;

  return <DrillFrame locale={locale} title={title} number={number} answered={score.answered} correct={score.correct}
    feedback={feedback} canSubmit={Boolean(selectedPitch)} onSubmit={check} onNext={next} onReset={() => reset(settings)}
    controls={<>
      <label>{c.mode}<select value={mode} onChange={(event) => reset({ ...settings, mode: event.target.value as SightMode })}>
        {(['fret', 'name', 'staff'] as const).map((value) => <option key={value} value={value}>{c[value]}</option>)}</select></label>
      <label>{c.clef}<select value={clef} onChange={(event) => reset({ ...settings, clef: event.target.value as ReferenceClef })}>
        {referenceClefs.map((value) => <option key={value} value={value}>{c.clefs[value]}</option>)}</select></label>
      <label>{c.range}<select value={range} onChange={(event) => reset({ ...settings, range: event.target.value as SightRange })}>
        {(Object.keys(sightRanges) as SightRange[]).map((value) => <option key={value} value={value}>{c.ranges[value]}</option>)}</select></label>
      <label>{c.notes}<select value={String(chromatic)} onChange={(event) => reset({ ...settings, chromatic: event.target.value === 'true' })}>
        <option value="false">{c.natural}</option><option value="true">{c.chromatic}</option></select></label>
      {mode === 'fret' && <label>{c.fretRange}<select value={lastFret} onChange={(event) => reset({ ...settings, lastFret: Number(event.target.value) })}>
        {[12, sightFretCount].map((value) => <option key={value} value={value}>0–{value}</option>)}</select></label>}
    </>}>
    <section className="note-panel sight-question">
      <h2>{mode === 'staff' ? formatPitch(question) : c.question}</h2>
      <p>{mode === 'staff' ? c.staffTask : mode === 'name' ? c.nameTask : c.fretTask}</p>
      {(mode !== 'staff' || result) && <Staff clef={clef} note={question} range={range}
        label={`${c.clefs[clef]} · ${c.onStaff} ${staffStep(question, clef)}${question.accidental ? ' · ' + signs[question.accidental + 2] : ''}`} />}
      {mode === 'staff' && <>
        <Staff clef={clef} note={line === undefined ? undefined : pitchFromStaff(line, clef, sign)} range={range}
          label={answerStaffLabel} onChange={result ? undefined : setLine} />
        {!result && <label>{c.accidental}<select value={sign} onChange={(event) => setSign(Number(event.target.value) as Accidental)}>{signOptions}</select></label>}
      </>}
      {mode === 'name' && <div className="drill-picks">
        <label>{c.letter}<select disabled={!!result} value={name.letter} onChange={(event) => setName({ ...name, letter: event.target.value as NoteLetter })}>
          <option value="">{c.choose}</option>{letters.map((letter) => <option key={letter}>{letter}</option>)}</select></label>
        <label>{c.accidental}<select disabled={!!result} value={name.accidental} onChange={(event) => setName({ ...name, accidental: Number(event.target.value) as Accidental })}>{signOptions}</select></label>
        <label>{c.octave}<select disabled={!!result} value={name.octave} onChange={(event) => setName({ ...name, octave: Number(event.target.value) })}>
          {[0, 1, 2, 3, 4, 5, 6, 7].map((octave) => <option key={octave}>{octave}</option>)}</select></label>
      </div>}
    </section>
    {mode === 'fret' && <section className="note-panel sight-board" data-correct={result?.correct}>
      <h2>{c.board}</h2>
      <FretboardGrid locale={locale} title={c.board} instrument="acoustic" fretCount={sightFretCount}
        lastFret={lastFret} stringCount={6} capo={0} pitches={pitches} selection={point} hidePitch={!result}
        matchKeys={new Set(matches.map(positionKey))} boardRef={board}
        onSelect={(position) => { if (!result) setPoint(position); }} />
      {point && <p>{c.position} · {stringName(point.string, locale)} · {fretName(point.fret, 0, locale)}</p>}
      {matches.length > 0 && <div className="drill-picks" aria-label={c.valid}>{matches.map((match) =>
        <button key={positionKey(match)} onClick={() => { focusFretCell(board.current, match); hear(); }}>
          {stringName(match.string, locale)} · {fretName(match.fret, 0, locale)}
        </button>)}</div>}
    </section>}
  </DrillFrame>;
}
