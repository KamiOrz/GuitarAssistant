import { useEffect, useMemo, useRef, useState } from 'react';
import { FretboardGrid, fretName, stringName, type FretboardMark } from './FretboardGrid';
import { scaleNames } from './ScalePatterns';
import type { Locale } from './locale';
import { orientArpeggio, practiceScaleRoute, threeStringVoicings, triadKinds, type Inversion, type RouteDirection, type TriadKind } from './music/arpeggio-practice';
import { fretboardNotes, instruments, positionKey, type StringPosition } from './music/fretboard';
import { standardTuning } from './music/guitar';
import { createNotePlayer } from './music/note-player';
import { formatPitch, noteName, parsePitch, type SpelledPitch } from './music/pitch';
import { createRouteAudio } from './music/route-audio';
import { createScale, scaleIds, scaleRoots, type ScalePosition, type ScaleType } from './music/scales';
import './arpeggio-practice.css';

const copy = {
  en: {
    triad: 'Triad', scale: 'Scale', mode: 'Practice mode', root: 'Root', group: 'String group', first: 'First fret', last: 'Last fret',
    preferred: 'Preferred fret', quality: 'Triad quality', qualities: ['Major', 'Minor', 'Diminished', 'Augmented'],
    inversions: ['Root position', 'First inversion', 'Second inversion'], bass: 'Bass', voicing: 'Voicing', span: 'Fret span',
    notFound: 'No route in this range. Try extending the fret range or choosing another string group.',
    board: 'Practice fretboard', tab: 'Practice TAB', current: 'Current note', next: 'Next note', shift: 'Position shift',
    direction: 'Direction', directions: { up: 'Ascending', down: 'Descending', return: 'Up and down' },
    tempo: 'Tempo', rhythm: 'Notes per beat', loop: 'Loop', demo: 'Guitar demo', click: 'Click', play: 'Play', stop: 'Stop',
    exploreTriad: 'Open in chord library', exploreScale: 'Open scale patterns', audioError: 'Audio did not start. Try again.',
  },
  'zh-CN': {
    triad: '三和弦琶音', scale: '音阶路线', mode: '练习模式', root: '根音', group: '弦组', first: '起始品', last: '结束品',
    preferred: '优先把位', quality: '和弦性质', qualities: ['大三和弦', '小三和弦', '减三和弦', '增三和弦'],
    inversions: ['根位', '第一转位', '第二转位'], bass: '最低音', voicing: '指法', span: '跨品',
    notFound: '这个范围内没有可用路线。可以扩大品位范围或更换弦组。',
    board: '练习指板', tab: '练习六线谱', current: '当前音', next: '下一音', shift: '换把提示',
    direction: '方向', directions: { up: '上行', down: '下行', return: '往返' },
    tempo: '速度', rhythm: '每拍音数', loop: '循环', demo: '吉他示范', click: '节拍声', play: '播放', stop: '停止',
    exploreTriad: '打开和弦库', exploreScale: '打开音阶指型', audioError: '音频启动失败，请重试。',
  },
} as const;

