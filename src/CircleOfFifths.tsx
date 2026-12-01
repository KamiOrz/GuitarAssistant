import { mdiPlay, mdiPrinterOutline, mdiStop } from '@mdi/js';
import { Icon } from '@mdi/react';
import { useEffect, useState, type CSSProperties } from 'react';
import { FretboardGrid, fretName, stringName, type FretboardMark } from './FretboardGrid';
import type { Locale } from './locale';
import { parseChordSymbol } from './music/chord-symbol';
import { fretboardNotes, instruments, positionKey, type StringPosition } from './music/fretboard';
import { standardTuning } from './music/guitar';
import { createNotePlayer } from './music/note-player';
import {
  keyAt, keyChords, keyComparison, keys, keyScale, nearbyKeys, parallelKey, progressions,
  relativeMode, signatureMarks, tonicName, wheel, type Clef, type KeyChord, type KeyMode, type KeySignature,
} from './music/key-signatures';
import { formatPitch, noteName, parsePitch, pitchClass, type SpelledPitch } from './music/pitch';
import './circle-of-fifths.css';

const copy = {
  en: {
    major: 'Major', minor: 'Natural minor', harmonic: 'Harmonic minor', tonic: 'Tonic', key: 'Key',
    wheel: 'Circle of fifths', list: 'Choose a key', spellings: 'Enharmonic spelling', noSigns: 'No sharps or flats', signature: 'Key signature', intervals: 'Intervals from tonic',
    show: 'Show staff', clef: 'Clef', clefs: { treble: 'Treble', bass: 'Bass', alto: 'Alto', tenor: 'Tenor' },
    scale: 'Scale', relative: 'Relative key', parallel: 'Parallel key', print: 'Print / PDF', chords: 'Diatonic chords',
    triads: 'Triads', sevenths: 'Seventh chords', stop: 'Stop', play: 'Play', listen: 'Listen',
    progression: 'Progression', progressionLabels: { pop: 'Pop · I–V–vi–IV', minor: 'Minor pop · i–VI–III–VII', harmonic: 'Harmonic minor · i–iv–V–i', jazz: 'ii–V–I', authentic: 'Authentic cadence', plagal: 'Plagal cadence', deceptive: 'Deceptive cadence' },
    melody: 'Fretboard', openChord: 'Open chord voicings', openScale: 'Open scale patterns', piano: 'Keyboard (guitar audio)',
    selected: 'Selected chord', advanced: 'Compare harmony', nearby: 'Nearby keys', compare: 'Compare with', comparison: 'Comparison scale',
    shared: 'Shared pitches', original: 'Only in active scale', other: 'Only in comparison', changes: 'Half-step changes', colour: 'Chords outside the active scale',
    borrowed: 'Parallel-key iv', secondary: 'Secondary dominant', substitute: 'Tritone substitution', unavailable: 'No example for this mode.',
    error: 'Could not play audio. Try again.',
  },
  'zh-CN': {
    major: '大调', minor: '自然小调', harmonic: '和声小调', tonic: '主音', key: '调性',
    wheel: '五度圈', list: '选择调性', spellings: '等音写法', noSigns: '无升降号', signature: '调号', intervals: '显示主音到各调的音程',
    show: '显示谱表', clef: '谱号', clefs: { treble: '高音谱号', bass: '低音谱号', alto: '中音谱号', tenor: '次中音谱号' },
    scale: '音阶', relative: '关系调', parallel: '同主音调', print: '打印 / PDF', chords: '调内和弦',
    triads: '三和弦', sevenths: '七和弦', stop: '停止', play: '播放', listen: '试听',
    progression: '和弦进行', progressionLabels: { pop: '流行 · I–V–vi–IV', minor: '小调流行 · i–VI–III–VII', harmonic: '和声小调 · i–iv–V–i', jazz: '二五一', authentic: '正格终止', plagal: '变格终止', deceptive: '阻碍终止' },
    melody: '吉他指板', openChord: '打开和弦指法', openScale: '打开音阶指型', piano: '键盘对照（吉他音色）',
    selected: '当前和弦', advanced: '和声对照', nearby: '近关系调', compare: '对照调性', comparison: '对照音阶',
    shared: '共同音高', original: '当前音阶独有', other: '对照音阶独有', changes: '半音变化', colour: '调外和弦',
    borrowed: '借用同主音小调 iv', secondary: '副属和弦', substitute: '三全音替代', unavailable: '当前调式没有这组例子。',
    error: '音频启动失败，请重试。',
  },
} as const;

