import { mdiPlay, mdiStop } from '@mdi/js';
import { Icon } from '@mdi/react';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { FretboardGrid, fretName, stringName, type FretboardMark } from './FretboardGrid';
import type { Locale } from './locale';
import { fretboardNotes, instruments, positionKey, type StringPosition } from './music/fretboard';
import { standardTuning } from './music/guitar';
import { createNotePlayer } from './music/note-player';
import { formatPitch, noteName, parsePitch, type SpelledPitch } from './music/pitch';
import {
  createScale, findScales, pentatonicPatterns, scaleIds, scalePositions, scaleQuery, scaleRoots, scaleRoute,
  type ScalePosition, type ScaleType,
} from './music/scales';
import './scale-patterns.css';

export const scaleNames: Record<Locale, Record<ScaleType, string>> = {
  en: {
    major: 'Major (Ionian)', minor: 'Natural minor (Aeolian)', harmonic: 'Harmonic minor', melodic: 'Melodic minor (ascending)',
    majorPentatonic: 'Major pentatonic', minorPentatonic: 'Minor pentatonic', blues: 'Minor blues', dorian: 'Dorian',
    phrygian: 'Phrygian', lydian: 'Lydian', mixolydian: 'Mixolydian', locrian: 'Locrian',
  },
  'zh-CN': {
    major: '大调（伊奥尼亚）', minor: '自然小调（埃奥利亚）', harmonic: '和声小调', melodic: '旋律小调（上行）',
    majorPentatonic: '大调五声', minorPentatonic: '小调五声', blues: '小调布鲁斯', dorian: '多利亚',
    phrygian: '弗里吉亚', lydian: '利底亚', mixolydian: '混合利底亚', locrian: '洛克里亚',
  },
};
const copy = {
  en: {
    root: 'Root', type: 'Scale', guitar: 'Guitar', acoustic: 'Acoustic', electric: 'Electric', fretCount: 'Frets',
    position: 'Position', view: 'Fretboard view', local: 'Position', full: 'Full neck', compare: 'Compare adjacent',
    active: 'Current shape', adjacent: 'Adjacent shape', shared: 'Shared position', rootMark: 'Tonic',
    box: 'Shape', frets: 'Frets', markers: 'Markers', note: 'Notes', degree: 'Degrees', theory: 'Scale tones',
    up: 'Ascending', down: 'Descending', return: 'Up and down', order: 'Playback direction',
    play: 'Play scale', stop: 'Stop', route: 'Playing route', noRoute: 'Choose a position with a playable route from the tonic.',
    selected: 'Selected position', connector: 'Shared positions', none: 'No shared positions in this view.',
    error: 'Audio could not play. Try again.', lookup: 'Find a scale', inputMode: 'Input', notes: 'Notes', chords: 'Chords',
    query: 'Enter notes or chord symbols', search: 'Find scales', lock: 'Filter by root', any: 'Any root',
    exact: 'Matches', near: 'Near matches', have: 'Matched', outside: 'Outside scale', unused: 'Other scale tones',
    invalid: 'Enter valid notes or chord symbols separated by spaces.', invalidChord: 'Use compact chord symbols like Am7 D7 Gmaj7. Spell out the alterations in ambiguous chords.',
    empty: 'No results in this view.', more: 'Show more', choose: 'Open scale',
  },
  'zh-CN': {
    root: '主音', type: '音阶', guitar: '吉他', acoustic: '木吉他', electric: '电吉他', fretCount: '实际品数',
    position: '把位', view: '指板范围', local: '局部把位', full: '全指板', compare: '对照相邻指型',
    active: '当前指型', adjacent: '相邻指型', shared: '共用弦品', rootMark: '主音',
    box: '指型', frets: '品', markers: '标记', note: '音名', degree: '级数', theory: '音阶组成',
    up: '上行', down: '下行', return: '往返', order: '播放方向',
    play: '播放音阶', stop: '停止', route: '试听路线', noRoute: '请选择能从主音开始连续弹奏的把位。',
    selected: '所选弦品', connector: '换把交接点', none: '当前范围内没有共用弦品。',
    error: '暂时无法播放，请重试。', lookup: '音阶反查', inputMode: '输入类型', notes: '音名', chords: '和弦',
    query: '输入音名或和弦符号', search: '查找音阶', lock: '筛选主音', any: '不限主音',
    exact: '完全匹配', near: '近似匹配', have: '匹配音', outside: '音阶外', unused: '其他音阶音',
    invalid: '请输入有效的音名或和弦符号，用空格分隔。', invalidChord: '请用 Am7 D7 Gmaj7 这样的紧凑格式。变化和弦请写明变化音。',
    empty: '当前没有匹配结果。', more: '显示更多', choose: '打开音阶',
  },
} as const;

