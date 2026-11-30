import { useEffect, useMemo, useState } from 'react';
import { FretboardGrid, fretName, stringName } from './FretboardGrid';
import type { Locale } from './locale';
import {
  convertProgression, getChordShape, keyTonics, maxCapoFret, parseProgression,
  recommendCapos, shapePositions, shiftKey, type CapoPlan, type ChordToken, type Key, type Mode,
} from './music/capo';
import { fretboardNotes, instruments, positionKey, type StringPosition } from './music/fretboard';
import { standardTuning, type GuitarShape } from './music/guitar';
import { createNotePlayer } from './music/note-player';
import { formatPitch, type SpelledPitch } from './music/pitch';
import './capo.css';

const labels = {
  en: {
    intro: 'Choose a key to sing in and keep the chord shapes you know.',
    scope: 'Steel-string acoustic · standard tuning E A D G B E',
    find: 'Find a capo position', check: 'Check a capo position',
    original: 'Original key', sounding: 'Sounding key', shape: 'Shape key', capo: 'Capo', noCapo: 'No capo',
    unchanged: 'Keep original key', any: 'Any shape key', preferred: 'Preferred shape key', only: 'Only this shape key',
    highest: 'Maximum fret', allowZero: 'Include no capo', physicalFrets: 'Instrument frets', fret: 'Fret',
    example: 'Load example', major: 'major', minor: 'minor',
    direction: 'Known information', knowShape: 'I know the shape key', knowSound: 'I know the sounding key',
    plans: 'Capo options', empty: 'No option meets these limits. Increase the maximum fret, allow other shape keys, or include no capo.',
    preferredReason: 'Your preferred shapes', commonReason: 'Common shape key', compareReason: 'Matches the selected key',
    openCount: 'open shapes', barreCount: 'barre shapes', unknownCount: 'unlisted shapes',
    input: 'Chord progression', optional: 'optional', sourceShapes: 'Chord shapes to play', sourceSound: 'Chords you want to hear',
    hint: 'Use spaces, bar lines or new lines between chords. Slash bass notes are supported.',
    result: 'Chord conversion', originalChords: 'Original', handChords: 'Play these shapes', soundsLike: 'Sounds as',
    copyShapes: 'Copy shapes', copySound: 'Copy sounding chords', copied: 'Copied', copyError: 'Select the result to copy it manually.',
    invalid: 'Check the highlighted chords before copying.', board: 'Capo on the fretboard',
    view: 'Open in interactive fretboard', chooseNote: 'Select a fret to hear its sounding note.',
    shapes: 'Chord fingering', open: 'Open shape', barre: 'Barre shape', unlisted: 'Fingering unlisted',
    string: 'String', relative: 'Relative fret', actual: 'Physical fret', pitch: 'Sounding note', finger: 'Finger',
    mute: 'Mute', openString: 'Open', audioError: 'The note could not play. Try tapping again.',
  },
  'zh-CN': {
    intro: '用熟悉的和弦按法，弹出适合自己嗓音的调。',
    scope: '钢弦木吉他 · 标准调弦 E A D G B E',
    find: '找夹位', check: '反查夹位',
    original: '原谱调', sounding: '实响调', shape: '按法调', capo: '夹位', noCapo: '不夹',
    unchanged: '保持原调', any: '任意按法调', preferred: '优先按法调', only: '只看此按法',
    highest: '最高夹位', allowZero: '包含不夹', physicalFrets: '木吉他实际品数', fret: '品',
    example: '载入弹唱示例', major: '大调', minor: '小调',
    direction: '已知条件', knowShape: '已知按法调', knowSound: '已知实响调',
    plans: '夹位方案', empty: '当前限制内没有方案。可以提高最高夹位、允许其他按法，或包含不夹的方案。',
    preferredReason: '优先采用你的按法', commonReason: '常用按法调', compareReason: '匹配目标实响调',
    openCount: '种开放指法', barreCount: '种横按指法', unknownCount: '种未收录指法',
    input: '和弦进行', optional: '选填', sourceShapes: '手上要按的和弦', sourceSound: '希望听到的和弦',
    hint: '可用空格、小节线或换行分隔，支持 C/E 这类斜线和弦。',
    result: '和弦对照', originalChords: '原谱', handChords: '手上按法', soundsLike: '目标实响',
    copyShapes: '复制按法', copySound: '复制实响', copied: '已复制', copyError: '请手动选中结果并复制。',
    invalid: '请修正高亮的和弦记号后再复制。', board: '指板夹位',
    view: '在互动指板中打开', chooseNote: '点一个弦品试听实响。',
    shapes: '和弦指法', open: '开放', barre: '横按', unlisted: '指法未收录',
    string: '琴弦', relative: '相对夹位', actual: '实际品位', pitch: '实响音', finger: '指号',
    mute: '闷弦', openString: '空弦', audioError: '声音暂时无法播放，请再点一次音符。',
  },
};