const count = instruments.acoustic.defaultFretCount;
const physical = fretboardNotes(standardTuning, count, 0);
const pitches = new Map(physical.map((note) => [positionKey(note), note.pitch]));
const frets = Array.from({ length: count + 1 }, (_, index) => index);
const strings = [1, 2, 3, 4, 5, 6];
const inversions = [0, 1, 2] as const;
const directions = ['up', 'down', 'return'] as const;
const initial = () => {
  const query = new URLSearchParams(window.location.search);
  const name = query.get('root') ?? '';
  const root = /^[A-G](?:[#b♯♭]{1,2}|[𝄪𝄫])?$/u.test(name) ? parsePitch(name + '4') : null;
  return {
    mode: query.get('mode') === 'scale' ? 'scale' as const : 'triad' as const,
    root: root ? noteName(root) : 'C',
    scale: scaleIds.find((type) => type === query.get('type')) ?? 'major',
    quality: triadKinds.find((type) => type === query.get('quality')) ?? '',
  };
};

export function ArpeggioPractice({ locale, title, siteRoot, href }: {
  locale: Locale; title: string; siteRoot: string; href: (target: string) => string;
}) {
  const c = copy[locale];
  const [linked] = useState(initial);
  const [mode, setMode] = useState<'triad' | 'scale'>(linked.mode);
  const [root, setRoot] = useState(linked.root);
  const [scaleType, setScaleType] = useState<ScaleType>(linked.scale);
  const [quality, setQuality] = useState<TriadKind>(linked.quality);
  const [low, setLow] = useState(3);
  const [first, setFirst] = useState(0);
  const [last, setLast] = useState(15);
  const [preferred, setPreferred] = useState(5);
  const [inversion, setInversion] = useState<Inversion>(0);
  const [voicing, setVoicing] = useState(0);
  const [direction, setDirection] = useState<RouteDirection>('up');
  const [bpm, setBpm] = useState(70);
  const [subdivision, setSubdivision] = useState(2);
  const [loop, setLoop] = useState(true);
  const [demo, setDemo] = useState(true);
  const [click, setClick] = useState(true);
  const [running, setRunning] = useState(false);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<number | null>(null);
  const [preview, setPreview] = useState<number>();
  const [error, setError] = useState(false);
  const request = useRef(0);
  const boardRef = useRef<HTMLDivElement>(null);
  const tabRef = useRef<HTMLDivElement>(null);
  const [audio] = useState(() => createRouteAudio(siteRoot, (value) => {
    setStep(value);
    if (value === null) setRunning(false);
  }));
  const [player] = useState(() => createNotePlayer(siteRoot));
  const choices = useMemo(() => threeStringVoicings(root, quality, low, first, last, Math.max(first, Math.min(last, preferred))), [root, quality, low, first, last, preferred]);
  const selected = choices[inversion][voicing] ?? choices[inversion][0] ?? [];
  const spanFrets = selected.filter((note) => note.fret > 0).map((note) => note.fret);
  const span = spanFrets.length ? Math.max(...spanFrets) - Math.min(...spanFrets) : 0;
  const route = useMemo(() => mode === 'triad' ? orientArpeggio(selected, direction)
    : practiceScaleRoute(createScale(root, scaleType), low, first, last, direction), [mode, selected, root, scaleType, low, first, last, direction]);
  const activeStep = step ?? preview;
  const current = activeStep === undefined ? null : route[activeStep] ?? null;
  const next = route[(activeStep ?? -1) + 1] ?? (loop ? route[0] : undefined);
  const marks = useMemo(() => new Map<string, FretboardMark>(route.map((note) => [positionKey(note), {
    label: noteName(note.pitch), tonic: note.degree === '1', detail: note.degree,
  }])), [route]);
  const routePitches = useMemo(() => {
    const result = new Map(pitches);
    route.forEach((note) => result.set(positionKey(note), note.pitch));
    return result;
  }, [route]);
  const linkedPath = mode === 'triad' ? `chords/?${new URLSearchParams({ chord: root + quality })}`
    : `scales/?${new URLSearchParams({ root, type: scaleType })}`;

  useEffect(() => () => { audio.dispose(); player.dispose(); }, [audio, player]);
  useEffect(() => audio.sounds(demo, click), [audio, demo, click]);
  useEffect(() => {
    if (step === null) return;
    const tab = tabRef.current;
    const board = boardRef.current;
    const tabCell = tab?.querySelector<HTMLElement>('[data-active="true"]');
    const fretCell = board?.querySelector<HTMLElement>('[aria-pressed="true"]');
    for (const [scroller, cell] of [[tab, tabCell], [board, fretCell]] as const) {
      if (!scroller || !cell) continue;
      const clip = scroller.getBoundingClientRect();
      const position = cell.getBoundingClientRect();
      if (position.left < clip.left + 34 || position.right > clip.right) {
        scroller.scrollLeft += position.left - clip.left - scroller.clientWidth / 2 + position.width / 2;
      }
    }
  }, [step]);

  function stop() {
    request.current++;
    audio.stop();
    player.stop();
    setLoading(false);
    setPreview(undefined);
    setError(false);
  }

  function edit(change: () => void, resetVoicing = true) {
    stop();
    if (resetVoicing) setVoicing(0);
    change();
  }

  async function play() {
    stop();
    const token = request.current;
    if (route.length === 0) return;
    setLoading(true);
    try {
      if (await audio.start(route.map(({ pitch }) => pitch), { bpm, subdivision, loop })) setRunning(true);
    } catch {
      if (token === request.current) setError(true);
    } finally {
      if (token === request.current) setLoading(false);
    }
  }

  function audition(index: number) {
    stop();
    setPreview(index);
    void player.play(route[index].pitch, 'acoustic').catch(() => setError(true));
  }

  function selectFret(position: StringPosition, _pitch: SpelledPitch) {
    const index = route.findIndex((item) => positionKey(item) === positionKey(position));
    if (index >= 0) audition(index);
  }

  function describe(note: ScalePosition) {
    return `${formatPitch(note.pitch)} · ${stringName(note.string, locale)} · ${fretName(note.fret, 0, locale)}`;
  }

  return <main id="main-content" className="site-width arp-page" tabIndex={-1}>
    <h1>{title}</h1>
    <section className="arp-panel" aria-label={c.mode}>
      <div className="arp-head">
        <div role="group" aria-label={c.mode} className="arp-actions">
          <button type="button" aria-pressed={mode === 'triad'} onClick={() => edit(() => setMode('triad'))}>{c.triad}</button>
          <button type="button" aria-pressed={mode === 'scale'} onClick={() => edit(() => setMode('scale'))}>{c.scale}</button>
        </div>
        <a href={href(linkedPath)}>{mode === 'triad' ? c.exploreTriad : c.exploreScale} ↗</a>
      </div>
      <div className="arp-fields">
        <label>{c.root}<select value={root} onChange={(event) => edit(() => setRoot(event.target.value))}>
          {!scaleRoots.some((note) => note === root) && <option>{root}</option>}
          {scaleRoots.map((note) => <option key={note}>{note}</option>)}
        </select></label>
        {mode === 'triad' ? <label>{c.quality}<select value={quality} onChange={(event) => edit(() => setQuality(event.target.value as TriadKind))}>
          {triadKinds.map((kind, index) => <option key={kind} value={kind}>{c.qualities[index]}</option>)}
        </select></label> : <label>{c.scale}<select value={scaleType} onChange={(event) => edit(() => setScaleType(event.target.value as ScaleType))}>
          {scaleIds.map((type) => <option key={type} value={type}>{scaleNames[locale][type]}</option>)}
        </select></label>}
        <label>{c.group}<select value={low} onChange={(event) => edit(() => setLow(Number(event.target.value)))}>
          {[3, 4, 5, 6].map((string) => <option value={string} key={string}>{string}–{string - 1}–{string - 2}</option>)}
        </select></label>
        <label>{c.first}<select value={first} onChange={(event) => edit(() => {
          const value = Number(event.target.value); setFirst(value); setLast(Math.max(value, last));
        })}>{frets.map((fret) => <option key={fret}>{fret}</option>)}</select></label>
        <label>{c.last}<select value={last} onChange={(event) => edit(() => {
          const value = Number(event.target.value); setLast(value); setFirst(Math.min(value, first));
        })}>{frets.map((fret) => <option key={fret}>{fret}</option>)}</select></label>
        {mode === 'triad' && <label>{c.preferred}<select value={preferred} onChange={(event) => edit(() => setPreferred(Number(event.target.value)))}>
          {frets.map((fret) => <option key={fret}>{fret}</option>)}
        </select></label>}
      </div>

      {mode === 'triad' && <>
        <div className="arp-inversions">
          {inversions.map((index) => <button type="button" key={index} aria-pressed={index === inversion}
            onClick={() => edit(() => setInversion(index))}>
            <span>{c.inversions[index]}</span>
            <strong>{choices[index][0]?.map((note) => noteName(note.pitch)).join(' · ') || '—'}</strong>
          </button>)}
        </div>
        {!!selected.length && <div className="arp-head"><label className="arp-select">{c.voicing}
          <select value={voicing} onChange={(event) => edit(() => setVoicing(Number(event.target.value)), false)}>
            {choices[inversion].map((notes, index) => <option key={index} value={index}>
              {notes.map((note) => `${note.string}:${note.fret}`).join(' · ')}
            </option>)}
          </select>
        </label><span>{c.bass} {formatPitch(selected[0].pitch)} · {c.span} {span}</span></div>}
      </>}
      {!route.length && <p className="arp-empty" role="status">{c.notFound}</p>}
    </section>

    <section className="arp-panel" aria-label={c.board}>
      <div className="arp-meters">
        <p><small>{c.current}</small><strong>{current ? describe(current) : '—'}</strong></p>
        <p><small>{c.next}</small><strong>{next ? describe(next) : '—'}</strong></p>
      </div>
      <div className="arp-neck">
        <FretboardGrid locale={locale} title={c.board} instrument="acoustic" fretCount={count}
          firstFret={first} lastFret={last} stringCount={6} capo={0} pitches={routePitches} marks={marks} selection={current}
          matchKeys={next ? new Set([positionKey(next)]) : undefined} boardRef={boardRef} onSelect={selectFret} />
      </div>

      <h2 className="arp-tab-title">{c.tab}</h2>
      <div className="arp-tab-scroll" ref={tabRef}>
        <div className="arp-tab">
          <div className="arp-tab-labels" aria-hidden="true">{strings.map((string) => <span key={string}>{string}</span>)}</div>
          {route.map((note, index) => {
            const shift = index > 0 && Math.abs(route[index - 1].fret - note.fret) > 3;
            return <button className="arp-tab-step" type="button" key={index} data-active={activeStep === index}
              aria-label={`${index + 1}. ${describe(note)}${shift ? ` · ${c.shift}` : ''}`} onClick={() => audition(index)}>
              {strings.map((string) => <span key={string} data-note={note.string === string}>{note.string === string ? note.fret : ''}</span>)}
              <small aria-hidden="true">{shift ? '↔' : index + 1}</small>
            </button>;
          })}
        </div>
      </div>

      <div className="arp-fields arp-audio">
        <label>{c.direction}<select value={direction} onChange={(event) => edit(() => setDirection(event.target.value as RouteDirection), false)}>
          {directions.map((key) => <option key={key} value={key}>{c.directions[key]}</option>)}
        </select></label>
        <label>{c.tempo} <span>{bpm} BPM</span><input type="range" min={35} max={200} value={bpm} onChange={(event) => edit(() => setBpm(Number(event.target.value)), false)} /></label>
        <label>{c.rhythm}<select value={subdivision} onChange={(event) => edit(() => setSubdivision(Number(event.target.value)), false)}>
          {[1, 2, 3, 4].map((value) => <option key={value}>{value}</option>)}
        </select></label>
      </div>
      <div className="arp-head">
        <div className="arp-actions">
          <button className="arp-play" type="button" disabled={!route.length} onClick={() => running || loading ? stop() : void play()}>
            {running || loading ? '■ ' + c.stop : '▶ ' + c.play}
          </button>
          <label><input type="checkbox" checked={loop} onChange={(event) => edit(() => setLoop(event.target.checked), false)} />{c.loop}</label>
          <label><input type="checkbox" checked={demo} onChange={(event) => setDemo(event.target.checked)} />{c.demo}</label>
          <label><input type="checkbox" checked={click} onChange={(event) => setClick(event.target.checked)} />{c.click}</label>
        </div>
      </div>
      {error && <p role="alert">{c.audioError}</p>}
    </section>
  </main>;
}