type Instrument = 'acoustic' | 'electric';
type Direction = 'up' | 'down' | 'return';
const directions: Direction[] = ['up', 'down', 'return'];

function displayDegree(degree: string) { return degree.replaceAll('b', '♭').replaceAll('#', '♯'); }

function ScaleLookup({ locale, onChoose }: { locale: Locale; onChoose: (root: string, type: ScaleType) => void }) {
  const c = copy[locale];
  const [mode, setMode] = useState<'notes' | 'chords'>('notes');
  const [text, setText] = useState('A C D E G');
  const [input, setInput] = useState<SpelledPitch[] | null>(null);
  const [lock, setLock] = useState('');
  const [near, setNear] = useState(false);
  const [problem, setProblem] = useState(false);
  const [limit, setLimit] = useState(12);
  const results = useMemo(() => input ? findScales(input, lock || undefined) : [], [input, lock]);
  const shown = results.filter((result) => near ? result.outside.length > 0 : result.outside.length === 0);

  function submit(event: FormEvent) {
    event.preventDefault();
    const notes = scaleQuery(text, mode);
    setProblem(!notes?.length);
    setLimit(12);
    setInput(notes?.length ? notes : null);
    if (notes?.length) setNear(!findScales(notes, lock || undefined).some((result) => !result.outside.length));
  }

  const listNotes = (value: SpelledPitch[]) => value.map(noteName).join(' · ') || '—';
  return (
    <section className="scale-lookup" aria-labelledby="scale-lookup-title">
      <h2 id="scale-lookup-title">{c.lookup}</h2>
      <form className="scale-lookup-form" onSubmit={submit}>
        <label>{c.inputMode}<select value={mode} onChange={(event) => {
          const next = event.target.value as typeof mode;
          setMode(next);
          setInput(null);
          setProblem(false);
          setText(next === 'notes' ? 'A C D E G' : 'Am7 D7 Gmaj7');
        }}><option value="notes">{c.notes}</option><option value="chords">{c.chords}</option></select></label>
        <label>{c.query}<input value={text} maxLength={160} onChange={(event) => { setText(event.target.value); setProblem(false); }} /></label>
        <label>{c.lock}<select value={lock} onChange={(event) => { setLock(event.target.value); setLimit(12); }}>
          <option value="">{c.any}</option>{scaleRoots.map((root) => <option key={root}>{root}</option>)}
        </select></label>
        <button className="scale-primary" type="submit">{c.search}</button>
      </form>
      {problem && <p role="alert" className="scale-error">{mode === 'notes' ? c.invalid : c.invalidChord}</p>}
      {input && <>
        <div className="scale-segment">
          <button type="button" aria-pressed={!near} onClick={() => { setNear(false); setLimit(12); }}>{c.exact}</button>
          <button type="button" aria-pressed={near} onClick={() => { setNear(true); setLimit(12); }}>{c.near}</button>
        </div>
        {shown.length ? <ol className="scale-matches">
          {shown.slice(0, limit).map((result) => (
            <li key={result.root + result.type}>
              <div><strong>{result.root} · {scaleNames[locale][result.type]}</strong>
                <button type="button" onClick={() => onChoose(result.root, result.type)}>{c.choose}</button></div>
              <dl>
                <div><dt>{c.have}</dt><dd>{listNotes(result.matched)}</dd></div>
                <div><dt>{c.outside}</dt><dd data-outside={Boolean(result.outside.length)}>{listNotes(result.outside)}</dd></div>
                <div><dt>{c.unused}</dt><dd>{listNotes(result.unused)}</dd></div>
              </dl>
            </li>
          ))}
        </ol> : <p role="status">{c.empty}</p>}
        {shown.length > limit && <button type="button" onClick={() => setLimit(limit + 12)}>{c.more}</button>}
      </>}
    </section>
  );
}