type Copy = (typeof labels)[Locale];
const modes: Mode[] = ['major', 'minor'];
const capoFrets = Array.from({ length: maxCapoFret + 1 }, (_, fret) => fret);
const keyId = (key: Key) => `${key.tonic}:${key.mode}`;
const planId = (plan: CapoPlan) => `${keyId(plan.shape)}:${plan.fret}`;
const keyLabel = (key: Key, copy: Copy) => `${key.tonic} ${copy[key.mode]}`;

function readKey(value: string): Key {
  const [tonic, mode] = value.split(':');
  return { tonic, mode: mode === 'minor' ? 'minor' : 'major' };
}

function KeyControl({ label, value, onChange, copy, mode, placeholder }: {
  label: string; value: string; onChange: (value: string) => void;
  copy: Copy; mode?: Mode; placeholder?: string;
}) {
  return (
    <label>{label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {placeholder && <option value="">{placeholder}</option>}
        {(mode ? [mode] : modes).map((keyMode) => <optgroup key={keyMode} label={copy[keyMode]}>
          {keyTonics.map((tonic) => {
            const key = { tonic, mode: keyMode };
            return <option key={keyId(key)} value={keyId(key)}>{keyLabel(key, copy)}</option>;
          })}
        </optgroup>)}
      </select>
    </label>
  );
}

function FretControl({ label, value, onChange, copy, choices = capoFrets }: {
  label: string; value: number; onChange: (value: number) => void; copy: Copy; choices?: readonly number[];
}) {
  return <label>{label}
    <select value={value} onChange={(event) => onChange(Number(event.target.value))}>
      {choices.map((fret) => <option key={fret} value={fret}>
        {fret === 0 ? copy.noCapo : `${fret} ${copy.fret}`}
      </option>)}
    </select>
  </label>;
}

function CopyChords({ caption, tokens, disabled, copy }: {
  caption: string; tokens: readonly ChordToken[]; disabled: boolean; copy: Copy;
}) {
  const [status, setStatus] = useState<'copied' | 'copyError' | null>(null);
  const text = tokens.map((token) => token.text).join('');

  async function copyText() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('copied');
    } catch {
      setStatus('copyError');
    }
  }

  return <div className="capo-copy-control">
    <button type="button" onClick={() => void copyText()} disabled={disabled}>{caption}</button>
    {status && <span role="status">{copy[status]}</span>}
  </div>;
}

function ChordText({ title, tokens }: { title: string; tokens: readonly ChordToken[] }) {
  return <section className="capo-chord-column">
    <h3>{title}</h3>
    <pre>{tokens.map((token, index) => token.invalid
      ? <mark key={index}>{token.text}</mark>
      : <span key={index}>{token.text}</span>)}</pre>
  </section>;
}

