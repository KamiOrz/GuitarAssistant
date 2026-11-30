import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { Locale } from './locale';
import { FretboardGrid, focusFretCell, fretName, stringName } from './FretboardGrid';
import { acousticFretboardFromSearch, findPositions, fretboardNotes, instruments, positionKey, tuningsFor, type FretboardNote, type Instrument, type StringPosition, type TuningId } from './music/fretboard';
import { createNotePlayer } from './music/note-player';
import { formatPitch, parsePitch } from './music/pitch';
import './fretboard.css';

const copyByLocale = {
  en: {
    intro: 'Tap a string and fret to hear its pitch and find the same note elsewhere on the neck.',
    instrument: 'Instrument', tuning: 'Tuning', hand: 'Orientation', right: 'Right-handed', left: 'Left-handed',
    fretCount: 'Instrument frets', range: 'Show through', fullRange: 'Full neck', capo: 'Capo', noCapo: 'No capo', pitches: 'Show notes',
    audition: 'Play on tap', audioUnavailable: 'Could not play this note. Try tapping it again.',
    instrumentNames: { acoustic: 'Acoustic guitar', electric: 'Electric guitar', ukulele: 'Ukulele', bass: '4-string bass' },
    tuningNames: { standard: 'Standard · E A D G B E', dropD: 'Drop D · D A D G B E', highG: 'High G · G4 C4 E4 A4', lowG: 'Low G · G3 C4 E4 A4', bassStandard: 'Standard · E A D G' },
    capoRelative: 'from capo', physical: 'physical fret', selectionCleared: 'That position is unavailable. Pick another string and fret.',
    selected: 'Selected position', choose: 'Choose a string and fret', noSelection: 'The selected note and its position will appear here.',
    find: 'Find a note', note: 'Note', octave: 'Octave', allOctaves: 'All octaves', search: 'Find', clear: 'Clear search',
    matches: 'Same-pitch positions', searchResults: 'Matching positions', noMatches: 'No matching positions on this instrument with the selected tuning and capo.',
    noAlternative: 'This pitch has one position on the current instrument.', current: 'Selected',
  },
  'zh-CN': {
    intro: '点指板听实响，查这个音还能在哪儿弹。',
    instrument: '乐器', tuning: '调弦', hand: '持琴方向', right: '右手', left: '左手',
    fretCount: '实际品数', range: '显示到', fullRange: '全指板', capo: '变调夹', noCapo: '不夹', pitches: '显示全部音名',
    audition: '点按试听', audioUnavailable: '声音暂时无法播放，请再点一次音符。',
    instrumentNames: { acoustic: '木吉他', electric: '电吉他', ukulele: '尤克里里', bass: '四弦贝斯' },
    tuningNames: { standard: '标准 · E A D G B E', dropD: 'Drop D · D A D G B E', highG: '高 G · G4 C4 E4 A4', lowG: '低 G · G3 C4 E4 A4', bassStandard: '标准 · E A D G' },
    capoRelative: '从夹位算', physical: '实际品位', selectionCleared: '原位置已不可用，请重新选择弦品。',
    selected: '当前弦品', choose: '在指板上点一个位置', noSelection: '这里会显示实际音高和弦品。',
    find: '按音名找位置', note: '音名', octave: '八度', allOctaves: '所有八度', search: '查找', clear: '清除查询',
    matches: '同音位置', searchResults: '查找结果', noMatches: '当前乐器、调弦和夹位下没有匹配位置。',
    noAlternative: '当前乐器上，这个音只有一个位置。', current: '当前',
  },
} as const;

const notes = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const noteOptions = ['C', 'C♯ / D♭', 'D', 'D♯ / E♭', 'E', 'F', 'F♯ / G♭', 'G', 'G♯ / A♭', 'A', 'A♯ / B♭', 'B'];
const fretLimits = [12, 15, 19];

type NoteQuery = { note: string; octave: string };