export function ScalePatterns({ locale, title, siteRoot, href }: { locale: Locale; title: string; siteRoot: string; href: (target: string) => string }) {
  const c = copy[locale];
  const [linked] = useState(() => new URLSearchParams(window.location.search));
  const [root, setRoot] = useState<string>(() => {
    const name = linked.get('root');
    if (!name) return 'A';
    const pitch = parsePitch(`${name}4`);
    return pitch ? noteName(pitch) : 'A';
  });
  const [type, setType] = useState<ScaleType>(() => scaleIds.find((id) => id === linked.get('type')) ?? 'minorPentatonic');
  const [instrument, setInstrument] = useState<Instrument>('acoustic');
  const [fretCount, setFretCount] = useState(instruments.acoustic.defaultFretCount);
  const [patternKey, setPatternKey] = useState('');
  const [windowStart, setWindowStart] = useState(5);
  const [full, setFull] = useState(false);
  const [compare, setCompare] = useState(false);
  const [marker, setMarker] = useState<'note' | 'degree'>('note');
  const [direction, setDirection] = useState<Direction>('up');
  const [selected, setSelected] = useState<ScalePosition | null>(null);
  const [playing, setPlaying] = useState(false);
  const [audioError, setAudioError] = useState(false);
  const [player] = useState(() => createNotePlayer(siteRoot));
  const boardRef = useRef<HTMLDivElement>(null);
  const deckRef = useRef<HTMLElement>(null);

  const scale = useMemo(() => createScale(root, type), [root, type]);
  const all = useMemo(() => scalePositions(scale, fretCount), [scale, fretCount]);
  const patterns = useMemo(() => pentatonicPatterns(scale, all, fretCount), [scale, all, fretCount]);
  const pattern = patterns.find((entry) => `${entry.number}:${entry.first}` === patternKey)
    ?? patterns.find((entry) => entry.number === 1) ?? patterns[0];
  const patternIndex = pattern ? patterns.indexOf(pattern) : -1;
  const start = Math.min(windowStart, fretCount - 4);
  const neighborStart = start + 3 <= fretCount - 4 ? start + 3 : Math.max(0, start - 3);
  const neighbor = patterns[patternIndex + 1] ?? patterns[patternIndex - 1];
  const first = full ? 0 : pattern?.first ?? start;
  const last = full ? fretCount : pattern?.last ?? start + 4;
  const overlap = compare && !full;
  const neighborFirst = neighbor?.first ?? neighborStart;
  const neighborLast = neighbor?.last ?? neighborStart + 4;
  const shownFirst = overlap ? Math.min(first, neighborFirst) : first;
  const shownLast = overlap ? Math.max(last, neighborLast) : last;
  const within = (entry: ScalePosition, low: number, high: number) => entry.fret >= low && entry.fret <= high;
  const primary = full ? all : pattern?.notes ?? all.filter((entry) => within(entry, first, last));
  const secondary = overlap ? neighbor?.notes ?? all.filter((entry) => within(entry, neighborFirst, neighborLast)) : [];
  const primaryKeys = new Set(primary.map(positionKey));
  const secondaryKeys = new Set(secondary.map(positionKey));
  const both = primary.filter((entry) => secondaryKeys.has(positionKey(entry)));
  const visible = [...new Map([...primary, ...secondary].map((entry) => [positionKey(entry), entry])).values()];
  const marks = new Map<string, FretboardMark>(visible.map((entry) => {
    const key = positionKey(entry);
    const shared = primaryKeys.has(key) && secondaryKeys.has(key);
    const region = shared ? 'shared' : primaryKeys.has(key) ? 'current' : 'adjacent';
    const tonic = entry.degree === '1';
    return [key, {
      label: marker === 'note' ? noteName(entry.pitch) : displayDegree(entry.degree),
      detail: [displayDegree(entry.degree), tonic && c.rootMark, shared ? c.shared : region === 'adjacent' && c.adjacent].filter(Boolean).join(' · '),
      tonic, region,
    }];
  }));
  const pitches = useMemo(() => {
    const physical = fretboardNotes(standardTuning, fretCount, 0);
    const map = new Map(physical.map((entry) => [positionKey(entry), entry.pitch]));
    for (const entry of all) map.set(positionKey(entry), entry.pitch);
    return map;
  }, [all, fretCount]);
  const route = scaleRoute(scale, primary, direction);

  function stop(clear = false) {
    player.stop();
    setPlaying(false);
    setAudioError(false);
    if (clear) setSelected(null);
  }

  useEffect(() => {
    function pageHide() {
      player.stop();
      setPlaying(false);
    }
    function visibilityChange() {
      if (document.hidden) pageHide();
    }
    window.addEventListener('pagehide', pageHide);
    document.addEventListener('visibilitychange', visibilityChange);
    return () => {
      window.removeEventListener('pagehide', pageHide);
      document.removeEventListener('visibilitychange', visibilityChange);
      player.dispose();
    };
  }, [player]);

  function showPosition(entry: ScalePosition) {
    setSelected(entry);
    const board = boardRef.current;
    const button = board?.querySelector<HTMLElement>(`[data-position="${positionKey(entry)}"]`);
    if (!board || !button) return;
    const boundary = board.getBoundingClientRect();
    const cell = button.getBoundingClientRect();
    const stringLabelWidth = board.querySelector('th')?.getBoundingClientRect().width ?? 0;
    const left = boundary.left + stringLabelWidth;
    if (cell.left < left || cell.right > boundary.right) {
      board.scrollLeft += (cell.left + cell.right - left - boundary.right) / 2;
    }
  }

  function showSingle(key: StringPosition) {
    const entry = visible.find((item) => positionKey(item) === positionKey(key));
    if (!entry) return;
    stop();
    showPosition(entry);
    void player.play(entry.pitch, instrument).catch(() => setAudioError(true));
  }

  function playRoute() {
    if (playing) {
      stop();
      return;
    }
    setPlaying(true);
    setAudioError(false);
    void player.playNotes(route.map(({ pitch }) => pitch), instrument, 0.31, (index) => showPosition(route[index]),
      () => setPlaying(false), 0.28).catch(() => { setPlaying(false); setAudioError(true); });
  }

  function resetPattern() {
    stop(true);
    setPatternKey('');
  }

  function chooseScale(nextRoot: string, nextType: ScaleType) {
    resetPattern();
    setRoot(nextRoot);
    setType(nextType);
  }

  function describe(entry: ScalePosition) {
    return `${stringName(entry.string, locale)} · ${fretName(entry.fret, 0, locale)} · ${formatPitch(entry.pitch)}`;
  }

  const rangeLabel = (low: number, high: number) => locale === 'zh-CN' ? `${low}–${high} ${c.frets}` : `${c.frets} ${low}–${high}`;
  return (
    <main id="main-content" className="site-width scale-page" tabIndex={-1}>
      <h1>{title}</h1>
      <section className="scale-deck" ref={deckRef} aria-label={title}>
        <header className="scale-heading">
          <h2><span>{root}</span>{scaleNames[locale][type]}</h2>
          <div className="scale-tones" aria-label={c.theory}>
            {scale.tones.map(({ pitch, degree }) => <span key={degree} data-tonic={degree === '1'}>
              <strong>{noteName(pitch)}</strong><small>{displayDegree(degree)}</small>
            </span>)}
          </div>
        </header>
        <a className="chord-practice-link" href={href(`arpeggio-practice/?${new URLSearchParams({ mode: 'scale', root, type })}`)}>
          {locale === 'zh-CN' ? '用这个音阶跟练' : 'Practice this scale'} ↗
        </a>
        <div className="scale-inputs">
          <label>{c.root}<select value={root} onChange={(event) => chooseScale(event.target.value, type)}>
            {!scaleRoots.some((name) => name === root) && <option>{root}</option>}
            {scaleRoots.map((name) => <option key={name}>{name}</option>)}
          </select></label>
          <label>{c.type}<select value={type} onChange={(event) => chooseScale(root, event.target.value as ScaleType)}>
            {scaleIds.map((id) => <option value={id} key={id}>{scaleNames[locale][id]}</option>)}
          </select></label>
          <label>{c.guitar}<select value={instrument} onChange={(event) => {
            const next = event.target.value as Instrument;
            resetPattern();
            setInstrument(next);
            setFretCount(instruments[next].defaultFretCount);
          }}>
            <option value="acoustic">{c.acoustic}</option><option value="electric">{c.electric}</option>
          </select></label>
          <label>{c.fretCount}<select value={fretCount} onChange={(event) => { resetPattern(); setFretCount(Number(event.target.value)); }}>
            {instruments[instrument].fretCounts.map((value) => <option value={value} key={value}>{value}</option>)}
          </select></label>
        </div>

        <div className="scale-view-controls">
          <div className="scale-segment" role="group" aria-label={c.view}>
            <button type="button" aria-pressed={!full} onClick={() => { stop(true); setFull(false); }}>{c.local}</button>
            <button type="button" aria-pressed={full} onClick={() => { stop(true); setFull(true); setCompare(false); }}>{c.full}</button>
          </div>
          <div className="scale-segment" role="group" aria-label={c.markers}>
            <button type="button" aria-pressed={marker === 'note'} onClick={() => setMarker('note')}>{c.note}</button>
            <button type="button" aria-pressed={marker === 'degree'} onClick={() => setMarker('degree')}>{c.degree}</button>
          </div>
          <label className="scale-toggle"><input type="checkbox" disabled={full} checked={compare}
            onChange={(event) => { stop(true); setCompare(event.target.checked); }} />{c.compare}</label>
        </div>

        {!full && (patterns.length ? <div className="scale-position-strip" role="group" aria-label={c.position}>
          {patterns.map(({ number, first: low, last: high }) => (
            <button type="button" key={`${number}:${low}`} aria-pressed={pattern?.number === number && pattern.first === low}
              data-adjacent={overlap && neighbor?.number === number && neighbor.first === low}
              onClick={() => { stop(true); setPatternKey(`${number}:${low}`); }}>
              <strong>{c.box} {number}</strong><small>{rangeLabel(low, high)}</small>
            </button>
          ))}
        </div> : <label className="scale-window">{c.position}<select value={start} onChange={(event) => { stop(true); setWindowStart(Number(event.target.value)); }}>
          {Array.from({ length: fretCount - 3 }, (_, low) => <option key={low} value={low}>{rangeLabel(low, low + 4)}</option>)}
        </select></label>)}

        <div className="scale-board-panel" style={{ '--scale-frets': shownLast - shownFirst + 1 } as CSSProperties}>
          <div className="scale-board-info">
            <span>{rangeLabel(shownFirst, shownLast)}</span>
            <ul className="scale-legend">
              <li data-legend="tonic">{c.rootMark}</li>
              {overlap && <><li data-legend="current">{c.active}</li><li data-legend="adjacent">{c.adjacent}</li><li data-legend="shared">{c.shared}</li></>}
            </ul>
          </div>
          <FretboardGrid locale={locale} title={title} instrument={instrument} fretCount={fretCount} firstFret={shownFirst}
            lastFret={shownLast} stringCount={6} capo={0} pitches={pitches} selection={selected} marks={marks} boardRef={boardRef} onSelect={showSingle} />
        </div>

        <div className="scale-transport">
          <button type="button" className="scale-primary" disabled={route.length < 2} onClick={playRoute}>
            <Icon path={playing ? mdiStop : mdiPlay} size={.9} aria-hidden="true" />{playing ? c.stop : c.play}
          </button>
          <div className="scale-segment" role="group" aria-label={c.order}>
            {directions.map((item) => <button type="button" key={item} aria-pressed={direction === item}
              onClick={() => { stop(); setDirection(item); }}>{c[item]}</button>)}
          </div>
          {selected && <span className="scale-selected">{c.selected} · {describe(selected)}</span>}
        </div>
        {audioError && <p className="scale-error" role="alert">{c.error}</p>}
        {route.length >= 2 ? <div className="scale-route" aria-label={c.route}>
          {route.map((entry, index) => <button type="button" key={index} title={describe(entry)}
            aria-label={describe(entry)} data-active={playing && selected && positionKey(selected) === positionKey(entry)}
            onClick={() => showSingle(entry)}>{formatPitch(entry.pitch)}</button>)}
        </div> : <p className="scale-caption">{c.noRoute}</p>}
        {overlap && <div className="scale-connectors">
          <h3>{c.connector}</h3>
          {both.length ? <div>{[...both].sort((a, b) => b.string - a.string || a.fret - b.fret)
            .map((entry) => <button type="button" key={positionKey(entry)} onClick={() => showSingle(entry)}>{describe(entry)}</button>)}</div> : <p>{c.none}</p>}
        </div>}
      </section>

      <ScaleLookup locale={locale} onChoose={(nextRoot, nextType) => {
        chooseScale(nextRoot, nextType);
        deckRef.current?.scrollIntoView({ block: 'start' });
      }} />
    </main>
  );
}