function CapoBoard({ locale, copy, fret, fretCount, shape, siteRoot, href }: {
  locale: Locale; copy: Copy; fret: number; fretCount: number; shape?: GuitarShape;
  siteRoot: string; href: (target: string) => string;
}) {
  const [selected, setSelected] = useState<StringPosition | null>(null);
  const [audioError, setAudioError] = useState(false);
  const [player] = useState(() => createNotePlayer(siteRoot));
  const notes = useMemo(() => fretboardNotes(standardTuning, fretCount, fret), [fretCount, fret]);
  const pitches = useMemo(() => new Map(notes.map((note) => [positionKey(note), note.pitch])), [notes]);
  const fingers = shape ? shapePositions(shape, fret) : [];
  const marks = new Set(fingers.flatMap((finger) => finger.fret === null ? [] : [positionKey(finger)]));
  const playing = selected && pitches.get(positionKey(selected));
  const lastFret = Math.min(fretCount, Math.max(12, fret + 4));
  const params = new URLSearchParams({
    instrument: 'acoustic', tuning: 'standard', frets: String(fretCount), capo: String(fret),
  });
  if (selected) {
    params.set('string', String(selected.string));
    params.set('fret', String(selected.fret));
  }

  useEffect(() => () => player.dispose(), [player]);

  function play(position: StringPosition, pitch: SpelledPitch) {
    setSelected(position);
    setAudioError(false);
    void player.play(pitch, 'acoustic').catch(() => setAudioError(true));
  }

  return <section className="capo-panel capo-board-panel" aria-labelledby="capo-board-title">
    <div className="capo-board-heading">
      <div>
        <h2 id="capo-board-title">{copy.board}</h2>
        <p>{copy.scope}</p>
      </div>
      <a className="back-link" href={href(`fretboard/?${params}`)}>{copy.view} →</a>
    </div>
    <FretboardGrid
      locale={locale} title={copy.board} instrument="acoustic" fretCount={fretCount}
      lastFret={lastFret} stringCount={6} capo={fret} pitches={pitches}
      selection={selected} matchKeys={marks} onSelect={play}
    />
    <p role="status">
      {selected && playing ? <>
        <strong>{formatPitch(playing)}</strong> · {stringName(selected.string, locale)} · {fretName(selected.fret, fret, locale)}
        {fret > 0 && <> · {copy.actual} {selected.fret} · {copy.relative} {selected.fret - fret}</>}
      </> : copy.chooseNote}
    </p>
    {audioError && <p role="alert">{copy.audioError}</p>}
    {shape && <div className="capo-fingers">
      <table>
        <thead><tr>
          <th>{copy.string}</th><th>{copy.relative}</th><th>{copy.actual}</th><th>{copy.finger}</th><th>{copy.pitch}</th>
        </tr></thead>
        <tbody>{fingers.map((finger) => <tr key={finger.string}>
          <th scope="row">{finger.string}</th>
          {finger.fret === null ? <td colSpan={4}>{copy.mute}</td> : <>
            <td>{finger.relativeFret === 0 ? `0 · ${copy.openString}` : finger.relativeFret}</td>
            <td>{finger.fret}</td><td>{finger.finger ?? '—'}</td><td>{formatPitch(finger.pitch)}</td>
          </>}
        </tr>)}</tbody>
      </table>
    </div>}
  </section>;
}

