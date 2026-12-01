import { mdiMusicNote, mdiPlay, mdiStop } from '@mdi/js';
import { Icon } from '@mdi/react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import type { Locale } from './locale';
import {
  chordNamesFor, chordRoots, chordTypes, customChord, noteName, parseChordNotes,
  parseChordSymbol, spellChordPitch, type ChordDefinition, type ChordType,
} from './music/chord-symbol';
import { openChordNames } from './music/chord-shapes';
import { findChordVoicings, type Voicing, type VoicingPosition } from './music/chord-voicings';
import { fretInlayCount, instruments } from './music/fretboard';
import { guitarStrings } from './music/guitar';
import { createNotePlayer } from './music/note-player';
import { formatPitch, parsePitch, pitchClass, semitoneIndex } from './music/pitch';
import './chord-library.css';

type Guitar = 'acoustic' | 'electric';
const initialChord = parseChordSymbol('C')!;
const initialNotes = parseChordNotes('A C E G')!;
const positions: VoicingPosition[] = ['any', 'open', 'barre', 'upper'];

const words = {
  en: {
    names: 'Chord name', custom: 'Custom notes', query: 'Find a chord', search: 'Search',
    example: 'e.g. G7, D♭maj7, C/E', compare: 'Possible chord names', customInput: 'Notes',
    required: 'Required notes (optional)', invalid: 'Check the chord symbol or use Custom notes.',
    invalidNotes: 'Enter at least two different notes. Required notes must be in the set.',
    lookup: 'Build a chord', root: 'Root', quality: 'Type', major: 'Major',
    minor: 'Minor', bass: 'Lowest note', anyBass: 'Any bass', lockBass: 'Set by chord symbol',
    common: 'Common chords', shape: 'Voicing', choices: 'Voicings', more: 'Show more',
    filters: 'Filters', guitar: 'Guitar sound', acoustic: 'Steel-string acoustic', electric: 'Clean electric',
    fretCount: 'Frets', position: 'Position', positions: ['Any', 'Open', 'Barre', 'Upper'],
    span: 'Max fret span', allow: 'Allow barres', complete: 'Full note set',
    theoretical: 'Chord tones', sounds: 'Sounding notes', omitted: 'Omitted notes',
    strum: 'Downstrum', arpeggio: 'Play string by string', stop: 'Stop audio',
    open: 'Open', mute: 'Mute', barre: 'Barre', fret: 'Fret', string: 'String', finger: 'Finger',
    curated: 'Common shape', generated: 'Generated shape',
    noShapes: 'No voicings match these filters.', tooMany: 'Six strings cannot play more than six distinct notes at once.',
    reset: 'Reset filters', audioError: 'Could not play the samples. Try again.',
    variations: 'Altered dominant options',
  },
  'zh-CN': {
    names: '和弦名称', custom: '自定义音组', query: '查找和弦', search: '查找',
    example: '例如 G7、D♭maj7、C/E', compare: '可能的和弦名称', customInput: '音名',
    required: '必含音（可选）', invalid: '请核对和弦名称，也可直接输入自定义音组。',
    invalidNotes: '请至少输入两个不同的音。必含音须来自当前音组。',
    lookup: '按根音和类型查找', root: '根音', quality: '类型', major: '大三和弦',
    minor: '小三和弦', bass: '最低音', anyBass: '不限最低音', lockBass: '由和弦名称指定',
    common: '常用和弦', shape: '指法', choices: '指法列表', more: '显示更多',
    filters: '筛选', guitar: '吉他音色', acoustic: '钢弦木吉他', electric: '电吉他清音',
    fretCount: '实际品数', position: '把位', positions: ['不限', '开放', '横按', '高把位'],
    span: '最大跨品', allow: '允许横按', complete: '完整音组',
    theoretical: '组成音', sounds: '逐弦实响', omitted: '省略音',
    strum: '下扫试听', arpeggio: '逐弦试听', stop: '停止试听',
    open: '空弦', mute: '闷弦', barre: '横按', fret: '品', string: '弦', finger: '指',
    curated: '常用指法', generated: '生成指法',
    noShapes: '当前条件下没有可用指法。', tooMany: '六根弦无法同时发出超过六个不同的音。',
    reset: '重置筛选', audioError: '音色暂时无法播放，请重试。',
    variations: '变化属七选项',
  },
} as const;

