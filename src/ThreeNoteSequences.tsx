import { mdiPlay, mdiPause, mdiStop, mdiRepeat, mdiVolumeHigh } from '@mdi/js';
import { Icon } from '@mdi/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FretboardGrid, fretName, stringName, type FretboardMark } from './FretboardGrid';
import type { Locale } from './locale';
import { positionKey, type StringPosition } from './music/fretboard';
import { createNotePlayer } from './music/note-player';
import { formatPitch, type SpelledPitch } from './music/pitch';
import { createSequenceAudio } from './music/sequence-audio';
import {
  defaultMix, sequenceFretboard, sequenceFretCount, sequenceGroups, sequenceNotes, sequenceOrders, sequenceShapes,
  type SequenceCursor, type SequenceNote, type SequenceOrder, type SequenceRange,
  type SequenceShape, type SequenceSubdivision, type SequenceTick,
} from './music/three-note-sequences';
import './sequence.css';

const copy = {
  en: {
    tuning: 'Standard tuning', window: 'Position', tonic: 'Tonic', score: 'Numbered notation',
    order: 'Note order', fixed: 'Fixed', mixed: 'Mix', resetMix: 'Reset mix',
    availableOrder: 'Add order', chosenOrder: 'Mix queue', add: 'Add', remove: 'Remove',
    group: 'Group', high: 'Upper octave', tempo: 'Tempo', subdivision: 'Rhythm', eighths: 'Eighths', triplets: 'Triplets',
    play: 'Play', pause: 'Pause', stop: 'Stop', load: 'Loading guitar samples…',
    countIn: 'Count-in', beat: 'Beat', ready: 'Ready', paused: 'Paused', complete: 'Finished',
    loop: 'Loop', off: 'Off', whole: 'All groups', single: 'Selected group', custom: 'Range',
    from: 'Start group', to: 'End group', demo: 'Guitar', click: 'Click',
    outside: 'Adjust the loop range to play this group.', audioError: 'Could not start audio. Try playing again.',
    lowMiddleHigh: 'A = low · B = middle · C = high',
  },
  'zh-CN': {
    tuning: '标准调弦', window: '把位', tonic: '主音', score: '三音简谱',
    order: '音符排列', fixed: '固定', mixed: '混排', resetMix: '恢复交替',
    availableOrder: '添加排列', chosenOrder: '混排列队', add: '添加', remove: '删除',
    group: '第 {n} 组', high: '高八度', tempo: '速度', subdivision: '节奏', eighths: '八分音符', triplets: '三连音',
    play: '播放', pause: '暂停', stop: '停止', load: '正在加载吉他音色…',
    countIn: '预备拍', beat: '拍点', ready: '就绪', paused: '已暂停', complete: '本轮结束',
    loop: '循环', off: '关闭', whole: '整段', single: '当前组', custom: '自选区间',
    from: '起始组', to: '结束组', demo: '吉他示范', click: '节拍声',
    outside: '调整循环范围后即可播放这一组。', audioError: '音频启动失败，请重新播放。',
    lowMiddleHigh: 'A = 低音 · B = 中音 · C = 高音',
  },
} satisfies Record<Locale, Record<string, string>>;

type LoopMode = 'off' | 'whole' | 'single' | 'custom';
type Playback = 'ready' | 'loading' | 'playing' | 'paused' | 'complete';
const shapeNames = Object.keys(sequenceShapes) as SequenceShape[];
const groupNumbers = Array.from({ length: 7 }, (_, i) => i);
const pitches = new Map(sequenceFretboard.map((note) => [positionKey(note), note.pitch]));

function NumberedNote({ note }: { note: SequenceNote }) {
  return <span className="sequence-number" data-high={note.high} aria-hidden="true">{note.degree}</span>;
}

