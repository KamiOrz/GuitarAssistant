import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { FretboardGrid, focusFretCell, fretName, stringName, type FretboardMark } from './FretboardGrid';
import type { Locale } from './locale';
import { fretboardNotes, instruments, positionKey } from './music/fretboard';
import { standardTuning } from './music/guitar';
import { constructInterval, intervalBetween, intervalChoices, intervalPlaybackOrder, invertInterval } from './music/intervals';
import { createNotePlayer } from './music/note-player';
import { pitchFromMidi } from './music/note-reference';
import { formatPitch, parsePitch, semitoneIndex, type Accidental, type NoteLetter, type SpelledPitch } from './music/pitch';
import { createReferencePiano } from './music/reference-piano';
import './interval-finder.css';

const words = {
  en: {
    pair: 'Compare two notes', builder: 'Build an interval', inversion: 'Inversion', useInversion: 'Try inversion',
    note: 'Note', letter: 'Letter', accidental: 'Accidental', octave: 'Octave', build: 'Interval',
    up: 'Ascending', down: 'Descending', together: 'Together', same: 'Same pitch', upArrow: '↑ Ascending', downArrow: '↓ Descending',
    play: 'Play interval', stop: 'Stop', voice: 'Sound', guitar: 'Acoustic guitar', piano: 'Piano',
    frets: 'Guitar positions', keyboard: 'Piano keys', out: 'Outside the guitar range', semitones: 'semitones',
    invalid: 'Choose a different starting note or octave for this interval.', audio: 'Audio could not start. Try again.',
    quality: { P: 'Perfect', M: 'Major', m: 'Minor', A: 'Augmented', d: 'Diminished' },
    degrees: ['unison', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'octave', 'ninth', 'tenth', 'eleventh', 'twelfth', 'thirteenth'],
  },
  'zh-CN': {
    pair: '对照两音', builder: '构造音程', inversion: '转位', useInversion: '试试转位',
    note: '音', letter: '字母', accidental: '升降号', octave: '八度', build: '音程',
    up: '上行', down: '下行', together: '同时', same: '同响', upArrow: '↑ 上行', downArrow: '↓ 下行',
    play: '试听音程', stop: '停止', voice: '音色', guitar: '木吉他', piano: '钢琴',
    frets: '吉他弦品', keyboard: '钢琴键', out: '超出吉他音域', semitones: '个半音',
    invalid: '请为这个音程换一个起音或八度。', audio: '暂时无法播放音频，请重试。',
    quality: { P: '纯', M: '大', m: '小', A: '增', d: '减' },
    degrees: ['一度', '二度', '三度', '四度', '五度', '六度', '七度', '八度', '九度', '十度', '十一度', '十二度', '十三度'],
  },
} as const;

const count = instruments.acoustic.defaultFretCount;
const boardNotes = fretboardNotes(standardTuning, count, 0);
const boardPitches = new Map(boardNotes.map((note) => [positionKey(note), note.pitch]));
const letters: readonly NoteLetter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const accidentals = ['𝄫', '♭', '♮', '♯', '𝄪'];
const octaves = Array.from({ length: 8 }, (_, index) => index + 1);
const white = [0, 2, 4, 5, 7, 9, 11];
const slots = [0, 1] as const;
type Slot = typeof slots[number];
type Mode = 'up' | 'down' | 'together';

function intervalName(locale: Locale, { quality, degree, symbol }: ReturnType<typeof intervalBetween>) {
  const c = words[locale];
  const kind = c.quality[quality[0] as keyof typeof c.quality];
  const degreeName = c.degrees[degree - 1] ?? (locale === 'en' ? String(degree) : `${degree} 度`);
  if (quality.length > 2) return symbol;
  return locale === 'en' ? `${quality.length === 2 ? 'Doubly ' : ''}${kind} ${degreeName}`
    : `${quality.length === 2 ? '重' : ''}${kind}${degreeName}`;
}

