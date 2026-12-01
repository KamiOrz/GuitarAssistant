import { useEffect, useMemo, useRef, useState } from 'react';
import { FretboardGrid, fretName, stringName, type FretboardMark } from './FretboardGrid';
import type { Locale } from './locale';
import { fretboardNotes, instruments, positionKey, type StringPosition } from './music/fretboard';
import { standardTuning } from './music/guitar';
import { createNotePlayer } from './music/note-player';
import { formatPitch, noteName } from './music/pitch';
import { createRouteAudio } from './music/route-audio';
import { advancedTechniques, fundamentalTechniques, techniquePhrase, type Technique } from './music/technique-practice';
import './technique-practice.css';

const names = {
  en: {
    alternate: ['Alternate picking', 'Keep alternating down and up when crossing strings.'],
    chromatic: ['Four-finger walk', 'Use one finger per fret and keep the unused fingers close to the strings.'],
    arpeggio: ['Open C arpeggio', 'Hold the C shape and let adjacent notes ring.'],
    fingerstyle: ['Fingerpicking', 'Thumb on bass; index, middle, and ring pick the top voices.'],
    barre: ['Partial barre', 'Lay the index across the first fret, then release for the last open E.'],
    shifting: ['Position shift', 'Release pressure before moving the index from fret five to fret nine.'],
    slide: ['Slide', 'Pick fret five once. Keep pressure and glide to fret seven.'],
    legato: ['Hammer-ons and pull-offs', 'Pick once, hammer on the higher fret, then pull back to the first note.'],
    bend: ['Whole-step bend', 'Hold fret eight on the B string and raise G4 to A4.'],
    vibrato: ['Vibrato', 'Center the held note before adding regular, small pitch movement.'],
    harmonics: ['Natural harmonics', 'Touch above the marked fret wire, pick, then release the touch.'],
    damping: ['Palm muting', 'Rest the picking-hand palm near the bridge and compare muted and open attacks.'],
    economy: ['Economy picking', 'Continue the downstroke when moving from string three to string two.'],
    sweep: ['Sweep picking', 'Move through the strings in one direction and release each string after it speaks.'],
  },
  'zh-CN': {
    alternate: ['交替拨弦', '换弦时也保持下拨、上拨交替。'],
    chromatic: ['爬格子', '一指一品，未按弦的手指尽量靠近弦。'],
    arpeggio: ['开放 C 分解', '保持 C 和弦形状，让相邻音自然延续。'],
    fingerstyle: ['指弹', '拇指负责低音，食指、中指、无名指轮流拨高音。'],
    barre: ['小横按', '食指横按一品，最后一个空弦 E 前释放。'],
    shifting: ['换把', '换把前放松压力，食指从五品移到九品。'],
    slide: ['滑音', '在五品拨一次，保留按弦压力滑到七品。'],
    legato: ['击勾弦', '起音只拨一次，击到高品后勾回原音。'],
    bend: ['全音推弦', '保持二弦八品，把 G4 推到 A4。'],
    vibrato: ['揉弦', '先让音高稳定，再加均匀的小幅变化。'],
    harmonics: ['自然泛音', '在标记品丝上方轻触，拨弦后移开触弦手指。'],
    damping: ['手掌制音', '手掌靠近琴桥，比较制音和开放音的起音。'],
    economy: ['经济拨弦', '从三弦换到二弦时延续一次下拨动作。'],
    sweep: ['扫拨', '同向扫过弦组，每根弦响后及时释放。'],
  },
} as const;

const copy = {
  en: {
    choose: 'Exercise', basics: 'Fundamentals', advanced: 'Advanced', board: 'Technique fretboard', tab: 'Technique TAB',
    tempo: 'Tempo', first: 'First step', last: 'Last step', loop: 'Loop', demo: 'Guitar demo', click: 'Click',
    start: 'Play phrase', stop: 'Stop', clear: 'Whole phrase', focus: 'Loop tricky pair', note: 'Current step', finger: 'Fret-hand finger',
    target: 'Target pitch', hear: 'Hear target', review: 'Self-check', smooth: 'Smooth', again: 'Needs practice',
    error: 'Could not play the exercise.', open: 'Open / light touch',
    action: { down: 'Downstroke', up: 'Upstroke', thumb: 'Thumb', index: 'Index', middle: 'Middle', ring: 'Ring',
      barre: 'Barre', release: 'Release', shift: 'Shift', slide: 'Slide', hammer: 'Hammer-on', pull: 'Pull-off', bend: 'Bend',
      vibrato: 'Vibrato', harmonic: 'Harmonic', mute: 'Palm mute' },
  },
  'zh-CN': {
    choose: '练习项目', basics: '基础技巧', advanced: '进阶技巧', board: '技巧指板', tab: '技巧六线谱',
    tempo: '速度', first: '片段起点', last: '片段终点', loop: '循环', demo: '吉他示范', click: '节拍声',
    start: '播放练习', stop: '停止', clear: '练完整段', focus: '循环难点两音', note: '当前步骤', finger: '左手指序',
    target: '目标音', hear: '试听目标音', review: '自评', smooth: '顺畅', again: '继续练',
    error: '暂时无法播放这一练习。', open: '空弦或轻触',
    action: { down: '下拨', up: '上拨', thumb: '拇指', index: '食指', middle: '中指', ring: '无名指',
      barre: '横按', release: '释放', shift: '换把', slide: '滑音', hammer: '击弦', pull: '勾弦', bend: '推弦',
      vibrato: '揉弦', harmonic: '泛音', mute: '手掌制音' },
  },
} as const;