export function ThreeNoteSequences({ locale, title, siteRoot }: { locale: Locale; title: string; siteRoot: string }) {
  const c = copy[locale];
  const [shape, setShape] = useState<SequenceShape>('Sol');
  const [mixed, setMixed] = useState(false);
  const [order, setOrder] = useState<SequenceOrder>('ACB');
  const [mix, setMix] = useState(defaultMix);
  const [bpm, setBpm] = useState(60);
  const [subdivision, setSubdivision] = useState<SequenceSubdivision>(2);
  const [mode, setMode] = useState<LoopMode>('off');
  const [startGroup, setStartGroup] = useState(0);
  const [endGroup, setEndGroup] = useState(6);
  const [selectedGroup, setSelectedGroup] = useState(0);
  const [demo, setDemo] = useState(true);
  const [click, setClick] = useState(true);
  const [playback, setPlayback] = useState<Playback>('ready');
  const [tick, setTick] = useState<SequenceTick>();
  const [preview, setPreview] = useState<(StringPosition & { pitch: SpelledPitch }) | null>(null);
  const [message, setMessage] = useState<'outside' | 'audioError'>();
  const [player] = useState(() => createNotePlayer(siteRoot));
  const [engine] = useState(() => createSequenceAudio(siteRoot, setTick, () => {
    setPlayback('complete');
    setTick(undefined);
  }));
  const resume = useRef<SequenceCursor>(undefined);
  const liveSettings = useRef({ demo, click, bpm });
  const playButton = useRef<HTMLButtonElement>(null);
  const groups = useMemo(() => sequenceGroups(shape, mixed ? mix : [order]), [shape, mixed, mix, order]);
  const notes = useMemo(() => sequenceNotes(shape), [shape]);
  const window = sequenceShapes[shape];
  const pending = playback === 'loading';
  const playing = playback === 'playing';
  const inCount = playing && !!tick && tick.beat < 0;
  const activeGroup = tick && tick.beat >= 0 ? tick.group : selectedGroup;
  const currentNote = tick && tick.beat >= 0 ? groups[tick.group].notes[tick.note] : null;
  const current = preview ?? currentNote;
  const beatIndex = tick ? (tick.beat + 4) % 4 : -1;
  const groupLabel = (index: number) => locale === 'zh-CN' ? c.group.replace('{n}', String(index + 1)) : `${c.group} ${index + 1}`;
  const boardMarks = useMemo(() => new Map<string, FretboardMark>(notes.map((note) => [
    positionKey(note),
    { label: `${note.degree}${note.high ? '̇' : ''}`, tonic: note.degree === 1,
      detail: [note.high && c.high, note.degree === 1 && c.tonic].filter(Boolean).join(' · ') },
  ])), [notes, c.high, c.tonic]);

  useEffect(() => () => {
    engine.dispose();
    player.dispose();
  }, [engine, player]);

  useEffect(() => {
    liveSettings.current = { demo, click, bpm };
    engine.sounds(demo, click);
    engine.setBpm(bpm);
  }, [bpm, click, demo, engine]);

  useEffect(() => {
    function space(event: KeyboardEvent) {
      if (event.code !== 'Space' || event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (!(event.target instanceof HTMLElement) || event.target.closest('button, a, input, select, textarea, summary, [contenteditable]')) return;
      event.preventDefault();
      playButton.current?.click();
    }

    document.addEventListener('keydown', space);
    return () => document.removeEventListener('keydown', space);
  }, []);

  function rangeFor(group: number): SequenceRange {
    if (mode === 'single') return { first: group, last: group, loop: true };
    if (mode === 'custom') return { first: startGroup, last: endGroup, loop: true };
    return { first: 0, last: 6, loop: mode === 'whole' };
  }

  function stop() {
    engine.stop();
    player.stop();
    resume.current = undefined;
    setTick(undefined);
    setPreview(null);
    setPlayback('ready');
    setMessage(undefined);
  }

  function pause() {
    resume.current = engine.pause();
    setPlayback('paused');
  }

  async function togglePlayback() {
    if (playing || pending) { pause(); return; }
    player.stop();
    setPreview(null);
    setMessage(undefined);
    const range = rangeFor(selectedGroup);
    const group = Math.max(range.first, Math.min(range.last, selectedGroup));
    if (!resume.current) setTick(undefined);
    setPlayback('loading');
    try {
      if (await engine.start({ groups, range, group, bpm, subdivision, demo, click }, resume.current)) {
        const settings = liveSettings.current;
        engine.sounds(settings.demo, settings.click);
        engine.setBpm(settings.bpm);
        setPlayback('playing');
      }
    } catch {
      setPlayback('ready');
      setMessage('audioError');
    }
  }

  function selectGroup(group: number) {
    const range = rangeFor(group);
    if (group < range.first || group > range.last) {
      setMessage('outside');
      return;
    }
    setSelectedGroup(group);
    setMessage(undefined);
    if (playing && engine.seek(group, range)) return;
    stop();
  }

  function changeLoop(next: LoopMode) {
    stop();
    if (next === 'single') setSelectedGroup(activeGroup);
    if (next === 'custom') setSelectedGroup(Math.max(startGroup, Math.min(endGroup, activeGroup)));
    setMode(next);
  }

  function changeRange(first: number, last: number) {
    stop();
    setStartGroup(first);
    setEndGroup(last);
    setSelectedGroup(Math.max(first, Math.min(last, selectedGroup)));
  }

  function playPosition(position: StringPosition, pitch: SpelledPitch) {
    if (playing || pending) pause();
    setPreview({ ...position, pitch });
    setMessage(undefined);
    void player.play(pitch, 'acoustic').catch(() => setMessage('audioError'));
  }

  return (
    <main id="main-content" className="site-width sequence-page" tabIndex={-1}>
      <h1>{title}</h1>
      <section className="sequence-workstation" aria-label={title}>
        <div className="sequence-heading">
          <div><h2>{locale === 'en' ? 'C major' : 'C 大调'}</h2><p>{c.tuning}</p></div>
          <div className="sequence-location">
            <span>{current ? formatPitch(current.pitch) : formatPitch(notes[0].pitch)}</span>
            <small>{current ? `${stringName(current.string, locale)} · ${fretName(current.fret, 0, locale)}` : c.tonic}</small>
          </div>
        </div>

        <div className="sequence-shapes" role="group" aria-label={c.window}>
          {shapeNames.map((key) => (
            <button key={key} type="button" aria-pressed={shape === key} onClick={() => { stop(); setShape(key); }}>
              <strong>{key}</strong><small>{sequenceShapes[key].first}–{sequenceShapes[key].last}</small>
            </button>
          ))}
        </div>
        <FretboardGrid locale={locale} title={title} instrument="acoustic" fretCount={sequenceFretCount}
          firstFret={window.first} lastFret={window.last} stringCount={6} capo={0}
          pitches={pitches} selection={current} marks={boardMarks} onSelect={playPosition} />

        <div className="sequence-score-heading">
          <h3>{c.score}</h3>
          <span>{tick && tick.beat >= 0 ? groupLabel(activeGroup) : c.high + ' · ◌̇'}</span>
        </div>
        <ol className="sequence-score" aria-label={c.score}>
          {groups.map((entry, index) => (
            <li key={index}>
              <button type="button" className="sequence-group" aria-pressed={activeGroup === index}
                data-in-loop={mode !== 'off' && index >= rangeFor(selectedGroup).first && index <= rangeFor(selectedGroup).last}
                aria-label={`${groupLabel(index)} · ${entry.notes.map(({ pitch }) => formatPitch(pitch)).join(' ')} · ${entry.order}`}
                onClick={() => selectGroup(index)}>
                <span className="sequence-group-info"><span>{String(index + 1).padStart(2, '0')}</span><span>{entry.order}</span></span>
                <span className="sequence-group-notes">
                  {entry.notes.map((note, noteIndex) => (
                    <span key={noteIndex} data-sounding={!!currentNote && !preview && activeGroup === index && tick?.note === noteIndex}>
                      <NumberedNote note={note} />
                    </span>
                  ))}
                </span>
              </button>
            </li>
          ))}
        </ol>

        <div className="sequence-transport">
          <div className="sequence-actions">
            <button type="button" className="sequence-play" ref={playButton} onClick={() => void togglePlayback()}>
              <Icon path={playing || pending ? mdiPause : mdiPlay} size={1} aria-hidden="true" />
              {playing || pending ? c.pause : c.play}
            </button>
            <button className="sequence-stop" type="button" onClick={stop} aria-label={c.stop} title={c.stop}>
              <Icon path={mdiStop} size={1} aria-hidden="true" />
            </button>
          </div>
          <div className="sequence-beats">
            <span aria-live="polite">{pending ? c.load : inCount ? c.countIn : playing ? c.beat : playback === 'paused' ? c.paused : playback === 'complete' ? c.complete : c.ready}</span>
            <ol aria-label={c.beat}>
              {[0, 1, 2, 3].map((beat) => <li key={beat} data-active={beatIndex === beat && playing}>{beat + 1}</li>)}
            </ol>
          </div>
        </div>

        <div className="sequence-settings">
          <div className="sequence-setting">
            <label htmlFor="sequence-bpm">{c.tempo} <output htmlFor="sequence-bpm">{bpm} BPM</output></label>
            <div className="sequence-tempo">
              <button type="button" aria-label={`${c.tempo} −1`} disabled={bpm === 35} onClick={() => setBpm(bpm - 1)}>−</button>
              <input id="sequence-bpm" type="range" min={35} max={220} value={bpm} onChange={(event) => setBpm(Number(event.target.value))} />
              <button type="button" aria-label={`${c.tempo} +1`} disabled={bpm === 220} onClick={() => setBpm(bpm + 1)}>+</button>
            </div>
          </div>
          <label className="sequence-setting">{c.subdivision}
            <select value={subdivision} onChange={(event) => { stop(); setSubdivision(event.target.value === '3' ? 3 : 2); }}>
              <option value={2}>{c.eighths}</option><option value={3}>{c.triplets}</option>
            </select>
          </label>
          <label className="sequence-setting"><span><Icon path={mdiRepeat} size={0.75} aria-hidden="true" /> {c.loop}</span>
            <select value={mode} onChange={(event) => changeLoop(event.target.value as LoopMode)}>
              <option value="off">{c.off}</option><option value="whole">{c.whole}</option>
              <option value="single">{c.single}</option><option value="custom">{c.custom}</option>
            </select>
          </label>
          <div className="sequence-audio" role="group" aria-label={`${c.demo} / ${c.click}`}>
            <label><Icon path={mdiVolumeHigh} size={0.75} aria-hidden="true" /><input type="checkbox" checked={demo}
              onChange={(event) => setDemo(event.target.checked)} />{c.demo}</label>
            <label><input type="checkbox" checked={click} onChange={(event) => setClick(event.target.checked)} />{c.click}</label>
          </div>
          {mode === 'custom' && <div className="sequence-loop">
            <label className="sequence-setting">{c.from}
              <select value={startGroup} onChange={(event) => { const first = Number(event.target.value); changeRange(first, Math.max(first, endGroup)); }}>
                {groupNumbers.map((n) => <option key={n} value={n}>{n + 1}</option>)}
              </select>
            </label>
            <label className="sequence-setting">{c.to}
              <select value={endGroup} onChange={(event) => { const last = Number(event.target.value); changeRange(Math.min(startGroup, last), last); }}>
                {groupNumbers.map((n) => <option key={n} value={n}>{n + 1}</option>)}
              </select>
            </label>
          </div>}
        </div>
        {message && <p className="sequence-message" role="status">{c[message]}</p>}
      </section>

      <section className="sequence-arrangement" aria-labelledby="sequence-order-title">
        <div className="sequence-arrangement-top">
          <div><h2 id="sequence-order-title">{c.order}</h2><p>{c.lowMiddleHigh}</p></div>
          <div className="sequence-mode" role="group" aria-label={c.order}>
            <button type="button" aria-pressed={!mixed} onClick={() => { stop(); setMixed(false); }}>{c.fixed}</button>
            <button type="button" aria-pressed={mixed} onClick={() => { stop(); setMixed(true); }}>{c.mixed}</button>
          </div>
        </div>
        <div className="sequence-order-buttons" role="group" aria-label={mixed ? c.availableOrder : c.order}>
          {sequenceOrders.map((key) => (
            <button type="button" key={key} aria-pressed={mixed ? undefined : order === key}
              aria-label={mixed ? `${c.add} ${key}` : undefined} disabled={mixed && mix.length >= 7}
              onClick={() => { stop(); if (mixed) setMix([...mix, key]); else setOrder(key); }}>{key}</button>
          ))}
        </div>
        {mixed && <div className="sequence-mix">
          <ol aria-label={c.chosenOrder}>
            {mix.map((key, index) => (
              <li key={index}><button type="button" disabled={mix.length === 1}
                aria-label={`${c.remove} ${index + 1} · ${key}`}
                onClick={() => { stop(); setMix(mix.filter((_, entry) => entry !== index)); }}>{key} <span aria-hidden="true">×</span></button></li>
            ))}
          </ol>
          <button type="button" onClick={() => { stop(); setMix(defaultMix); }}>{c.resetMix}</button>
        </div>}
      </section>
    </main>
  );
}
