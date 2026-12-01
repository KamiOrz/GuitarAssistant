import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { FretboardGrid, focusFretCell, fretName, stringName } from './FretboardGrid';
import type { Locale } from './locale';
import { findPositions, fretboardNotes, instruments, positionKey, type StringPosition } from './music/fretboard';
import { standardTuning } from './music/guitar';
import { createNotePlayer } from './music/note-player';
import { pitchFromMidi, pitchFromStaff, pitchToDegree, referenceClefs, staffStep, staffWritten, type ReferenceClef } from './music/note-reference';
import { createReferenceMidi } from './music/reference-midi';
import { createReferencePiano } from './music/reference-piano';
import { formatPitch, parsePitch, semitoneIndex, type Accidental, type SpelledPitch } from './music/pitch';
import './note-reference.css';

const labels = {
  en: { sounding: 'Sounding pitch', written: 'Guitar notation', solfege: 'Solfege', numbered: 'Numbered notation', keyboard: 'Piano',
    octave: 'Keyboard octave', note: 'Choose a pitch', go: 'Select', fixed: 'Fixed Do', movable: 'Movable Do', tonic: 'Reference tonic',
    staff: 'Staff', accidental: 'Accidental', instrument: 'Guitar fretboard', same: 'Same sounding pitch', out: 'Outside the guitar range.',
    midi: 'MIDI', connect: 'Connect MIDI', disconnect: 'Disconnect', output: 'MIDI output', noOutput: 'Local audio only', inputs: 'Connected inputs',
    midiError: 'MIDI is unavailable or permission was declined.', pitchError: 'Enter a pitch from C0 to B8, for example E4 or G♭4.',
    audioError: 'Audio could not start. Try again.', shortcut: 'Playing keys: A W S E D F T G Y H U J',
    clefs: { guitar: 'Guitar treble', treble: 'Concert treble', bass: 'Bass', alto: 'Alto', tenor: 'Tenor' } },
  'zh-CN': { sounding: '实响', written: '吉他记谱', solfege: '唱名', numbered: '简谱', keyboard: '钢琴',
    octave: '琴键八度', note: '选择音高', go: '选音', fixed: '固定调', movable: '首调', tonic: '参照主音',
    staff: '五线谱', accidental: '临时变音', instrument: '吉他指板', same: '同响弦品', out: '这个音高超出当前吉他音域。',
    midi: 'MIDI', connect: '连接 MIDI', disconnect: '断开', output: 'MIDI 输出', noOutput: '仅用页面音色', inputs: '已连接输入',
    midiError: 'MIDI 不可用或权限未获准。', pitchError: '请输入 C0 到 B8 之间的音高，例如 E4 或 G♭4。',
    audioError: '暂时无法播放音频，请重试。', shortcut: '电脑琴键：A W S E D F T G Y H U J',
    clefs: { guitar: '吉他高音谱号', treble: '实响高音谱号', bass: '低音谱号', alto: '中音谱号', tenor: '次中音谱号' } },
} as const;

const white = [0, 2, 4, 5, 7, 9, 11];
const keys = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ'];
const clefSymbols = { guitar: '𝄞', treble: '𝄞', bass: '𝄢', alto: '𝄡', tenor: '𝄡' };
const accidentals = ['𝄫', '♭', '♮', '♯', '𝄪'];
const count = instruments.acoustic.defaultFretCount;
const all = fretboardNotes(standardTuning, count, 0);
const pitches = new Map(all.map((note) => [positionKey(note), note.pitch]));
const degrees = Array.from({ length: 12 }, (_, i) => i);
const octaves = Array.from({ length: 9 }, (_, i) => i);
const initialPitch = parsePitch('E4')!;

