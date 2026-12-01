import { useEffect, useMemo, useRef, useState } from 'react';
import { DrillFrame } from './DrillFrame';
import { FretboardGrid, type FretboardMark } from './FretboardGrid';
import { StaffDiagram } from './StaffDiagram';
import type { Locale } from './locale';
import { arrangeChordAudio, checkChordAnswer, checkChordFingering, chordAnswerSymbol, chordDrillQuestion, drillChordVoicing, drillFretCount, drillQualities, type ChordAnswer, type ChordDrillLevel, type ChordDrillMode, type DrillQuality } from './music/chord-drill';
import { chordRoots } from './music/chord-symbol';
import { fretboardNotes, positionKey, type StringPosition } from './music/fretboard';
import { standardTuning, type GuitarShape } from './music/guitar';
import { staffStep } from './music/note-reference';
import { formatPitch, noteName, parsePitch, semitoneIndex, type SpelledPitch } from './music/pitch';
import { createTheoryAudio, type TheorySound } from './music/theory-audio';
import './chord-drill.css';

const labels = {
  en: {
    mode: 'Exercise', read: 'Read the chord', build: 'Build on guitar', hear: 'Hear the chord', level: 'Chord set', triads: 'Triads', sevenths: 'Triads and sevenths',
    voice: 'Sound', acoustic: 'Acoustic guitar', piano: 'Piano', playMode: 'Playback', block: 'Together', arp: 'Arpeggiated',
    play: 'Play question', reference: 'Hear reference C4', stop: 'Stop', root: 'Root', bass: 'Bass note', quality: 'Quality', inversion: 'Inversion', diagrams: 'Staff and TAB',
    right: 'Correct', wrong: 'Check the chord', yes: 'Correct', no: 'Different', missing: 'Missing tones', extra: 'Extra tones', answer: 'Your answer',
    compare: 'Hear your answer', solution: 'Hear correct chord', chordLibrary: 'Open chord library', audition: 'Hear selected frets', clear: 'Clear frets',
    error: 'Could not play audio.', unplayable: 'No playable guitar voicing for that answer on the first 12 frets.',
    task: { read: 'Choose the root, quality and inversion shown.', build: 'Choose one fret per string. Tap a selected fret again to mute that string.', hear: 'Listen first. Then identify the root, quality and inversion.' },
    qualities: { '': 'Major', m: 'Minor', dim: 'Diminished', aug: 'Augmented', '7': 'Dominant seventh', maj7: 'Major seventh', m7: 'Minor seventh' },
    inversions: ['Root position', 'First inversion', 'Second inversion', 'Third inversion'],
    staff: 'Guitar staff · Steps from the bottom line',
  },
  'zh-CN': {
    mode: '题型', read: '看谱识和弦', build: '指板构造', hear: '听辨和弦', level: '出题范围', triads: '三和弦', sevenths: '三和弦及七和弦',
    voice: '音色', acoustic: '木吉他', piano: '钢琴', playMode: '听法', block: '同时', arp: '分解',
    play: '播放题目', reference: '试听参照 C4', stop: '停止', root: '根音', bass: '最低音', quality: '品质', inversion: '转位', diagrams: '五线谱和六线谱',
    right: '答对了', wrong: '核对和弦', yes: '正确', no: '有差异', missing: '缺音', extra: '多音', answer: '你的答案',
    compare: '试听你的答案', solution: '试听正确和弦', chordLibrary: '打开和弦库', audition: '试听所选弦品', clear: '清空弦品',
    error: '暂时无法播放音频。', unplayable: '前 12 品内未找到这个答案的可用指法。',
    task: { read: '选出谱面所示的根音、和弦品质和转位。', build: '每弦最多选一品。再点一次已选品可以关闭该弦。', hear: '先听，再判断根音、和弦品质和转位。' },
    qualities: { '': '大三和弦', m: '小三和弦', dim: '减三和弦', aug: '增三和弦', '7': '属七和弦', maj7: '大七和弦', m7: '小七和弦' },
    inversions: ['原位', '第一转位', '第二转位', '第三转位'],
    staff: '吉他谱 · 相对谱表底线的线间步数',
  },
} as const;
const frets = 12;
const all = fretboardNotes(standardTuning, frets, 0);
const boardPitches = new Map(all.map((point) => [positionKey(point), point.pitch]));
const strings = ['e', 'B', 'G', 'D', 'A', 'E'];
const referencePitch = parsePitch('C4')!;
const signs = ['𝄫', '♭', '♮', '♯', '𝄪'];
type Fingering = ReturnType<typeof checkChordFingering>;
type Categories = ReturnType<typeof checkChordAnswer>;
type Grade = { result: Categories; guess: ChordAnswer } | { result: Fingering };