const clefGlyph: Record<Clef, string> = { treble: '𝄞', bass: '𝄢', alto: '𝄡', tenor: '𝄡' };
const modes: KeyMode[] = ['major', 'minor', 'harmonic'];
type Progression = keyof typeof progressions;
const options = Object.keys(progressions) as Progression[];
const keyNames = [0, 2, 4, 5, 7, 9, 11];
const intervals = ['P1', 'm2', 'M2', 'm3', 'M3', 'P4', 'TT', 'P5', 'm6', 'M6', 'm7', 'M7'];
const pianoNotes = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'].map((name) => parsePitch(name + '4')!);
const fretCount = instruments.acoustic.defaultFretCount;
const fretNotes = fretboardNotes(standardTuning, 5, 0);
const fretPitches = new Map(fretNotes.map((note) => [positionKey(note), note.pitch]));
const sectorOf = (key: KeySignature) => (key.fifths + 12) % 12;
const delta = (index: number, radius: number) => {
  const angle = Math.PI * index / 6;
  return { left: `${50 + radius * Math.sin(angle)}%`, top: `${50 - radius * Math.cos(angle)}%` };
};

function Signature({ selected, clef, label }: { selected: KeySignature; clef: Clef; label: string }) {
  const marks = signatureMarks(selected, clef);
  return (
    <div className="circle-staff" role="img" aria-label={label} data-clef={clef}>
      <div className="circle-staff-lines" aria-hidden="true">
        {Array.from({ length: 5 }, (_, line) => <span key={line} style={{ top: line * 10 }} />)}
        <b>{clefGlyph[clef]}</b>
        {marks.map(({ name, sign, step }, index) =>
          <em key={name} style={{ left: 57 + 18 * index, top: step * 5 }}>{sign}</em>)}
      </div>
    </div>
  );
}