type Copy = (typeof words)[Locale];

function stringLabel(copy: Copy, locale: Locale, string: number) {
  return locale === 'zh-CN' ? `${string} ${copy.string}` : `${copy.string} ${string}`;
}

function fretLabel(copy: Copy, locale: Locale, fret: number) {
  return locale === 'zh-CN' ? `${fret} ${copy.fret}` : `${copy.fret} ${fret}`;
}

function chordSelectLabel(type: ChordType, copy: Copy) {
  return type === '' ? copy.major : type === 'm' ? copy.minor : type;
}

export function ChordDiagram({ chord, voicing, instrument, fretCount, playing, locale, onPlay }: {
  chord: ChordDefinition; voicing: Voicing; instrument: Guitar; fretCount: number;
  playing: readonly number[]; locale: Locale; onPlay: (index: number | 'strum' | 'arpeggio') => void;
}) {
  const copy = words[locale];
  const frets = voicing.shape.strings.flatMap((fingering) => fingering && fingering.fret > 0 ? [fingering.fret] : []);
  const first = Math.min(...frets) <= 2 || !frets.length ? 1 : Math.min(...frets);
  const rows = Math.min(fretCount - first + 1, Math.max(4, Math.max(...frets, first) - first + 1));
  function x(index: number) { return `${(index + 0.5) * 100 / 6}%`; }
  function y(fret: number) { return `${(fret - first + 0.5) * 100 / rows}%`; }

  return (
    <div className="chord-diagram" role="group" aria-label={`${chord.name} · ${copy.shape}`}>
      <div className="chord-board-labels" aria-hidden="true">{guitarStrings.map((string) => <span key={string}>{string}</span>)}</div>
      <div className="chord-board-top">
        {voicing.shape.strings.map((note, index) => {
          const actual = voicing.pitches[index];
          const root = actual && pitchClass(actual) === pitchClass(chord.root);
          if (!note) return <span className="chord-open-marker" key={index} aria-label={`${stringLabel(copy, locale, guitarStrings[index])} · ${copy.mute}`}>×</span>;
          if (note.fret > 0 || !actual) return <span key={index} />;
          return <button type="button" className="chord-open-marker" data-root={root} data-playing={playing.includes(index)} key={index}
            aria-label={`${stringLabel(copy, locale, guitarStrings[index])} · ${copy.open} · ${formatPitch(spellChordPitch(chord, actual))}${root ? ` · ${copy.root}` : ''}`}
            onClick={() => onPlay(index)}>○</button>;
        })}
      </div>
      <div className="chord-board" data-nut={first === 1} style={{ '--rows': rows } as CSSProperties}>
        <div className="chord-board-frets" aria-hidden="true">
          {Array.from({ length: rows }, (_, index) => {
            const fret = first + index;
            return <div key={fret}><span>{fret}</span><i data-dots={fretInlayCount(instrument, fretCount, fret)} /></div>;
          })}
        </div>
        <div className="chord-board-strings" aria-hidden="true">{guitarStrings.map((string) => <i key={string} />)}</div>
        {voicing.shape.barres?.map((barre) => (
          <span className="chord-board-barre" aria-hidden="true" key={`${barre.fret}:${barre.fromString}`}
            style={{ left: x(6 - barre.fromString), right: x(barre.toString - 1), top: y(barre.fret) }} />
        ))}
        {voicing.shape.strings.map((note, index) => {
          const actual = voicing.pitches[index];
          if (!note || !actual || !('finger' in note)) return null;
          const root = pitchClass(actual) === pitchClass(chord.root);
          return <button type="button" key={index} className="chord-finger" data-root={root} data-playing={playing.includes(index)}
            style={{ left: x(index), top: y(note.fret) }}
            aria-label={`${stringLabel(copy, locale, guitarStrings[index])} · ${fretLabel(copy, locale, note.fret)} · ${formatPitch(spellChordPitch(chord, actual))}${root ? ` · ${copy.root}` : ''}`}
            onClick={() => onPlay(index)}>{note.finger}</button>;
        })}
      </div>
    </div>
  );
}

