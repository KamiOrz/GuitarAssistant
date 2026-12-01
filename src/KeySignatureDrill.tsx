import { useRef, useState } from 'react';
import { DrillFrame } from './DrillFrame';
import { KeySignatureStaff } from './KeySignatureStaff';
import type { Locale } from './locale';
import { gradeSignature, initialSignatureSettings, signatureAttempt, signatureDrillKeys, signatureDrillQuestion, signatureLetters, type Sign, type SignatureDrillMode, type SignatureLetter, type SignatureMode, type SignatureRange } from './music/key-signature-drill';
import { keyChords, signatureMarks, type Clef } from './music/key-signatures';
import './key-signature-drill.css';

const labels = {
  en: {
    mode: 'Exercise', read: 'Read a key signature', write: 'Write a key signature', relative: 'Find the relative key', keyMode: 'Key mode',
    major: 'Major', minor: 'Minor', clef: 'Clef', level: 'Range', common: 'Up to three signs', full: 'All key signatures',
    clefs: { treble: 'Treble', bass: 'Bass', alto: 'Alto', tenor: 'Tenor' },
    readPrompt: 'Choose the tonic for the indicated mode.', writePrompt: 'Choose an accidental, then enter the note letters in score order.',
    relativePrompt: 'Choose the key in the other mode with the same key signature.',
    sharp: 'Sharps', flat: 'Flats', neither: 'No signs', sign: 'Accidental', letters: 'Accidental order', undo: 'Undo last sign', clear: 'Clear',
    key: 'Your key', right: 'Correct', wrong: 'Check the key signature', correct: 'Correct signature', your: 'Your answer', pair: 'Relative keys',
    circle: 'Open circle of fifths', chords: 'Open tonic chord', scale: 'Open scale patterns', empty: '—',
  },
  'zh-CN': {
    mode: '题型', read: '看谱识调', write: '写调号', relative: '找关系调', keyMode: '给定调式',
    major: '大调', minor: '小调', clef: '谱号', level: '出题范围', common: '三升三降以内', full: '全部调号',
    clefs: { treble: '高音谱号', bass: '低音谱号', alto: '中音谱号', tenor: '次中音谱号' },
    readPrompt: '按题目指定的调式，选出对应主音。', writePrompt: '先选升降类型，再按谱面顺序填入音名。',
    relativePrompt: '选出另一种调式里使用同一调号的调。',
    sharp: '升号', flat: '降号', neither: '无升降号', sign: '记号类型', letters: '升降顺序', undo: '撤销最后一项', clear: '清空',
    key: '你的调名', right: '答对了', wrong: '核对调号', correct: '正确调号', your: '你的答案', pair: '关系调',
    circle: '打开五度圈', chords: '打开主和弦', scale: '打开音阶指型', empty: '—',
  },
} as const;
const signs = [-1, 0, 1] as const;
const clefs = ['treble', 'bass', 'alto', 'tenor'] as const;
const exerciseModes = ['read', 'write', 'relative'] as const;