function ChordTab({ shape, label }: { shape: GuitarShape; label: string }) {
  return <table className="chord-drill-tab" aria-label={label}><tbody>{strings.map((string, index) => <tr key={string}>
    <th scope="row">{string}</th><td><span>{shape.strings[5 - index]?.fret ?? '×'}</span></td>
  </tr>)}</tbody></table>;
}

export default function ChordDrill({ locale, title, siteRoot, href }: {
  locale: Locale; title: string; siteRoot: string; href: (target: string) => string;
}) {
  const c = labels[locale];
  const [mode, setMode] = useState<ChordDrillMode>('read');
  const [level, setLevel] = useState<ChordDrillLevel>('triads');
  const [index, setIndex] = useState(0);
  const [score, setScore] = useState({ answered: 0, correct: 0 });
  const [guess, setGuess] = useState<ChordAnswer>({ root: '', quality: '', inversion: 0 });
  const [points, setPoints] = useState<StringPosition[]>([]);
  const [grade, setGrade] = useState<Grade>();
  const [voice, setVoice] = useState<TheorySound>('acoustic');
  const [arpeggio, setArpeggio] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [heard, setHeard] = useState(false);
  const [error, setError] = useState<'error' | 'unplayable'>();
  const submitted = useRef(false);
  const [audio] = useState(() => createTheoryAudio(siteRoot));
  const question = useMemo(() => chordDrillQuestion(index, level, mode), [index, level, mode]);
  const chosen = points.map((point) => boardPitches.get(positionKey(point))!).sort((a, b) => semitoneIndex(a) - semitoneIndex(b));
  const options = drillQualities.filter((quality) => (level !== 'triads' || !quality.includes('7')) && (mode !== 'hear' || quality !== 'aug'));
  const formatLinks = new URLSearchParams({ chord: question.chord.name });
  const staffLocations = question.pitches.map((note) => staffStep(note, 'guitar'));
  const marks = new Map<string, FretboardMark>(all.map((point) => [positionKey(point), { label: '' }]));
  for (const point of points) {
    const pitch = boardPitches.get(positionKey(point))!;
    marks.set(positionKey(point), { label: noteName(pitch), region: 'current', detail: formatPitch(pitch) });
  }

  useEffect(() => () => audio.dispose(), [audio]);

  function stop() {
    audio.stop();
    setPlaying(false);
    setError(undefined);
  }

  function play(pitches: readonly SpelledPitch[], isQuestion = false, one = false) {
    if (playing && !one) { stop(); return; }
    if (!pitches.length) return;
    setError(undefined);
    setPlaying(!one);
    void audio.play(arrangeChordAudio(pitches, arpeggio), voice, arpeggio ? 470 : 790, () => {
      setPlaying(false);
      if (isQuestion) setHeard(true);
    }, () => { stop(); setError('error'); });
  }

  function clearQuestion() {
    stop();
    setGuess({ root: '', quality: '', inversion: 0 });
    setPoints([]);
    setGrade(undefined);
    setHeard(false);
    submitted.current = false;
  }

  function restart() {
    clearQuestion();
    setIndex(0);
    setScore({ answered: 0, correct: 0 });
  }

  function submit() {
    if (submitted.current) return;
    if (mode === 'build' && !chosen.length || mode !== 'build' && (!guess.root || mode === 'hear' && !heard)) return;
    submitted.current = true;
    const value: Grade = mode === 'build' ? { result: checkChordFingering(question.chord, chosen) }
      : { result: checkChordAnswer(question.answer, guess), guess };
    setGrade(value);
    setScore((current) => ({ answered: current.answered + 1, correct: current.correct + Number(value.result.correct) }));
  }

  function selectPoint(point: StringPosition, pitch: SpelledPitch) {
    if (grade) return;
    const previous = points.find((entry) => entry.string === point.string);
    const next = points.filter((entry) => entry.string !== point.string);
    if (previous?.fret !== point.fret) { next.push(point); play([pitch], false, true); }
    else stop();
    setPoints(next);
  }

  function playGuess() {
    if (!grade) return;
    if (!('guess' in grade)) { play(chosen); return; }
    const alternative = drillChordVoicing(grade.guess);
    if (alternative) play(alternative.pitches);
    else setError('unplayable');
  }

  const feedback = grade && <div className="drill-result" data-correct={grade.result.correct} role="status">
    <strong>{grade.result.correct ? c.right : c.wrong}</strong>
    <p>{question.chord.name} · {c.qualities[question.answer.quality]} · {c.inversions[question.answer.inversion]} · {c.bass} {formatPitch(question.pitches[0])}</p>
    <p>{question.pitches.map(formatPitch).join(' · ')}</p>
    {'guess' in grade
      ? <p>{c.answer} {chordAnswerSymbol(grade.guess)} · {c.root} {grade.result.root ? c.yes : c.no} · {c.quality} {grade.result.quality ? c.yes : c.no} · {c.inversion} {grade.result.inversion ? c.yes : c.no}</p>
      : <p>{c.answer} · {c.bass} {grade.result.lowest ? formatPitch(grade.result.lowest) : '—'} · {c.missing} {grade.result.missing.join(' ') || '—'} · {c.extra} {grade.result.extra.join(' ') || '—'}</p>}
    <div className="drill-picks">
      <button onClick={() => play(question.pitches)}>{playing ? c.stop : c.solution}</button>
      <button onClick={playGuess}>{c.compare}</button>
      <a href={href(`chords/?${formatLinks}`)}>{c.chordLibrary} ↗</a>
    </div>
  </div>;

  return <DrillFrame title={title} locale={locale} number={index + 1} answered={score.answered} correct={score.correct} feedback={feedback}
    canSubmit={mode === 'build' ? chosen.length > 0 : !!guess.root && (mode !== 'hear' || heard)}
    onReset={restart} onSubmit={submit} onNext={() => { clearQuestion(); setIndex((value) => value + 1); }}
    controls={<>
      <label>{c.mode}<select value={mode} onChange={(event) => { restart(); setMode(event.target.value as ChordDrillMode); }}>
        {(['read', 'build', 'hear'] as const).map((value) => <option key={value} value={value}>{c[value]}</option>)}</select></label>
      <label>{c.level}<select value={level} onChange={(event) => { restart(); setLevel(event.target.value as ChordDrillLevel); }}>
        <option value="triads">{c.triads}</option><option value="sevenths">{c.sevenths}</option></select></label>
      <label>{c.voice}<select value={voice} onChange={(event) => { stop(); setVoice(event.target.value as TheorySound); }}>
        <option value="acoustic">{c.acoustic}</option><option value="piano">{c.piano}</option></select></label>
      <label>{c.playMode}<select value={String(arpeggio)} onChange={(event) => { stop(); setArpeggio(event.target.value === 'true'); }}>
        <option value="false">{c.block}</option><option value="true">{c.arp}</option></select></label>
    </>}>
    <section className="note-panel chord-drill-question">
      <div className="note-head"><h2>{c[mode]}</h2><div className="drill-picks">
        {(mode !== 'build' || grade) && <button onClick={() => play(question.pitches, true)}>{playing ? c.stop : c.play}</button>}
        {mode === 'hear' && !grade && <button onClick={() => play([referencePitch], false, true)}>{c.reference}</button>}
        {mode === 'build' && !grade && <><button disabled={!chosen.length} onClick={() => play(chosen)}>{playing ? c.stop : c.audition}</button><button disabled={!chosen.length} onClick={() => { stop(); setPoints([]); }}>{c.clear}</button></>}
      </div></div>
      <p>{c.task[mode]}</p>
      {(mode === 'read' || grade) && <div className="chord-drill-notation">
        <StaffDiagram stacked clef="guitar" notes={question.pitches} range={[Math.min(-4, ...staffLocations), Math.max(12, ...staffLocations)]}
          label={`${c.staff} · ${question.pitches.map((note, i) => staffLocations[i] + ' ' + signs[note.accidental + 2]).join(' / ')}`} />
        <ChordTab shape={question.voicing.shape} label={c.diagrams} />
      </div>}
      {mode === 'build' ? <>
        <div className="chord-drill-target"><strong>{question.chord.name}</strong><span>{c.qualities[question.answer.quality]} · {c.inversions[question.answer.inversion]}</span></div>
        <FretboardGrid locale={locale} title={c.acoustic} instrument="acoustic" fretCount={drillFretCount} lastFret={frets}
          stringCount={6} capo={0} pitches={boardPitches} selection={points.at(-1) ?? null} marks={marks} onSelect={selectPoint} />
      </> : <div className="drill-picks">
        <label>{c.root}<select value={guess.root} disabled={!!grade || mode === 'hear' && !heard} onChange={(event) => setGuess({ ...guess, root: event.target.value })}>
          <option value="">—</option>{chordRoots.map((root) => <option key={root}>{root}</option>)}</select></label>
        <label>{c.quality}<select value={guess.quality} disabled={!!grade || mode === 'hear' && !heard} onChange={(event) => {
          const quality = event.target.value as DrillQuality;
          setGuess({ ...guess, quality, inversion: Math.min(guess.inversion, quality.includes('7') ? 3 : 2) });
        }}>{options.map((quality) => <option key={quality} value={quality}>{c.qualities[quality]}</option>)}</select></label>
        <label>{c.inversion}<select value={guess.inversion} disabled={!!grade || mode === 'hear' && !heard} onChange={(event) => {
          setGuess({ ...guess, inversion: Number(event.target.value) });
        }}>{c.inversions.slice(0, guess.quality.includes('7') ? 4 : 3).map((inversion, value) => <option key={inversion} value={value}>{inversion}</option>)}</select></label>
      </div>}
      {error && <p role="alert">{c[error]}</p>}
    </section>
  </DrillFrame>;
}