export function CapoCalculator({ locale, title, siteRoot, href }: {
  locale: Locale; title: string; siteRoot: string; href: (target: string) => string;
}) {
  const copy = labels[locale];
  const [mode, setMode] = useState<'find' | 'check'>('find');
  const [sourceId, setSourceId] = useState('E:major');
  const [targetId, setTargetId] = useState('');
  const [preferredId, setPreferredId] = useState('');
  const [onlyPreferred, setOnlyPreferred] = useState(false);
  const [highest, setHighest] = useState(7);
  const [includeOpen, setIncludeOpen] = useState(true);
  const [manualFret, setManualFret] = useState(2);
  const [known, setKnown] = useState<'shape' | 'sound'>('shape');
  const [knownId, setKnownId] = useState('C:major');
  const [fretCount, setFretCount] = useState(instruments.acoustic.defaultFretCount);
  const [progression, setProgression] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [selectedChord, setSelectedChord] = useState('');
  const source = readKey(sourceId);
  const target = targetId ? readKey(targetId) : source;
  const preferred = preferredId ? readKey(preferredId) : null;
  const knownKey = readKey(knownId);
  const tokens = useMemo(() => parseProgression(progression), [progression]);
  const plans = mode === 'find'
    ? recommendCapos({ target, source, progression: tokens, preferred, onlyPreferred, highest, includeOpen })
    : [];
  const plan = plans.find((candidate) => planId(candidate) === selectedId) ?? plans[0];
  const result = mode === 'find'
    ? plan && { input: source, shape: plan.shape, sound: target, fret: plan.fret }
    : {
        input: knownKey,
        shape: known === 'shape' ? knownKey : shiftKey(knownKey, -manualFret),
        sound: known === 'sound' ? knownKey : shiftKey(knownKey, manualFret),
        fret: manualFret,
      };
  const showProgression = progression.trim().length > 0;
  const invalid = tokens.some((token) => token.invalid);
  const shapes = result ? convertProgression(tokens, result.input, result.shape) : [];
  const sounding = result ? convertProgression(tokens, result.input, result.sound) : [];
  const chords = [...new Map(shapes.flatMap((token) => token.chord ? [[token.text, getChordShape(token.chord)] as const] : [])).entries()];
  const chosenChord = chords.find(([name]) => name === selectedChord) ?? chords.find(([, shape]) => shape) ?? chords[0];

  function changeSource(value: string) {
    if (readKey(value).mode !== source.mode) {
      setTargetId('');
      setPreferredId('');
      setOnlyPreferred(false);
    }
    setSourceId(value);
  }

  function loadExample() {
    setMode('find');
    setSourceId('E:major');
    setTargetId('');
    setPreferredId('D:major');
    setOnlyPreferred(false);
    setHighest(7);
    setIncludeOpen(true);
    setSelectedId('');
    setSelectedChord('');
    setProgression('E – A – B – C♯m');
  }

  return (
    <main className="site-width capo-page" id="main-content" tabIndex={-1}>
      <header className="capo-heading">
        <h1>{title}</h1>
        <p>{copy.intro}</p>
      </header>
      <div className="capo-mode" role="group" aria-label={title}>
        <button type="button" aria-pressed={mode === 'find'} onClick={() => setMode('find')}>{copy.find}</button>
        <button type="button" aria-pressed={mode === 'check'} onClick={() => setMode('check')}>{copy.check}</button>
      </div>

      <div className="capo-layout">
        <section className="capo-panel">
          <div className="capo-fields">
            {mode === 'find' ? <>
              <KeyControl label={copy.original} value={sourceId} onChange={changeSource} copy={copy} />
              <KeyControl label={copy.sounding} value={targetId} onChange={setTargetId} copy={copy} mode={source.mode} placeholder={copy.unchanged} />
              <KeyControl label={copy.preferred} value={preferredId} onChange={(value) => {
                setPreferredId(value);
                if (!value) setOnlyPreferred(false);
                setSelectedId('');
              }} copy={copy} mode={source.mode} placeholder={copy.any} />
              <FretControl label={copy.highest} value={highest} onChange={setHighest} copy={copy} />
              <label className="capo-check"><input type="checkbox" checked={onlyPreferred} disabled={!preferredId}
                onChange={(event) => setOnlyPreferred(event.target.checked)} />{copy.only}</label>
              <label className="capo-check"><input type="checkbox" checked={includeOpen}
                onChange={(event) => setIncludeOpen(event.target.checked)} />{copy.allowZero}</label>
            </> : <>
              <FretControl label={copy.capo} value={manualFret} onChange={setManualFret} copy={copy} />
              <label>{copy.direction}
                <select value={known} onChange={(event) => setKnown(event.target.value === 'sound' ? 'sound' : 'shape')}>
                  <option value="shape">{copy.knowShape}</option><option value="sound">{copy.knowSound}</option>
                </select>
              </label>
              <KeyControl label={known === 'shape' ? copy.shape : copy.sounding} value={knownId} onChange={setKnownId} copy={copy} />
            </>}
            <FretControl label={copy.physicalFrets} value={fretCount} onChange={setFretCount} copy={copy} choices={instruments.acoustic.fretCounts} />
          </div>
          <label className="capo-progression">
            <span>{mode === 'find' ? copy.input : known === 'shape' ? copy.sourceShapes : copy.sourceSound} · {copy.optional}</span>
            <textarea value={progression} onChange={(event) => setProgression(event.target.value)} rows={3}
              placeholder="E | A | B | C♯m" spellCheck={false} autoCapitalize="off" aria-describedby="capo-input-hint" />
          </label>
          <p id="capo-input-hint">{copy.hint}</p>
          <button type="button" className="capo-example" onClick={loadExample}>{copy.example}</button>
        </section>

        <section className="capo-panel" aria-labelledby="capo-options-title">
          <h2 id="capo-options-title">{mode === 'find' ? copy.plans : copy.result}</h2>
          {result ? <>
            <dl className="capo-main-result" aria-live="polite">
              <div><dt>{copy.shape}</dt><dd>{keyLabel(result.shape, copy)}</dd></div>
              <div><dt>{copy.capo}</dt><dd>{result.fret ? `${result.fret} ${copy.fret}` : copy.noCapo}</dd></div>
              <div><dt>{copy.sounding}</dt><dd>{keyLabel(result.sound, copy)}</dd></div>
            </dl>
            {mode === 'find' && <ul className="capo-plans">
              {plans.map((option) => <li key={planId(option)}>
                <button type="button" aria-pressed={option === plan} onClick={() => setSelectedId(planId(option))}>
                  <span><strong>{keyLabel(option.shape, copy)}</strong><span>{option.fret ? `${copy.capo} · ${option.fret} ${copy.fret}` : copy.noCapo}</span></span>
                  <small>
                    {option.preferred ? copy.preferredReason : option.common ? copy.commonReason : copy.compareReason}
                    {showProgression && <> · {option.open} {copy.openCount} · {option.barre} {copy.barreCount} · {option.unknown} {copy.unknownCount}</>}
                  </small>
                </button>
              </li>)}
            </ul>}
          </> : <p role="status">{copy.empty}</p>}
        </section>
      </div>

      {result && showProgression && <section className="capo-panel capo-conversion" aria-labelledby="capo-conversion-title">
        <h2 id="capo-conversion-title">{copy.result}</h2>
        {invalid && <p className="capo-warning" role="status">{copy.invalid}</p>}
        <div className="capo-chord-grid">
          <ChordText title={copy.originalChords} tokens={tokens} />
          <ChordText title={copy.handChords} tokens={shapes} />
          <ChordText title={copy.soundsLike} tokens={sounding} />
        </div>
        <div className="capo-copy-actions">
          <CopyChords key={`shape:${keyId(result.shape)}:${progression}`} caption={copy.copyShapes} tokens={shapes} disabled={invalid} copy={copy} />
          <CopyChords key={`sound:${keyId(result.sound)}:${progression}`} caption={copy.copySound} tokens={sounding} disabled={invalid} copy={copy} />
        </div>
        {chords.length > 0 && <>
          <h3>{copy.shapes}</h3>
          <div className="capo-chord-buttons">
            {chords.map(([name, shape]) => <button key={name} type="button" aria-pressed={chosenChord?.[0] === name}
              onClick={() => setSelectedChord(name)}>
              <strong>{name}</strong> · {shape ? shape.barres?.length ? copy.barre : copy.open : copy.unlisted}
            </button>)}
          </div>
        </>}
      </section>}
      {result && <CapoBoard
        key={`${result.fret}:${fretCount}`}
        locale={locale} copy={copy} fret={result.fret} fretCount={fretCount}
        shape={chosenChord?.[1]} siteRoot={siteRoot} href={href}
      />}
    </main>
  );
}