export default function KeySignatureDrill({ locale, title, href }: { locale: Locale; title: string; href: (target: string) => string }) {
  const c = labels[locale];
  const [initial] = useState(() => initialSignatureSettings(new URLSearchParams(window.location.search)));
  const [mode, setMode] = useState<SignatureDrillMode>('read');
  const [level, setLevel] = useState<SignatureRange>(initial.level);
  const [keyMode, setKeyMode] = useState<SignatureMode>(initial.mode);
  const [clef, setClef] = useState<Clef>('treble');
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState({ answered: 0, correct: 0 });
  const [guess, setGuess] = useState<number>();
  const [sign, setSign] = useState<Sign>();
  const [letters, setLetters] = useState<SignatureLetter[]>([]);
  const [checked, setChecked] = useState<boolean>();
  const submitted = useRef(false);

  const question = signatureDrillQuestion(index, level, initial.fifths);
  const options = signatureDrillKeys(level);
  const targetMode = mode !== 'relative' ? keyMode : keyMode === 'major' ? 'minor' : 'major';
  const correctMarks = signatureMarks(question, clef);
  const typedMarks = signatureAttempt(sign ?? 0, letters, clef);
  const symbol = sign === -1 ? '♭' : sign === 1 ? '♯' : '';
  const canSubmit = mode === 'write' ? sign === 0 || sign !== undefined && letters.length > 0 : guess !== undefined;
  const voiceMode = c[targetMode];

  function clear() {
    setGuess(undefined);
    setSign(undefined);
    setLetters([]);
    setChecked(undefined);
    submitted.current = false;
  }

  function restart() {
    clear();
    setIndex(0);
    setScore({ answered: 0, correct: 0 });
  }

  function submit() {
    if (!canSubmit || submitted.current) return;
    submitted.current = true;
    const correct = mode === 'write' ? gradeSignature(question, sign!, letters, clef).correct : question.fifths === guess;
    setChecked(correct);
    setScore((current) => ({ answered: current.answered + 1, correct: current.correct + Number(correct) }));
  }

  const tonic = question[targetMode];
  const query = new URLSearchParams({ key: String(question.fifths), mode: targetMode });
  const summary = (marks: ReturnType<typeof signatureMarks>) => marks.length ? marks.map(({ name }) => name).join(' · ') : c.neither;
  const feedback = checked !== undefined && <div className="drill-result" data-correct={checked} role="status">
    <strong>{checked ? c.right : c.wrong}</strong>
    <p>{tonic} {voiceMode} · {c.correct} {summary(correctMarks)}</p>
    <p>{c.pair} · {question.major} {c.major} / {question.minor} {c.minor}</p>
    {mode === 'write' && <div className="signature-drill-order">{gradeSignature(question, sign!, letters, clef).items.map((mark, i) =>
      <span data-match={mark.correct} key={i}>{mark.actual ?? c.empty} → {mark.expected ?? c.empty}</span>)}</div>}
    {mode !== 'write' && <p>{c.your} · {options.find(({ fifths }) => fifths === guess)?.[targetMode]} {voiceMode}</p>}
    <div className="drill-picks">
      <a href={href(`circle-of-fifths/?${query}`)}>{c.circle} ↗</a>
      <a href={href(`chords/?${new URLSearchParams({ chord: keyChords(question, targetMode, false)[0].symbol })}`)}>{c.chords} ↗</a>
      <a href={href(`scales/?${new URLSearchParams({ root: tonic, type: targetMode })}`)}>{c.scale} ↗</a>
    </div>
  </div>;

  return <DrillFrame locale={locale} title={title} number={index + 1} answered={score.answered} correct={score.correct}
    feedback={feedback || undefined} canSubmit={canSubmit} onSubmit={submit} onNext={() => { clear(); setIndex((value) => value + 1); }} onReset={restart}
    controls={<>
      <label>{c.mode}<select value={mode} onChange={(event) => { restart(); setMode(event.target.value as SignatureDrillMode); }}>
        {exerciseModes.map((value) => <option key={value} value={value}>{c[value]}</option>)}</select></label>
      <label>{c.keyMode}<select value={keyMode} onChange={(event) => { restart(); setKeyMode(event.target.value as SignatureMode); }}>
        <option value="major">{c.major}</option><option value="minor">{c.minor}</option></select></label>
      <label>{c.clef}<select value={clef} onChange={(event) => setClef(event.target.value as Clef)}>
        {clefs.map((value) => <option key={value} value={value}>{c.clefs[value]}</option>)}</select></label>
      <label>{c.level}<select value={level} onChange={(event) => { restart(); setLevel(event.target.value as SignatureRange); }}>
        <option value="common">{c.common}</option><option value="full">{c.full}</option></select></label>
    </>}>
    <section className="note-panel key-drill-question">
      <h2>{mode === 'read' ? voiceMode : `${question[keyMode]} ${c[keyMode]}`}</h2>
      <p>{mode === 'read' ? c.readPrompt : mode === 'write' ? c.writePrompt : c.relativePrompt}</p>
      <KeySignatureStaff marks={mode === 'write' && checked === undefined ? typedMarks : correctMarks} clef={clef}
        label={`${c.clefs[clef]} · ${summary(mode === 'write' && checked === undefined ? typedMarks : correctMarks)}`} />
      {mode !== 'write' ? <div className="drill-picks key-drill-options" aria-label={c.key}>
        {options.map((key) => <button key={key.fifths} disabled={checked !== undefined} aria-pressed={guess === key.fifths}
          onClick={() => setGuess(key.fifths)}>{key[targetMode]} {voiceMode}</button>)}</div> : checked === undefined && <>
        <div className="drill-picks" aria-label={c.sign}>{signs.map((value) => <button key={value} aria-pressed={value === sign}
          onClick={() => { setSign(value); setLetters([]); }}>{value === 0 ? c.neither : value === 1 ? c.sharp : c.flat}</button>)}</div>
        {symbol && <>
          <div className="signature-drill-order" aria-label={c.letters}>{typedMarks.map(({ name }) => <span key={name}>{name}</span>)}</div>
          <div className="drill-picks key-drill-options">{signatureLetters.map((letter) => <button key={letter} disabled={letters.includes(letter)}
            onClick={() => setLetters((current) => [...current, letter])}>{letter}{symbol}</button>)}</div>
          <div className="drill-picks"><button disabled={letters.length === 0} onClick={() => setLetters((current) => current.slice(0, -1))}>{c.undo}</button>
            <button disabled={letters.length === 0} onClick={() => setLetters([])}>{c.clear}</button></div>
        </>}
      </>}
    </section>
  </DrillFrame>;
}