export function ChordLibrary({ locale, title, siteRoot, href }: { locale: Locale; title: string; siteRoot: string; href: (target: string) => string }) {
  const copy = words[locale];
  const [mode, setMode] = useState<'named' | 'custom'>('named');
  const [linked] = useState(() => parseChordSymbol(new URLSearchParams(window.location.search).get('chord') ?? '') ?? initialChord);
  const [query, setQuery] = useState(linked.name);
  const [named, setNamed] = useState(linked);
  const [alternatives, setAlternatives] = useState(linked.alternatives ?? []);
  const [root, setRoot] = useState<string>(() => chordRoots.find((name) => pitchClass(parsePitch(`${name}4`)!) === pitchClass(linked.root))!);
  const [quality, setQuality] = useState<ChordType>(() =>
    chordTypes.find((type) => type === linked.name.slice(noteName(linked.root).length)) ?? '');
  const [notesText, setNotesText] = useState('A C E G');
  const [requiredText, setRequiredText] = useState('');
  const [customRoot, setCustomRoot] = useState('');
  const [customBass, setCustomBass] = useState('');
  const [custom, setCustom] = useState(() => customChord(initialNotes, initialNotes[0]));
  const [customNames, setCustomNames] = useState(() => chordNamesFor(initialNotes));
  const [problem, setProblem] = useState<'invalid' | 'invalidNotes' | null>(null);
  const [instrument, setInstrument] = useState<Guitar>('acoustic');
  const [fretCount, setFretCount] = useState(instruments.acoustic.defaultFretCount);
  const [position, setPosition] = useState<VoicingPosition>('any');
  const [maxSpan, setMaxSpan] = useState(4);
  const [allowBarre, setAllowBarre] = useState(true);
  const [completeOnly, setCompleteOnly] = useState(false);
  const [bassFilter, setBassFilter] = useState('');
  const [shapeKey, setShapeKey] = useState('');
  const [limit, setLimit] = useState(12);
  const [playing, setPlaying] = useState<number[]>([]);
  const [audioError, setAudioError] = useState(false);
  const featureRef = useRef<HTMLElement>(null);
  const [player] = useState(() => createNotePlayer(siteRoot));
  const chord = mode === 'named' ? named : custom;
  const editedNotes = useMemo(() => parseChordNotes(notesText) ?? [], [notesText]);
  const voicings = useMemo(() => findChordVoicings(chord, {
    fretCount, position, maxSpan, allowBarre, completeOnly, bass: bassFilter ? parsePitch(`${bassFilter}4`)! : undefined,
  }), [chord, fretCount, position, maxSpan, allowBarre, completeOnly, bassFilter]);
  const selected = voicings.find((candidate) => candidate.key === shapeKey) ?? voicings[0];
  const distinct = new Set(chord.tones.map(({ pitch }) => pitchClass(pitch))).size;
  const fullSetImpossible = distinct > 6 && (completeOnly || chord.tones.every((tone) => tone.required));

  function stopAudio() {
    player.stop();
    setPlaying([]);
    setAudioError(false);
  }

  useEffect(() => {
    function stopOnHide() {
      if (document.hidden) {
        player.stop();
        setPlaying([]);
      }
    }
    document.addEventListener('visibilitychange', stopOnHide);
    window.addEventListener('pagehide', player.stop);
    return () => {
      document.removeEventListener('visibilitychange', stopOnHide);
      window.removeEventListener('pagehide', player.stop);
      player.dispose();
    };
  }, [player]);

  function changeVoicings() {
    stopAudio();
    setLimit(12);
    setShapeKey('');
  }

  function loadName(symbol: string) {
    const next = parseChordSymbol(symbol);
    setQuery(symbol);
    if (!next) {
      setProblem('invalid');
      return;
    }
    setProblem(null);
    setMode('named');
    setNamed(next);
    if (next.alternatives) setAlternatives(next.alternatives);
    else if (!alternatives.includes(symbol)) setAlternatives([]);
    const displayedRoot = noteName(next.root);
    const rootOption = chordRoots.find((candidate) => pitchClass(parsePitch(`${candidate}4`)!) === pitchClass(next.root))!;
    setRoot(rootOption);
    const suffix = next.name.slice(displayedRoot.length);
    if (chordTypes.includes(suffix as ChordType)) setQuality(suffix as ChordType);
    setBassFilter('');
    changeVoicings();
  }

  function submitCustom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const notes = parseChordNotes(notesText);
    const required = parseChordNotes(requiredText);
    if (!notes || notes.length < 2 || !required || required.some((item) => !notes.some((note) => pitchClass(note) === pitchClass(item)))) {
      setProblem('invalidNotes');
      return;
    }
    const chosenRoot = notes.find((note) => noteName(note) === customRoot) ?? notes[0];
    const bass = notes.find((note) => noteName(note) === customBass);
    setCustom(customChord(notes, chosenRoot, bass, required.length ? required : notes));
    setCustomNames(chordNamesFor(notes, bass));
    setProblem(null);
    setBassFilter('');
    changeVoicings();
  }

  function switchMode(next: typeof mode) {
    setMode(next);
    setProblem(null);
    setBassFilter('');
    changeVoicings();
  }

  function play(target: number | 'strum' | 'arpeggio') {
    if (!selected) return;
    setPlaying([]);
    setAudioError(false);
    const strings = selected.pitches.flatMap((pitch, index) =>
      pitch && (typeof target !== 'number' || target === index) ? [{ pitch, index }] : []);
    if (target === 'arpeggio') strings.sort((a, b) => semitoneIndex(a.pitch) - semitoneIndex(b.pitch));
    void player.playNotes(strings.map(({ pitch }) => pitch), instrument, target === 'arpeggio' ? 0.19 : 0.023,
      (index) => setPlaying(target === 'strum' ? strings.slice(0, index + 1).map((note) => note.index) : [strings[index].index]),
      () => setPlaying([])).catch(() => setAudioError(true));
  }

  function defaultFilters() {
    setPosition('any');
    setMaxSpan(4);
    setAllowBarre(true);
    setCompleteOnly(false);
    setBassFilter('');
    changeVoicings();
  }

  const bassNotes = [...new Map(chord.tones.map(({ pitch }) => [pitchClass(pitch), pitch])).values()];
  return (
    <main id="main-content" className="site-width chord-page" tabIndex={-1}>
      <h1>{title}</h1>
      <div className="chord-search">
        <div className="chord-mode">
          <button type="button" aria-pressed={mode === 'named'} onClick={() => switchMode('named')}>{copy.names}</button>
          <button type="button" aria-pressed={mode === 'custom'} onClick={() => switchMode('custom')}>{copy.custom}</button>
        </div>
        {mode === 'named' ? <>
          <form className="chord-search-form" onSubmit={(event) => { event.preventDefault(); loadName(query); }}>
            <input aria-label={copy.query} placeholder={copy.example} value={query} maxLength={80}
              onChange={(event) => { setQuery(event.target.value); setProblem(null); }} />
            <button className="chord-primary" type="submit">{copy.search}</button>
          </form>
          <div className="chord-quick" aria-label={copy.common}>
            {openChordNames.map((name) => <button key={name} type="button" aria-pressed={named.name === name} onClick={() => loadName(name)}>{name}</button>)}
          </div>
          {alternatives.length > 0 && <div className="chord-quick" aria-label={copy.variations}>
            {alternatives.map((name) => <button type="button" key={name} aria-pressed={named.name === name} onClick={() => loadName(name)}>{name}</button>)}
          </div>}
        </> : <form className="chord-custom" onSubmit={submitCustom}>
          <label>{copy.customInput}<input value={notesText} maxLength={120} onChange={(event) => setNotesText(event.target.value)} /></label>
          <label>{copy.required}<input value={requiredText} maxLength={120} onChange={(event) => setRequiredText(event.target.value)} /></label>
          <label>{copy.root}<select value={editedNotes.some((note) => noteName(note) === customRoot) ? customRoot : editedNotes[0] ? noteName(editedNotes[0]) : ''}
            onChange={(event) => setCustomRoot(event.target.value)}>
            {editedNotes.map((note) => <option key={pitchClass(note)}>{noteName(note)}</option>)}
          </select></label>
          <label>{copy.bass}<select value={editedNotes.some((note) => noteName(note) === customBass) ? customBass : ''}
            onChange={(event) => setCustomBass(event.target.value)}>
            <option value="">{copy.anyBass}</option>
            {editedNotes.map((note) => <option key={pitchClass(note)}>{noteName(note)}</option>)}
          </select></label>
          <button className="chord-primary" type="submit">{copy.search}</button>
        </form>}
        {problem && <p role="alert" className="chord-error">{copy[problem]}</p>}
      </div>

      <div className="chord-workspace">
        <section ref={featureRef} className="chord-feature" aria-label={copy.shape}>
          <header className="chord-feature-top">
            <h2>{chord.name}</h2>
          <a className="chord-practice-link" href={href(`chord-practice/?${new URLSearchParams({ chord: chord.name })}`)}>
            {locale === 'zh-CN' ? '练这个和弦' : 'Practice this chord'} ↗
          </a>
          {['', 'm', 'dim', 'aug'].includes(chord.name.slice(noteName(chord.root).length).split('/')[0]) && (
            <a className="chord-practice-link" href={href(`arpeggio-practice/?${new URLSearchParams({
              root: noteName(chord.root), quality: chord.name.slice(noteName(chord.root).length).split('/')[0],
            })}`)}>{locale === 'zh-CN' ? '练琶音和转位' : 'Practice arpeggios'} ↗</a>
          )}
            {selected && <span>{selected.curated ? copy.curated : copy.generated}</span>}
          </header>
          <div className="chord-feature-grid">
            {selected && <div className="chord-feature-board">
              <ChordDiagram chord={chord} voicing={selected} instrument={instrument} fretCount={fretCount} playing={playing} locale={locale} onPlay={play} />
              <div className="chord-audio-actions">
                <button type="button" className="chord-primary" onClick={() => play('strum')}><Icon path={mdiPlay} size={0.86} aria-hidden="true" />{copy.strum}</button>
                <button type="button" onClick={() => play('arpeggio')}><Icon path={mdiMusicNote} size={0.8} aria-hidden="true" />{copy.arpeggio}</button>
                {playing.length > 0 && <button type="button" aria-label={copy.stop} onClick={stopAudio}><Icon path={mdiStop} size={0.86} aria-hidden="true" /></button>}
              </div>
            </div>}
            <div className="chord-facts">
              <h3>{copy.theoretical}</h3>
              <div className="chord-tones">
                {chord.tones.map(({ pitch, degree }) => <span key={degree + noteName(pitch)} data-root={pitchClass(pitch) === pitchClass(chord.root)}>
                  {noteName(pitch)}{degree && <small>{degree === 'bass' ? copy.bass : degree.replaceAll('b', '♭').replaceAll('#', '♯')}</small>}
                </span>)}
              </div>
              {mode === 'custom' && customNames.length > 0 && <div className="chord-meta"><strong>{copy.compare}</strong><span>{customNames.join(' · ')}</span></div>}
              {selected ? <>
                <div className="chord-meta"><strong>{copy.bass}</strong><span>{formatPitch(spellChordPitch(chord, selected.lowest))}</span></div>
                {selected.omitted.length > 0 && <div className="chord-meta"><strong>{copy.omitted}</strong><span>{selected.omitted.map(({ pitch }) => noteName(pitch)).join(' · ')}</span></div>}
                <h3>{copy.sounds}</h3>
                <ol className="chord-sounding">
                  {selected.shape.strings.map((note, index) => {
                    const actual = selected.pitches[index];
                    return <li key={index}>
                      <button type="button" disabled={!note} data-playing={playing.includes(index)} onClick={() => play(index)}>
                        <span>{stringLabel(copy, locale, guitarStrings[index])}</span>
                        <span>{note?.fret ? fretLabel(copy, locale, note.fret) : note ? copy.open : copy.mute}
                          {note && 'finger' in note && <small>{copy.finger} {note.finger}</small>}</span>
                        <strong>{actual ? formatPitch(spellChordPitch(chord, actual)) : '×'}</strong>
                      </button>
                    </li>;
                  })}
                </ol>
              </> : <div className="chord-empty" role="status"><p>{fullSetImpossible ? copy.tooMany : copy.noShapes}</p>
                <button type="button" onClick={defaultFilters}>{copy.reset}</button>
              </div>}
            </div>
          </div>
          {audioError && <p role="alert" className="chord-error">{copy.audioError}</p>}
        </section>

        <aside className="chord-rail">
          <section className="chord-filter-panel" aria-label={copy.filters}>
            <h2>{copy.filters}</h2>
            {mode === 'named' && <fieldset><legend>{copy.lookup}</legend><div className="chord-paired">
              <select aria-label={copy.root} value={root} onChange={(event) => loadName(event.target.value + quality)}>
                {chordRoots.map((name) => <option key={name}>{name}</option>)}
              </select>
              <select aria-label={copy.quality} value={quality} onChange={(event) => loadName(root + event.target.value)}>
                {chordTypes.map((type) => <option key={type} value={type}>{chordSelectLabel(type, copy)}</option>)}
              </select>
            </div></fieldset>}
            <div className="chord-paired">
              <label>{copy.guitar}<select value={instrument} onChange={(event) => {
                const value = event.target.value as Guitar;
                setInstrument(value);
                setFretCount(instruments[value].defaultFretCount);
                changeVoicings();
              }}><option value="acoustic">{copy.acoustic}</option><option value="electric">{copy.electric}</option></select></label>
              <label>{copy.fretCount}<select value={fretCount} onChange={(event) => { setFretCount(Number(event.target.value)); changeVoicings(); }}>
                {instruments[instrument].fretCounts.map((value) => <option key={value}>{value}</option>)}
              </select></label>
            </div>
            <fieldset><legend>{copy.position}</legend><div className="chord-positions">
              {positions.map((value, index) => <button type="button" key={value} aria-pressed={value === position}
                onClick={() => { setPosition(value); if (value === 'barre') setAllowBarre(true); changeVoicings(); }}>{copy.positions[index]}</button>)}
            </div></fieldset>
            <div className="chord-paired">
              <label>{copy.span}<select value={maxSpan} onChange={(event) => { setMaxSpan(Number(event.target.value)); changeVoicings(); }}>
                {[1, 2, 3, 4, 5].map((value) => <option key={value}>{value}</option>)}</select></label>
              <label>{copy.bass}<select value={chord.bass ? noteName(chord.bass) : bassFilter} disabled={Boolean(chord.bass)}
                onChange={(event) => { setBassFilter(event.target.value); changeVoicings(); }}>
                {chord.bass ? <option value={noteName(chord.bass)}>{noteName(chord.bass)} · {copy.lockBass}</option> : <>
                  <option value="">{copy.anyBass}</option>
                  {bassNotes.map((note) => <option key={pitchClass(note)}>{noteName(note)}</option>)}
                </>}
              </select></label>
            </div>
            <div className="chord-toggles">
              <label><input type="checkbox" checked={allowBarre} onChange={(event) => {
                setAllowBarre(event.target.checked);
                if (!event.target.checked && position === 'barre') setPosition('any');
                changeVoicings();
              }} />{copy.allow}</label>
              <label><input type="checkbox" checked={completeOnly} onChange={(event) => { setCompleteOnly(event.target.checked); changeVoicings(); }} />{copy.complete}</label>
            </div>
          </section>

          {selected && <section className="chord-filter-panel" aria-label={copy.choices}>
            <h2>{copy.choices}</h2>
            <div className="chord-results">
              {voicings.slice(0, limit).map((candidate, index) => {
                const lowest = formatPitch(spellChordPitch(chord, candidate.lowest));
                return <button type="button" key={candidate.key} aria-pressed={candidate.key === selected.key}
                  onClick={() => {
                    stopAudio();
                    setShapeKey(candidate.key);
                    featureRef.current?.scrollIntoView({ block: 'nearest' });
                  }} aria-label={`${copy.shape} ${index + 1} · ${candidate.key.replaceAll('-1','×')} · ${lowest}`}>
                  <span>{candidate.key.replaceAll('-1', '×').replaceAll(',', ' ')}</span><small>{lowest}</small>
                </button>;
              })}
            </div>
            {limit < voicings.length && <button className="chord-more" type="button" onClick={() => setLimit(limit + 12)}>{copy.more}</button>}
          </section>}
        </aside>
      </div>
    </main>
  );
}