export function CircleOfFifths({ locale, title, siteRoot, href }: {
  locale: Locale; title: string; siteRoot: string; href: (target: string) => string;
}) {
  const c = copy[locale];
  const [selected, setSelected] = useState(() => keyAt(Number(new URLSearchParams(window.location.search).get('key'))));
  const [mode, setMode] = useState<KeyMode>('major');
  const [clef, setClef] = useState<Clef>('treble');
  const [staff, setStaff] = useState(true);
  const [showIntervals, setShowIntervals] = useState(false);
  const [seventh, setSeventh] = useState(false);
  const [degree, setDegree] = useState(0);
  const [progression, setProgression] = useState<Progression>('pop');
  const [comparisonKey, setComparisonKey] = useState(1);
  const [comparisonMode, setComparisonMode] = useState<KeyMode>('major');
  const [playing, setPlaying] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const [fret, setFret] = useState<StringPosition | null>(null);
  const [player] = useState(() => createNotePlayer(siteRoot));
  const chords = keyChords(selected, mode, seventh);
  const active = chords[degree];
  const scale = keyScale(selected, mode);
  const keyLabel = (key: KeySignature, type: KeyMode) => `${tonicName(key, type)} ${c[type]}`;
  const parallel = parallelKey(selected, mode);
  const relative = relativeMode(mode);
  const aliases = wheel[sectorOf(selected)];
  const marks = signatureMarks(selected, clef);
  const count = marks.length;
  const signs = selected.fifths > 0 ? (locale === 'en' ? (count === 1 ? 'sharp' : 'sharps') : '个升号')
    : (locale === 'en' ? (count === 1 ? 'flat' : 'flats') : '个降号');
  const signature = count ? `${count} ${signs} · ${marks.map(({ name }) => name).join(' · ')}` : c.noSigns;
  const available = options.filter((item) => progressions[item].modes.some((type) => type === mode));
  const preset = available.includes(progression) ? progression : available[0];
  const steps = progressions[preset].degrees.map((index) => chords[index]);
  const compare = keyComparison(selected, mode, keyAt(comparisonKey), comparisonMode);
  const alterations = compare.firstOnly.flatMap((pitch) => compare.secondOnly
    .filter((next) => next.letter === pitch.letter && Math.abs(next.accidental - pitch.accidental) === 1)
    .map((next) => `${noteName(pitch)} → ${noteName(next)}`));
  const tonicClass = pitchClass(scale.root);
  const intervalFor = (root: string) => intervals[(pitchClass(parsePitch(root + '4')!) - tonicClass + 12) % 12];
  const activePitches = new Map(active.pitches.map((pitch) => [pitchClass(pitch), pitch]));
  const fretMarks = new Map<string, FretboardMark>();
  for (const note of fretNotes) {
    const pitch = activePitches.get(pitchClass(note.pitch));
    if (pitch) fretMarks.set(positionKey(note), { label: noteName(pitch), tonic: pitch === active.pitches[0] });
  }

  useEffect(() => () => player.dispose(), [player]);

  function stop() {
    player.stop();
    setPlaying(null);
    setError(false);
  }

  function choose(key: KeySignature, type = mode) {
    stop();
    setSelected(key);
    setMode(type);
    setDegree(0);
    setFret(null);
  }

  function chooseMode(next: KeyMode) {
    choose((next === 'major') === (mode === 'major') ? selected : parallel.key, next);
  }

  function listen(groups: readonly (readonly SpelledPitch[])[], showStep = false, onStep?: (step: number) => void) {
    stop();
    if (showStep) setPlaying(-1);
    const lowered = groups.map((notes) => notes.map((pitch) => ({ ...pitch, octave: pitch.octave - 1 })));
    void player.playChordGroups(lowered, 'acoustic', showStep ? 0.76 : 1.25,
      showStep ? (step) => { setPlaying(step); onStep?.(step); } : undefined,
      () => setPlaying(null)).catch(() => { setPlaying(null); setError(true); });
  }

  function listenChord(chord: KeyChord) {
    setDegree(chord.degree);
    setFret(null);
    listen([chord.pitches]);
  }

  function colorExample(symbols: string[]) {
    const groups = symbols.map((symbol) => parseChordSymbol(symbol)!.tones.map(({ pitch }) => pitch));
    listen(groups);
  }

  const second = chords[1].pitches[0];
  const dominant = keyChords(selected, 'major', false)[4];
  const tritone = pianoNotes[(pitchClass(dominant.pitches[0]) + 6) % 12];
  const borrowed = keyChords(parallel.key, parallel.mode, false)[3];
  const examples = mode === 'major' ? [
    { name: c.borrowed, symbols: [borrowed.symbol, chords[0].symbol] },
    { name: c.secondary, symbols: [noteName(second) + '7', dominant.symbol, chords[0].symbol] },
    { name: c.substitute, symbols: [noteName(tritone) + '7', chords[0].symbol] },
  ] : [];

  return (
    <main className="site-width circle-page" id="main-content" tabIndex={-1}>
      <div className="circle-page-title">
        <h1>{title}</h1>
        <button className="circle-print" type="button" onClick={() => window.print()}>
          <Icon path={mdiPrinterOutline} size={0.9} aria-hidden="true" />{c.print}
        </button>
      </div>
      <div className="circle-overview">
        <section className="circle-panel circle-wheel-panel" aria-label={c.wheel}>
          <div className="circle-wheel">
            <div className="circle-ring" aria-hidden="true" />
            {wheel.map((variants, index) => {
              const key = index === sectorOf(selected) ? selected : variants[0];
              return <div className="circle-sector" key={index}>
                <span className="circle-tick" aria-hidden="true" style={{ transform: `rotate(${index * 30 - 15}deg)` }} />
                <button className="circle-key major" type="button" style={delta(index, 43)}
                  aria-label={keyLabel(key, 'major')} aria-pressed={key === selected && mode === 'major'}
                  onClick={() => choose(key, 'major')}>{key.major}{showIntervals && <small>{intervalFor(key.major)}</small>}</button>
                <button className="circle-key minor" type="button" style={delta(index, 30)}
                  aria-label={keyLabel(key, 'minor')} aria-pressed={key === selected && mode !== 'major'}
                  onClick={() => choose(key, mode === 'harmonic' ? 'harmonic' : 'minor')}>{key.minor}m{showIntervals && <small>{intervalFor(key.minor)}</small>}</button>
              </div>;
            })}
            <div className="circle-center"><strong>{tonicName(selected, mode)}</strong><span>{c[mode]}</span></div>
          </div>
          <label className="circle-field">{c.list}
            <select value={selected.fifths} onChange={(e) => choose(keyAt(Number(e.target.value)))}>
              {keys.map((key) => <option value={key.fifths} key={key.fifths}>{keyLabel(key, mode)}</option>)}
            </select>
          </label>
          <label className="circle-interval-toggle"><input type="checkbox" checked={showIntervals}
            onChange={(e) => setShowIntervals(e.target.checked)} /> {c.intervals}</label>
        </section>
        <section className="circle-panel circle-key-details" aria-labelledby="circle-key-heading">
          <h2 id="circle-key-heading">{keyLabel(selected, mode)}</h2>
          <div className="circle-toggles" role="group" aria-label={c.key}>
            {modes.map((item) => <button type="button" key={item} aria-pressed={mode === item} onClick={() => chooseMode(item)}>{c[item]}</button>)}
          </div>
          {aliases.length > 1 && <div className="circle-toggles" role="group" aria-label={c.spellings}>
            {aliases.map((key) => <button type="button" key={key.fifths} aria-pressed={key === selected} onClick={() => choose(key)}>
              {tonicName(key, mode)} · {Math.abs(key.fifths)}{key.fifths > 0 ? '♯' : '♭'}
            </button>)}
          </div>}
          <div className="circle-signature">
            <h3>{c.signature}</h3><p>{signature}</p>
            <div className="circle-staff-options">
              <label><input type="checkbox" checked={staff} onChange={(e) => setStaff(e.target.checked)} /> {c.show}</label>
              {staff && <label>{c.clef} <select value={clef} onChange={(e) => setClef(e.target.value as Clef)}>
                {Object.entries(c.clefs).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select></label>}
            </div>
            {staff && <Signature selected={selected} clef={clef} label={`${c.clefs[clef]} · ${signature}`} />}
          </div>
          <div className="circle-relations">
            <button type="button" onClick={() => choose(selected, relative)}><small>{c.relative}</small>{keyLabel(selected, relative)}</button>
            <button type="button" onClick={() => choose(parallel.key, parallel.mode)}><small>{c.parallel}</small>{keyLabel(parallel.key, parallel.mode)}</button>
          </div>
          <div className="circle-scale"><h3>{c.scale}</h3><p>{scale.tones.map(({ pitch }) => noteName(pitch)).join(' · ')}</p>
            <a href={href(`scales/?${new URLSearchParams({ root: tonicName(selected, mode), type: mode })}`)}>{c.openScale} ↗</a>
          </div>
        </section>
      </div>

      <section className="circle-panel circle-harmony" aria-labelledby="circle-harmony-heading">
        <div className="circle-section-head">
          <h2 id="circle-harmony-heading">{c.chords}</h2>
          <div className="circle-toggles" role="group" aria-label={c.chords}>
            <button type="button" aria-pressed={!seventh} onClick={() => { stop(); setFret(null); setSeventh(false); }}>{c.triads}</button>
            <button type="button" aria-pressed={seventh} onClick={() => { stop(); setFret(null); setSeventh(true); }}>{c.sevenths}</button>
          </div>
        </div>
        <div className="circle-chords">
          {chords.map((chord) => <button type="button" key={chord.degree} aria-pressed={degree === chord.degree} onClick={() => listenChord(chord)}>
            <small>{chord.roman}</small><strong>{chord.symbol}</strong>
          </button>)}
        </div>
        <div className="circle-section-head">
          <label className="circle-field">{c.progression}
            <select value={preset} onChange={(e) => { stop(); setProgression(e.target.value as Progression); }}>
              {available.map((item) => <option value={item} key={item}>{c.progressionLabels[item]}</option>)}
            </select>
          </label>
          <div className="circle-toggles">
            <button type="button" className="circle-play" onClick={() => {
              setFret(null);
              listen(steps.map((step) => step.pitches), true, (step) => setDegree(steps[step].degree));
            }}>
              <Icon path={mdiPlay} size={0.9} aria-hidden="true" />{c.play}
            </button>
            <button type="button" onClick={stop}><Icon path={mdiStop} size={0.85} aria-hidden="true" />{c.stop}</button>
          </div>
        </div>
        <ol className="circle-progression" aria-label={c.progression}>
          {steps.map((chord, index) => <li key={index} data-playing={playing === index}><small>{chord.roman}</small>{chord.symbol}</li>)}
        </ol>
        {error && <p className="circle-error" role="alert">{c.error}</p>}

        <section className="circle-instruments" aria-label={c.selected}>
          <div className="circle-section-head"><h3>{active.symbol} · {active.pitches.map(noteName).join(' · ')}</h3>
            <a href={href(`chords/?${new URLSearchParams({ chord: active.symbol })}`)}>{c.openChord} ↗</a>
          </div>
          <FretboardGrid locale={locale} title={c.melody} instrument="acoustic" fretCount={fretCount}
            lastFret={5} stringCount={6} capo={0} pitches={fretPitches} selection={fret} marks={fretMarks}
            onSelect={(position, pitch) => { stop(); setFret(position); void player.play(pitch, 'acoustic').catch(() => setError(true)); }} />
          {fret && <p className="circle-fret-feedback">{stringName(fret.string, locale)} · {fretName(fret.fret, 0, locale)} · {formatPitch(fretPitches.get(positionKey(fret))!)}</p>}
          <div className="circle-piano" role="group" aria-label={c.piano}>
            {pianoNotes.map((pitch, index) => {
              const white = keyNames.includes(index);
              const preceding = keyNames.filter((value) => value < index).length;
              const spelled = activePitches.get(index) ?? pitch;
              return <button key={index} type="button" className={white ? 'piano-white' : 'piano-black'}
                data-tone={activePitches.has(index)} style={{ '--piano-key': preceding } as CSSProperties}
                aria-label={noteName(spelled)} onClick={() => {
                  stop();
                  void player.play(pitch, 'acoustic').catch(() => setError(true));
                }}>{noteName(spelled)}</button>;
            })}
          </div>
        </section>
      </section>

      <details className="circle-panel circle-advanced">
        <summary>{c.advanced}</summary>
        <div className="circle-section-head"><h3>{c.nearby}</h3><div className="circle-toggles">
          {nearbyKeys(selected).flatMap((key) => (['major', 'minor'] as const).map((item) =>
            <button type="button" key={`${key.fifths}:${item}`} onClick={() => { setComparisonKey(key.fifths); setComparisonMode(item); }}>{keyLabel(key, item)}</button>))}
        </div></div>
        <div className="circle-compare">
          <label className="circle-field">{c.compare}<select value={comparisonKey} onChange={(e) => setComparisonKey(Number(e.target.value))}>
            {keys.map((key) => <option key={key.fifths} value={key.fifths}>{keyLabel(key, comparisonMode)}</option>)}
          </select></label>
          <label className="circle-field">{c.comparison}<select value={comparisonMode} onChange={(e) => setComparisonMode(e.target.value as KeyMode)}>
            {modes.map((item) => <option key={item} value={item}>{c[item]}</option>)}
          </select></label>
        </div>
        <dl className="circle-comparison-result">
          <dt>{c.shared}</dt><dd>{compare.pairs.map(({ pitch, other }) => noteName(pitch) === noteName(other) ? noteName(pitch) : `${noteName(pitch)}/${noteName(other)}`).join(' · ') || '—'}</dd>
          <dt>{c.original}</dt><dd>{compare.firstOnly.map(noteName).join(' · ') || '—'}</dd>
          <dt>{c.other}</dt><dd>{compare.secondOnly.map(noteName).join(' · ') || '—'}</dd>
          <dt>{c.changes}</dt><dd>{alterations.join(' · ') || '—'}</dd>
        </dl>
        <div className="circle-section-head"><h3>{c.colour}</h3>
          {examples.length > 0 && <button type="button" onClick={stop}><Icon path={mdiStop} size={0.85} aria-hidden="true" />{c.stop}</button>}
        </div>
        {examples.length > 0 ? <ul className="circle-examples">{examples.map(({ name, symbols }) => (
          <li key={name}><button type="button" onClick={() => colorExample(symbols)}>
            <small>{name}</small><strong>{symbols.join(' → ')}</strong><Icon path={mdiPlay} size={0.85} aria-hidden="true" />
          </button></li>
        ))}</ul> : <p>{c.unavailable}</p>}
      </details>
    </main>
  );
}