export function Fretboard({ locale, title, siteRoot }: { locale: Locale; title: string; siteRoot: string }) {
  const copy = copyByLocale[locale];
  const [initial] = useState(() => acousticFretboardFromSearch(new URL(window.location.href).searchParams));
  const [instrument, setInstrument] = useState<Instrument>('acoustic');
  const [tuningId, setTuningId] = useState<TuningId>('standard');
  const [capo, setCapo] = useState(initial.capo);
  const [fretCount, setFretCount] = useState(initial.fretCount);
  const [displayLimit, setDisplayLimit] = useState<number | 'full'>(Math.max(initial.capo, initial.selection?.fret ?? 0) > 12 ? 'full' : 12);
  const [leftHanded, setLeftHanded] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [audition, setAudition] = useState(true);
  const [audioError, setAudioError] = useState(false);
  const [player] = useState(() => createNotePlayer(siteRoot));
  const [selection, setSelection] = useState<StringPosition | null>(initial.selection);
  const [selectionCleared, setSelectionCleared] = useState(false);
  const [draft, setDraft] = useState<NoteQuery>({ note: 'A', octave: 'all' });
  const [query, setQuery] = useState<NoteQuery | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const pendingJump = useRef<StringPosition | null>(initial.selection);
  const profile = instruments[instrument];
  const lastFret = displayLimit === 'full' ? fretCount : Math.min(fretCount, displayLimit);
  const tuningOptions = tuningsFor(instrument);
  const tuningIds = Object.keys(tuningOptions) as TuningId[];
  const tuning = tuningOptions[tuningId] ?? tuningOptions[tuningIds[0]]!;
  const positions = useMemo(() => fretboardNotes(tuning, fretCount, capo), [tuning, fretCount, capo]);
  const pitchesByPosition = useMemo(() => new Map(positions.map((note) => [positionKey(note), note.pitch])), [positions]);
  const selectedPitch = selection ? pitchesByPosition.get(positionKey(selection)) : undefined;
  const targetPitch = query ? parsePitch(`${query.note}${query.octave === 'all' ? '4' : query.octave}`) : selectedPitch;
  const matches = targetPitch ? findPositions(positions, targetPitch, query?.octave === 'all') : [];
  const matchKeys = new Set(matches.map(positionKey));
  const groupedMatches = new Map<string, FretboardNote[]>();
  for (const position of matches) {
    const name = formatPitch(position.pitch);
    const group = groupedMatches.get(name) ?? [];
    group.push(position);
    groupedMatches.set(name, group);
  }

  useEffect(() => () => player.dispose(), [player]);

  useEffect(() => () => player.stop(), [player, instrument, tuning, capo]);

  function clearUnavailable(nextStringCount: number, nextCapo: number, nextLastFret: number) {
    if (selection && (selection.string > nextStringCount || selection.fret < nextCapo || selection.fret > nextLastFret)) {
      setSelection(null);
      setSelectionCleared(true);
    }
  }

  function changeInstrument(next: Instrument) {
    const options = tuningsFor(next);
    const nextId = Object.keys(options)[0] as TuningId;
    const nextFretCount = instruments[next].defaultFretCount;
    const nextCapo = instruments[next].supportsCapo && capo <= nextFretCount ? capo : 0;
    clearUnavailable(options[nextId]!.length, nextCapo, nextFretCount);
    setFretCount(nextFretCount);
    setInstrument(next);
    setTuningId(nextId);
    setCapo(nextCapo);
  }

  function changeFretCount(next: number) {
    const nextCapo = capo <= next ? capo : 0;
    clearUnavailable(tuning.length, nextCapo, next);
    setFretCount(next);
    setCapo(nextCapo);
  }

  function selectPosition(position: StringPosition, keepSearch = false) {
    setSelection(position);
    setSelectionCleared(false);
    if (!keepSearch) setQuery(null);

    const pitch = pitchesByPosition.get(positionKey(position));
    if (audition && pitch) {
      setAudioError(false);
      void player.play(pitch, instrument).catch(() => setAudioError(true));
    }
  }

  useLayoutEffect(() => {
    const target = pendingJump.current;
    if (target && target.fret <= lastFret) {
      pendingJump.current = null;
      focusFretCell(board.current, target);
    }
  }, [lastFret]);

  function jumpTo(position: StringPosition) {
    selectPosition(position, true);
    if (position.fret > lastFret) {
      pendingJump.current = position;
      setDisplayLimit('full');
    } else {
      focusFretCell(board.current, position);
    }
  }

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSelection(null);
    setSelectionCleared(false);
    setQuery(draft);
  }

  return (
    <main id="main-content" className="site-width fretboard-page" tabIndex={-1}>
      <header className="fretboard-heading">
        <h1>{title}</h1>
        <p>{copy.intro}</p>
      </header>

      <section className="fretboard-tool" aria-label={title}>
        <div className="fretboard-settings">
          <label>{copy.instrument}
            <select value={instrument} onChange={(event) => changeInstrument(event.target.value as Instrument)}>
              {Object.entries(copy.instrumentNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label>{copy.tuning}
            <select value={tuningId} onChange={(event) => setTuningId(event.target.value as TuningId)}>
              {tuningIds.map((id) => <option key={id} value={id}>{copy.tuningNames[id]}</option>)}
            </select>
          </label>
          <label>{copy.fretCount}
            <select value={fretCount} onChange={(event) => changeFretCount(Number(event.target.value))}>
              {profile.fretCounts.map((fret) => <option key={fret} value={fret}>{fret}</option>)}
            </select>
          </label>
          {profile.supportsCapo && <label>{copy.capo}
            <select value={capo} onChange={(event) => {
              const next = Number(event.target.value);
              clearUnavailable(tuning.length, next, fretCount);
              if (next > lastFret) setDisplayLimit('full');
              setCapo(next);
            }}>
              <option value={0}>{copy.noCapo}</option>
              {Array.from({ length: fretCount }, (_, index) => index + 1).map((fret) => <option key={fret} value={fret}>{fret}</option>)}
            </select>
          </label>}
          <label>{copy.hand}
            <select value={leftHanded ? 'left' : 'right'} onChange={(event) => setLeftHanded(event.target.value === 'left')}>
              <option value="right">{copy.right}</option><option value="left">{copy.left}</option>
            </select>
          </label>
          <label>{copy.range}
            <select value={lastFret === fretCount ? 'full' : lastFret} onChange={(event) => {
              setDisplayLimit(event.target.value === 'full' ? 'full' : Number(event.target.value));
            }}>
              {fretLimits.filter((fret) => fret < fretCount).map((fret) => (
                <option key={fret} value={fret} disabled={fret < capo}>{fret}</option>
              ))}
              <option value="full">{copy.fullRange} · {fretCount}</option>
            </select>
          </label>
          <label className="fretboard-toggle">
            <input type="checkbox" checked={showNotes} onChange={(event) => setShowNotes(event.target.checked)} />{copy.pitches}
          </label>
          <label className="fretboard-toggle">
            <input type="checkbox" checked={audition} onChange={(event) => {
              setAudition(event.target.checked);
              if (!event.target.checked) {
                player.stop();
                setAudioError(false);
              }
            }} />{copy.audition}
          </label>
        </div>
        {audioError && <p className="fretboard-audio-status" role="status">{copy.audioUnavailable}</p>}

        <FretboardGrid
          locale={locale} title={title} instrument={instrument} fretCount={fretCount} lastFret={lastFret}
          capo={capo} stringCount={tuning.length} pitches={pitchesByPosition} selection={selection}
          matchKeys={matchKeys} leftHanded={leftHanded} showNotes={showNotes} boardRef={board}
          onSelect={(position) => selectPosition(position)}
        />
      </section>

      <div className="fretboard-results">
        <section className="fretboard-panel" aria-labelledby="fretboard-selection-title">
          <h2 id="fretboard-selection-title">{copy.selected}</h2>
          <div role="status" aria-atomic="true">
            {selection && selectedPitch ? <>
              <p className="fretboard-pitch">{formatPitch(selectedPitch)}</p>
              <p>{stringName(selection.string, locale)} · {fretName(selection.fret, capo, locale)}</p>
              {capo > 0 && <p className="fretboard-muted">
                {copy.physical} {selection.fret} · {copy.capoRelative} {selection.fret - capo}
              </p>}
            </> : <p className="fretboard-muted">{selectionCleared ? copy.selectionCleared : copy.choose}</p>}
          </div>
          <form className="fretboard-search" onSubmit={search}>
            <fieldset>
              <legend>{copy.find}</legend>
              <div className="fretboard-query">
                <label>{copy.note}<select value={draft.note} onChange={(event) => setDraft({ ...draft, note: event.target.value })}>
                  {notes.map((note, index) => <option key={note} value={note}>{noteOptions[index]}</option>)}
                </select></label>
                <label>{copy.octave}<select value={draft.octave} onChange={(event) => setDraft({ ...draft, octave: event.target.value })}>
                  <option value="all">{copy.allOctaves}</option>
                  {[1, 2, 3, 4, 5, 6].map((octave) => <option key={octave} value={octave}>{octave}</option>)}
                </select></label>
                <button type="submit">{copy.search}</button>
              </div>
            </fieldset>
          </form>
        </section>

        <section className="fretboard-panel" aria-labelledby="fretboard-match-title">
          <div className="fretboard-match-heading">
            <h2 id="fretboard-match-title">{query ? copy.searchResults : copy.matches}{targetPitch && <span> · {query?.octave === 'all' ? query.note : formatPitch(targetPitch)}</span>}</h2>
            {query && <button type="button" onClick={() => setQuery(null)}>{copy.clear}</button>}
          </div>
          {!targetPitch && <p className="fretboard-muted">{copy.noSelection}</p>}
          {targetPitch && matches.length === 0 && <p className="fretboard-muted" role="status">{copy.noMatches}</p>}
          {!query && matches.length === 1 && <p className="fretboard-muted">{copy.noAlternative}</p>}
          {Array.from(groupedMatches, ([name, group]) => <div key={name} className="fretboard-match-group">
            {query?.octave === 'all' && <h3>{name}</h3>}
            <ul>
              {group.map((position) => {
                const active = selection !== null && positionKey(position) === positionKey(selection);
                return <li key={positionKey(position)}>
                  <button type="button" aria-current={active ? 'true' : undefined} onClick={() => jumpTo(position)}>
                    {stringName(position.string, locale)} · {fretName(position.fret, capo, locale)}
                    {active && <span className="fretboard-current">{copy.current}</span>}
                  </button>
                </li>;
              })}
            </ul>
          </div>)}
        </section>
      </div>
    </main>
  );
}