export function IntervalFinder({ locale, title, siteRoot }: { locale: Locale; title: string; siteRoot: string }) {
  const c = words[locale];
  const [pair, setPair] = useState<[SpelledPitch, SpelledPitch]>(() => {
    const params = new URLSearchParams(window.location.search);
    const first = parsePitch(params.get('a') ?? '');
    const second = parsePitch(params.get('b') ?? '');
    return first && second && octaves.includes(first.octave) && octaves.includes(second.octave)
      ? [first, second] : [parsePitch('C4')!, parsePitch('F♯4')!];
  });
  const [slot, setSlot] = useState<Slot>(1);
  const [builder, setBuilder] = useState(false);
  const [choice, setChoice] = useState(6);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [keyboardOctave, setKeyboardOctave] = useState(pair[1].octave);
  const [mode, setMode] = useState<Mode>('up');
  const [voice, setVoice] = useState<'guitar' | 'piano'>('guitar');
  const [activity, setActivity] = useState<number[]>([]);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<'invalid' | 'audio'>();
  const [guitar] = useState(() => createNotePlayer(siteRoot));
  const [piano] = useState(createReferencePiano);
  const board = useRef<HTMLDivElement>(null);
  const playback = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const interval = intervalBetween(...pair);
  const inverted = invertInterval(...pair);
  const inversion = intervalBetween(...inverted);
  const inRange = (note: SpelledPitch) => octaves.includes(note.octave);
  const matches = slots.map((index) => boardNotes.filter((note) => semitoneIndex(note.pitch) === semitoneIndex(pair[index])));
  const marks = new Map<string, FretboardMark>([...boardPitches.keys()].map((key) => [key, { label: '' }]));
  for (const index of slots) for (const point of matches[index]) {
    const key = positionKey(point);
    const other = marks.get(key)?.region;
    marks.set(key, other ? { label: 'A/B', region: 'shared', detail: 'A / B' }
      : { label: index === 0 ? 'A' : 'B', region: index === 0 ? 'current' : 'adjacent', detail: formatPitch(pair[index]) });
  }

  function clearAudio() {
    playback.current += 1;
    timers.current.forEach(clearTimeout);
    timers.current = [];
    guitar.stop();
    for (const index of slots) piano.release(`interval:${index}`);
  }

  function stop() {
    clearAudio();
    setActivity([]);
    setPlaying(false);
  }

  useEffect(() => () => {
    clearAudio();
    guitar.dispose();
    piano.dispose();
  }, [guitar, piano]);

  function build(root: SpelledPitch, nextChoice: number, nextDirection: 1 | -1) {
    stop();
    const note = constructInterval(root, intervalChoices[nextChoice], nextDirection);
    if (!note || !inRange(note)) { setError('invalid'); return; }
    setError(undefined);
    setChoice(nextChoice);
    setDirection(nextDirection);
    setPair([root, note]);
  }

  function changeNote(index: Slot, note: SpelledPitch) {
    if (builder && index === 0) { build(note, choice, direction); return; }
    stop();
    setError(undefined);
    setPair((current) => index === 0 ? [note, current[1]] : [current[0], note]);
  }

  function pick(index: Slot, note: SpelledPitch, sound: 'guitar' | 'piano') {
    changeNote(index, note);
    if (sound === 'guitar') void guitar.play(note, 'acoustic').catch(() => setError('audio'));
    else {
      const id = 'interval:0';
      void piano.press(id, semitoneIndex(note)).catch(() => setError('audio'));
      timers.current.push(setTimeout(() => piano.release(id), 380));
    }
  }

  async function play() {
    stop();
    setError(undefined);
    const current = playback.current;
    const order = intervalPlaybackOrder(pair, mode);
    const simultaneous = mode === 'together';
    const activeSlots = simultaneous ? [0, 1] : [];
    const finish = () => {
      if (playback.current === current) { setPlaying(false); setActivity([]); }
    };
    setPlaying(true);
    try {
      if (voice === 'guitar') {
        await guitar.playNotes(order.map((index) => pair[index]), 'acoustic', simultaneous ? 0 : 0.48,
          (index) => setActivity(simultaneous ? activeSlots : [order[index]]), finish, simultaneous ? 0.72 : 0.44);
      } else {
        await piano.unlock();
        if (playback.current !== current) return;
        const start = (index: number) => {
          if (playback.current !== current) return;
          setActivity(simultaneous ? activeSlots : [index]);
          void piano.press(`interval:${index}`, semitoneIndex(pair[index])).catch(() => { stop(); setError('audio'); });
          timers.current.push(setTimeout(() => piano.release(`interval:${index}`), simultaneous ? 620 : 390));
        };
        order.forEach((index, step) => {
          if (simultaneous || step === 0) start(index);
          else timers.current.push(setTimeout(() => start(index), step * 480));
        });
        timers.current.push(setTimeout(finish, simultaneous ? 750 : 920));
      }
    } catch {
      if (playback.current === current) { finish(); setError('audio'); }
    }
  }

  function tryInversion() {
    if (!inverted.every(inRange)) { setError('invalid'); return; }
    stop();
    setError(undefined);
    setBuilder(false);
    setPair(inverted);
    setKeyboardOctave(inverted[0].octave);
  }

  return <main className="site-width interval-finder" id="main-content" tabIndex={-1}>
    <h1>{title}</h1>
    <section className="interval-display" aria-label={c.build}>
      <div className="interval-meter" aria-live="polite">
        <strong>{interval.symbol}</strong>
        <div><h2>{intervalName(locale, interval)}</h2><p>{interval.semitones} {locale === 'en' && interval.semitones === 1 ? 'semitone' : c.semitones} · {interval.direction > 0 ? c.upArrow : interval.direction < 0 ? c.downArrow : c.same}</p></div>
      </div>
      <div className="interval-inverse"><small>{c.inversion}</small><b>{inversion.symbol}</b><button onClick={tryInversion}>{c.useInversion}</button></div>
    </section>
    <section className="note-panel">
      <div className="interval-controls">
        <button aria-pressed={!builder} onClick={() => { stop(); setError(undefined); setBuilder(false); }}>{c.pair}</button>
        <button aria-pressed={builder} onClick={() => { setSlot(0); setBuilder(true); build(pair[0], choice, direction); }}>{c.builder}</button>
        {builder && <>
          <label>{c.build}<select value={choice} onChange={(event) => build(pair[0], Number(event.target.value), direction)}>
            {intervalChoices.map(([symbol, degree], index) => <option key={symbol} value={index}>{symbol} · {intervalName(locale, { symbol, degree, direction: 1, quality: symbol[0], semitones: 0 })}</option>)}
          </select></label>
          <label>{c.note} A → B<select value={direction} onChange={(event) => build(pair[0], choice, Number(event.target.value) === 1 ? 1 : -1)}><option value={1}>{c.up}</option><option value={-1}>{c.down}</option></select></label>
        </>}
      </div>
      <div className="interval-slots">
        {slots.map((index) => <div key={index} className="interval-slot" data-slot={index} data-sounding={activity.includes(index)}>
          <button aria-pressed={slot === index} disabled={builder && index === 1} onClick={() => { setSlot(index); setKeyboardOctave(pair[index].octave); }}>
            <small>{c.note} {index === 0 ? 'A' : 'B'}</small><strong>{formatPitch(pair[index])}</strong>
          </button>
          {(!builder || index === 0) && <div className="interval-pitch-fields">
            <label>{c.letter}<select value={pair[index].letter} onChange={(event) => changeNote(index, { ...pair[index], letter: event.target.value as NoteLetter })}>{letters.map((letter) => <option key={letter}>{letter}</option>)}</select></label>
            <label>{c.accidental}<select value={pair[index].accidental} onChange={(event) => changeNote(index, { ...pair[index], accidental: Number(event.target.value) as Accidental })}>{accidentals.map((mark, value) => <option key={mark} value={value - 2}>{mark}</option>)}</select></label>
            <label>{c.octave}<select value={pair[index].octave} onChange={(event) => { const octave = Number(event.target.value); changeNote(index, { ...pair[index], octave }); setKeyboardOctave(octave); }}>{octaves.map((octave) => <option key={octave}>{octave}</option>)}</select></label>
          </div>}
        </div>)}
      </div>
      <div className="interval-controls">
        <button className="interval-play" onClick={() => playing ? stop() : void play()}>{playing ? c.stop : c.play}</button>
        {(['up', 'down', 'together'] as const).map((item) => <button key={item} aria-pressed={mode === item} onClick={() => { stop(); setMode(item); }}>{c[item]}</button>)}
        <label>{c.voice}<select value={voice} onChange={(event) => { stop(); setVoice(event.target.value === 'piano' ? 'piano' : 'guitar'); }}><option value="guitar">{c.guitar}</option><option value="piano">{c.piano}</option></select></label>
      </div>
      {error && <p role="alert">{c[error]}</p>}
    </section>
    <section className="note-panel">
      <div className="note-head"><h2>{c.keyboard}</h2><label>{c.octave}<select value={keyboardOctave} onChange={(event) => setKeyboardOctave(Number(event.target.value))}>{octaves.map((octave) => <option key={octave}>{octave}</option>)}</select></label></div>
      <div className="note-piano">
        {Array.from({ length: 12 }, (_, index) => {
          const number = (keyboardOctave + 1) * 12 + index;
          const note = pitchFromMidi(number);
          const tone = pair.map((value) => semitoneIndex(value) === number);
          const selected = tone[0] && tone[1] ? 'both' : tone[0] ? 'a' : tone[1] ? 'b' : undefined;
          return <button key={index} className={white.includes(index) ? 'note-white' : 'note-black'}
            style={{ '--column': white.filter((value) => value < index).length } as CSSProperties}
            data-interval-tone={selected} aria-pressed={activity.some((item) => tone[item])} onClick={() => pick(slot, note, 'piano')}>{formatPitch(note)}</button>;
        })}
      </div>
    </section>
    <section className="note-panel interval-board" data-playing-a={activity.includes(0)} data-playing-b={activity.includes(1)}>
      <h2>{c.frets} · {c.guitar}</h2>
      <FretboardGrid locale={locale} title={c.frets} instrument="acoustic" fretCount={count} lastFret={count}
        stringCount={6} capo={0} pitches={boardPitches} selection={null} marks={marks} boardRef={board}
        onSelect={(_, note) => pick(slot, note, 'guitar')} />
      {slots.map((index) => <div key={index} className="interval-controls">
        <strong>{index === 0 ? 'A' : 'B'} · {formatPitch(pair[index])}</strong>
        {matches[index].length === 0 && <small>{c.out}</small>}
        {matches[index].map((point) => <button key={positionKey(point)} aria-label={`${stringName(point.string, locale)} · ${fretName(point.fret, 0, locale)} · ${formatPitch(pair[index])}`} onClick={() => {
          stop();
          focusFretCell(board.current, point);
          void guitar.play(pair[index], 'acoustic').catch(() => setError('audio'));
        }}>{point.string}/{point.fret}</button>)}
      </div>)}
    </section>
  </main>;
}