const symbols = { down: '↓', up: '↑', thumb: 'p', index: 'i', middle: 'm', ring: 'a', barre: '▰', release: '◯',
  shift: '↔', slide: '/', hammer: 'h', pull: 'p', bend: 'b', vibrato: '~', harmonic: '◇', mute: '×' } as const;
const fretCount = instruments.acoustic.defaultFretCount;
const pitches = new Map(fretboardNotes(standardTuning, fretCount, 0).map((note) => [positionKey(note), note.pitch]));
const strings = [1, 2, 3, 4, 5, 6];

export function TechniquePractice({ locale, title, siteRoot }: { locale: Locale; title: string; siteRoot: string }) {
  const c = copy[locale];
  const [technique, setTechnique] = useState<Technique>('alternate');
  const phrase = useMemo(() => techniquePhrase(technique), [technique]);
  const [first, setFirst] = useState(0);
  const [last, setLast] = useState(phrase.length - 1);
  const [bpm, setBpm] = useState(60);
  const [loop, setLoop] = useState(true);
  const [demo, setDemo] = useState(true);
  const [click, setClick] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<number | null>(null);
  const [selected, setSelected] = useState(0);
  const [error, setError] = useState(false);
  const [review, setReview] = useState<'smooth' | 'again'>();
  const request = useRef(0);
  const tab = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);
  const [audio] = useState(() => createRouteAudio(siteRoot, (position) => {
    setStep(position);
    if (position === null) setPlaying(false);
  }));
  const [player] = useState(() => createNotePlayer(siteRoot));
  const index = step === null ? selected : first + step;
  const point = phrase[index];
  const marks = new Map<string, FretboardMark>(phrase.map((note) => [positionKey(note), {
    label: noteName(note.pitch), detail: note.action ? c.action[note.action] : undefined,
  }]));
  const physicalKey = positionKey(point);
  marks.set(physicalKey, { label: noteName(point.pitch), detail: point.action ? c.action[point.action] : undefined });
  const soundingPitches = new Map(pitches);
  phrase.forEach((note) => soundingPitches.set(positionKey(note), note.pitch));
  soundingPitches.set(physicalKey, point.pitch);

  useEffect(() => () => { audio.dispose(); player.dispose(); }, [audio, player]);
  useEffect(() => audio.sounds(demo, click), [audio, demo, click]);
  useEffect(() => {
    if (!playing) return;
    for (const [container, cell] of [[tab.current, tab.current?.querySelector<HTMLElement>('[data-active="true"]')],
      [board.current, board.current?.querySelector<HTMLElement>('[aria-pressed="true"]')]] as const) {
      if (!container || !cell) continue;
      const clip = container.getBoundingClientRect();
      const rect = cell.getBoundingClientRect();
      if (rect.left < clip.left + 38 || rect.right > clip.right) {
        container.scrollLeft += rect.left - clip.left - container.clientWidth / 2 + rect.width / 2;
      }
    }
  }, [index, playing]);

  function stop() {
    request.current++;
    audio.stop();
    player.stop();
    setLoading(false);
    setError(false);
  }

  function choose(id: Technique) {
    stop();
    setTechnique(id);
    setFirst(0);
    setLast(techniquePhrase(id).length - 1);
    setSelected(0);
    setReview(undefined);
  }

  async function play() {
    stop();
    const current = request.current;
    setLoading(true);
    const segment = phrase.slice(first, last + 1);
    const articulations = segment.map((note) => ({
      glideSemitones: note.glideSemitones, vibrato: note.action === 'vibrato', muted: note.action === 'mute',
      harmonic: note.action === 'harmonic', softAttack: note.action === 'hammer' || note.action === 'pull',
    }));
    try {
      if (await audio.start(segment.map((note) => note.pitch), { bpm, subdivision: 2, loop, articulations })) setPlaying(true);
    } catch {
      if (current === request.current) setError(true);
    } finally {
      if (current === request.current) setLoading(false);
    }
  }

  function audition(noteIndex: number, target = false) {
    stop();
    setSelected(noteIndex);
    const note = phrase[noteIndex];
    void player.play(target && note.target ? note.target : note.pitch, 'acoustic').catch(() => setError(true));
  }

  function focusPair() {
    stop();
    const start = point.action === 'hammer' || point.action === 'pull' ? Math.max(0, index - 1) : Math.min(phrase.length - 2, index);
    setFirst(start);
    setLast(start + 1);
    setLoop(true);
  }

  function showPosition(position: StringPosition) {
    const matched = phrase.findIndex((note) => positionKey(note) === positionKey(position));
    if (matched >= 0) audition(matched);
  }

  return <main id="main-content" className="site-width technique-page" tabIndex={-1}>
    <h1>{title}</h1>
    <section className="technique-panel">
      <div className="technique-head">
        <label>{c.choose}<select value={technique} onChange={(event) => choose(event.target.value as Technique)}>
          <optgroup label={c.basics}>{fundamentalTechniques.map((id) => <option value={id} key={id}>{names[locale][id][0]}</option>)}</optgroup>
          <optgroup label={c.advanced}>{advancedTechniques.map((id) => <option value={id} key={id}>{names[locale][id][0]}</option>)}</optgroup>
        </select></label>
        <strong>{bpm} <small>BPM</small></strong>
      </div>
      <p>{names[locale][technique][1]}</p>
      <div className="technique-actions">
        <button type="button" className="technique-play" onClick={() => playing || loading ? stop() : void play()}>{playing || loading ? c.stop : c.start}</button>
        <button type="button" onClick={focusPair}>{c.focus}</button>
        <button type="button" onClick={() => { stop(); setFirst(0); setLast(phrase.length - 1); }}>{c.clear}</button>
      </div>
      <div className="technique-settings">
        <label>{c.tempo}<input type="range" min={35} max={180} value={bpm} onChange={(event) => { stop(); setBpm(Number(event.target.value)); }} /></label>
        <label>{c.first}<select value={first} onChange={(event) => { stop(); const value = Number(event.target.value); setFirst(value); setLast(Math.max(last, value)); }}>
          {phrase.map((_, i) => <option key={i} value={i}>{i + 1}</option>)}</select></label>
        <label>{c.last}<select value={last} onChange={(event) => { stop(); const value = Number(event.target.value); setLast(value); setFirst(Math.min(first, value)); }}>
          {phrase.map((_, i) => <option key={i} value={i}>{i + 1}</option>)}</select></label>
      </div>
      <div className="technique-actions">
        <label><input type="checkbox" checked={loop} onChange={(event) => { stop(); setLoop(event.target.checked); }} />{c.loop}</label>
        <label><input type="checkbox" checked={demo} onChange={(event) => setDemo(event.target.checked)} />{c.demo}</label>
        <label><input type="checkbox" checked={click} onChange={(event) => setClick(event.target.checked)} />{c.click}</label>
      </div>
      {error && <p role="alert">{c.error}</p>}
    </section>
    <section className="technique-panel">
      <div className="technique-head">
        <div className="technique-current"><small>{c.note} {index + 1} / {phrase.length}</small>
          <strong>{formatPitch(point.pitch)} · {stringName(point.string, locale)} · {fretName(point.fret, 0, locale)}</strong>
          <span>{point.finger ? `${c.finger} ${point.finger}` : c.open}{point.action ? ` · ${c.action[point.action]}` : ''}</span>
        </div>
        {point.target && <button type="button" onClick={() => audition(index, true)}>{c.hear} · {formatPitch(point.target)}</button>}
      </div>
      <div className="technique-neck">
        <FretboardGrid locale={locale} title={c.board} instrument="acoustic" fretCount={fretCount} lastFret={Math.max(...phrase.map((note) => note.fret))}
          stringCount={6} capo={0} pitches={soundingPitches} marks={marks} selection={point} boardRef={board} onSelect={showPosition} />
      </div>
      <h2>{c.tab}</h2>
      <div className="technique-tab-scroll" ref={tab}>
        <div className="technique-tab">
          <div className="technique-tab-labels" aria-hidden="true">{strings.map((string) => <span key={string}>{string}</span>)}</div>
          {phrase.map((note, i) => <button type="button" key={i} className="technique-step" data-active={i === index} data-range={i >= first && i <= last}
            aria-label={`${i + 1} · ${formatPitch(note.pitch)} · ${stringName(note.string, locale)} ${fretName(note.fret, 0, locale)}${note.action ? ` · ${c.action[note.action]}` : ''}`}
            onClick={() => audition(i)}>
            {strings.map((string) => <span key={string} data-note={note.string === string}>{note.string === string ? note.fret : ''}</span>)}
            <small>{note.action ? symbols[note.action] : note.finger || '·'}</small>
          </button>)}
        </div>
      </div>
      <div className="technique-actions"><span>{c.review}</span>
        <button type="button" aria-pressed={review === 'smooth'} onClick={() => setReview('smooth')}>{c.smooth}</button>
        <button type="button" aria-pressed={review === 'again'} onClick={() => setReview('again')}>{c.again}</button>
      </div>
    </section>
  </main>;
}