export function NoteReference({ locale, title, siteRoot }: { locale: Locale; title: string; siteRoot: string }) {
  const c = labels[locale];
  const [pitch, setPitch] = useState(initialPitch);
  const [input, setInput] = useState('E4');
  const [octave, setOctave] = useState(4);
  const [clef, setClef] = useState<ReferenceClef>('guitar');
  const [accidental, setAccidental] = useState<Accidental>(0);
  const [movable, setMovable] = useState(false);
  const [tonic, setTonic] = useState(62);
  const [fret, setFret] = useState<StringPosition | null>(null);
  const [highlight, setHighlight] = useState(new Set<number>());
  const [error, setError] = useState<'pitchError' | 'audioError'>();
  const [midiError, setMidiError] = useState(false);
  const [connected, setConnected] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [midiIns, setMidiIns] = useState(0);
  const [outputs, setOutputs] = useState<MIDIOutput[]>([]);
  const [port, setPort] = useState('');
  const board = useRef<HTMLDivElement>(null);
  const held = useRef(new Map<string, { number: number; external: boolean }>());
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const unique = useRef(0);
  const [piano] = useState(createReferencePiano);
  const [guitar] = useState(() => createNotePlayer(siteRoot));
  const [midi] = useState(() => createReferenceMidi((choices, count) => {
    setOutputs(choices);
    setMidiIns(count);
    setPort((before) => choices.some((choice) => choice.id === before) ? before : '');
  }, (number, pressed, source) => {
    const id = `midi:${source}:${number}`;
    if (pressed) hold(id, number, true);
    else release(id);
  }));

  function select(note: SpelledPitch, point: StringPosition | null = null) {
    setInput(formatPitch(note));
    setPitch(note);
    const realOctave = Math.floor(semitoneIndex(note) / 12) - 1;
    setOctave(Math.max(0, Math.min(8, realOctave)));
    setFret(point);
    setError(undefined);
  }

  function hold(id: string, number: number, external = false) {
    const existing = held.current.get(id);
    if (existing) release(id);
    const same = [...held.current.values()].some((value) => !value.external && value.number === number);
    held.current.set(id, { number, external });
    setHighlight(new Set([...held.current.values()].map((value) => value.number)));
    if (!external && !same) midi.send(number, true);
    select(pitchFromMidi(number));
    void piano.press(id, number).catch(() => setError('audioError'));
  }

  function release(id: string) {
    const current = held.current.get(id);
    if (!current) return;
    held.current.delete(id);
    piano.release(id);
    if (!current.external && ![...held.current.values()].some((value) => !value.external && value.number === current.number)) {
      midi.send(current.number, false);
    }
    setHighlight(new Set([...held.current.values()].map((value) => value.number)));
  }

  function tap(note: SpelledPitch, guitarPoint?: StringPosition) {
    const number = semitoneIndex(note);
    const id = `tap:${unique.current++}`;
    if (!guitarPoint) hold(id, number);
    else {
      if (![...held.current.values()].some((entry) => entry.number === number && !entry.external)) midi.send(number, true);
      held.current.set(id, { number, external: false });
      setHighlight(new Set([...held.current.values()].map((value) => value.number)));
      void guitar.play(note, 'acoustic').catch(() => setError('audioError'));
    }
    select(note, guitarPoint);
    const timer = setTimeout(() => { timers.current.delete(timer); release(id); }, 410);
    timers.current.add(timer);
  }

  useEffect(() => {
    function down(event: KeyboardEvent) {
      const index = keys.indexOf(event.code);
      if (index < 0 || event.repeat || event.metaKey || event.ctrlKey || event.altKey ||
        (event.target instanceof Element && event.target.closest('input,select,textarea,[contenteditable]'))) return;
      event.preventDefault();
      hold(event.code, (octave + 1) * 12 + index);
    }
    function up(event: KeyboardEvent) { if (keys.includes(event.code)) release(event.code); }
    function blur() { keys.forEach(release); }
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, [octave]);

  useEffect(() => () => {
    timers.current.forEach(clearTimeout);
    midi.disconnect();
    piano.dispose();
    guitar.dispose();
  }, [midi, piano, guitar]);

  async function connect() {
    setMidiError(false);
    if (!navigator.requestMIDIAccess) { setMidiError(true); return; }
    setConnecting(true);
    void piano.unlock().catch(() => {});
    try { if (await midi.connect()) setConnected(true); }
    catch { setMidiError(true); }
    finally { setConnecting(false); }
  }

  const concert = semitoneIndex(pitch);
  const written = staffWritten(pitch, clef);
  const grade = pitchToDegree(pitch, movable ? pitchFromMidi(tonic) : parsePitch(`C${Math.floor(concert / 12) - 1}`)!);
  const matches = useMemo(() => findPositions(all, pitch, false), [pitch]);
  const line = staffStep(pitch, clef);
  const lower = Math.min(-5, line - 2);
  const upper = Math.max(13, line + 2);
  const unit = 155 / (upper - lower);
  const top = (step: number) => 16 + (upper - step) * unit;
  const ledgers = Array.from({ length: Math.abs(line) + 1 }, (_, i) => i * 2 * Math.sign(line))
    .filter((step) => line < 0 ? step <= -2 && step >= line : step >= 10 && step <= line);
  const chooseLine = (location: number) => {
    const note = pitchFromStaff(location, clef, accidental);
    if (semitoneIndex(note) >= 12 && semitoneIndex(note) <= 119) tap(note);
  };

  return <main className="site-width note-ref" id="main-content" tabIndex={-1}>
    <h1>{title}</h1>
    <section className="note-panel">
      <div className="note-summary">
        <div><small>{c.sounding}</small><strong>{formatPitch(pitch)}</strong></div>
        <div><small>{c.written}</small><strong>{formatPitch(staffWritten(pitch, 'guitar'))}</strong></div>
        <div><small>{c.solfege}</small><strong>{grade.solfege}</strong></div>
        <div><small>{c.numbered}</small><strong>{grade.sign}{grade.number}{(grade.octave > 0 ? '̇' : '̣').repeat(Math.abs(grade.octave))}</strong></div>
      </div>
      <div className="note-head">
        <form className="note-actions" onSubmit={(event) => {
          event.preventDefault();
          const selected = parsePitch(input);
          if (!selected || semitoneIndex(selected) < 12 || semitoneIndex(selected) > 119) { setError('pitchError'); return; }
          tap(selected);
        }}>
          <label>{c.note}<input maxLength={12} value={input} onChange={(event) => setInput(event.target.value)} /></label>
          <button type="submit">{c.go}</button>
        </form>
        <div className="note-actions">
          <button type="button" aria-pressed={!movable} onClick={() => setMovable(false)}>{c.fixed}</button>
          <button type="button" aria-pressed={movable} onClick={() => setMovable(true)}>{c.movable}</button>
          {movable && <label>{c.tonic}<select value={tonic} onChange={(event) => setTonic(Number(event.target.value))}>
            {degrees.map((degree) => <option key={degree} value={60 + degree}>{formatPitch(pitchFromMidi(60 + degree))}</option>)}
          </select></label>}
        </div>
      </div>
      {error && <p role="alert">{c[error]}</p>}
    </section>

    <div className="note-views">
      <section className="note-panel">
        <div className="note-head"><h2>{c.keyboard}</h2><label>{c.octave}<select value={octave} onChange={(event) => setOctave(Number(event.target.value))}>
          {octaves.map((value) => <option key={value}>{value}</option>)}
        </select></label></div>
        <div className="note-piano" aria-label={c.keyboard}>
          {degrees.map((degree) => {
            const number = (octave + 1) * 12 + degree;
            const dark = !white.includes(degree);
            const column = white.filter((part) => part < degree).length;
            return <button key={degree} type="button" className={dark ? 'note-black' : 'note-white'}
              aria-pressed={highlight.has(number)} data-selected={concert === number} style={{ '--column': column } as CSSProperties}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                hold(`pointer:${event.pointerId}`, number);
              }} onLostPointerCapture={(event) => release(`pointer:${event.pointerId}`)}
              onPointerCancel={(event) => release(`pointer:${event.pointerId}`)}
              onPointerUp={(event) => release(`pointer:${event.pointerId}`)}
              onClick={(event) => { if (!event.detail) tap(pitchFromMidi(number)); }}>{formatPitch(pitchFromMidi(number))}</button>;
          })}
        </div>
        <small>{c.shortcut}</small>
      </section>

      <section className="note-panel">
        <div className="note-head"><h2>{c.staff} · {formatPitch(written)}</h2>
          <div className="note-actions"><select aria-label={c.staff} value={clef} onChange={(event) => setClef(event.target.value as ReferenceClef)}>
            {referenceClefs.map((entry) => <option value={entry} key={entry}>{c.clefs[entry]}</option>)}
          </select><select aria-label={c.accidental} value={accidental} onChange={(event) => setAccidental(Number(event.target.value) as Accidental)}>
            {accidentals.map((sign, index) => <option key={sign} value={index - 2}>{sign}</option>)}
          </select></div>
        </div>
        <button type="button" className="note-staff" aria-label={`${c.staff} · ${formatPitch(written)}`}
          onClick={(event) => chooseLine(event.detail ? Math.round(upper - (event.clientY - event.currentTarget.getBoundingClientRect().top - 16) / unit) : line)}
          onKeyDown={(event) => { if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault(); chooseLine(line + (event.key === 'ArrowUp' ? 1 : -1));
          } }}>
          {[0, 2, 4, 6, 8].map((step) => <span key={step} className="note-staff-line" style={{ top: top(step) }} />)}
          <b className="note-clef" style={{ top: top(5) - 26 }}>{clefSymbols[clef]}{clef === 'guitar' && <sub>8</sub>}</b>
          {ledgers.map((step) => <span key={step} className="note-ledger" style={{ top: top(step) }} />)}
          <span className="note-headmark" style={{ top: top(line) }}>{accidental !== 0 && accidental === written.accidental
            ? accidentals[accidental + 2] : written.accidental !== 0 ? accidentals[written.accidental + 2] : ''}</span>
        </button>
      </section>
    </div>
    <section className="note-panel">
      <h2>{c.instrument}</h2>
      <div className="note-frets">
        <FretboardGrid locale={locale} title={c.instrument} instrument="acoustic" fretCount={count} lastFret={count}
          stringCount={6} capo={0} boardRef={board} pitches={pitches} selection={fret} matchKeys={new Set(matches.map(positionKey))}
          onSelect={(point, sound) => tap(sound, point)} />
      </div>
      {matches.length ? <div className="note-actions" aria-label={c.same}>{matches.map((point) => <button type="button" key={positionKey(point)}
        onClick={() => { tap(pitch, point); focusFretCell(board.current, point); }}>{stringName(point.string, locale)} · {fretName(point.fret, 0, locale)}</button>)}</div> : <p>{c.out}</p>}
    </section>
    <section className="note-panel">
      <div className="note-head"><h2>{c.midi}</h2>
        {connected ? <button type="button" onClick={() => { midi.disconnect(); setConnected(false); }}>{c.disconnect}</button>
          : <button type="button" disabled={connecting} onClick={() => void connect()}>{c.connect}</button>}
      </div>
      {midiError && <p role="status">{c.midiError}</p>}
      {connected && <div className="note-actions"><span>{c.inputs} · {midiIns}</span><label>{c.output}<select value={port} onChange={(event) => {
        const id = event.target.value; setPort(id); midi.selectOutput(id);
      }}><option value="">{c.noOutput}</option>{outputs.map((output) => <option value={output.id} key={output.id}>{output.name || output.id}</option>)}</select></label></div>}
    </section>
  </main>;
}
