import { useEffect, useMemo, useRef, useState } from 'react';
import { mdiArrowDown, mdiArrowUp, mdiMusicNote, mdiPlay, mdiStop, mdiVolumeMedium } from '@mdi/js';
import { Icon } from '@mdi/react';
import { FretboardGrid } from './FretboardGrid';
import { GuitarStage } from './GuitarStage';
import type { Locale } from './locale';
import { instrumentLabels } from './siteCopy';
import { fretboardNotes, instruments, positionKey, tuningsFor, type Instrument, type StringPosition, type TuningId } from './music/fretboard';
import { createInstrumentPlayer, type InstrumentVoice, type PlaybackInstrument } from './music/instrument-player';
import { guitarScenes, type GuitarView } from './music/guitar-stage';
import { formatPitch, type SpelledPitch } from './music/pitch';
import { defaultTuning, instrumentShape, isFretted, malletOctaves, midiPitch, notePads, playKeys, shapeNames, stringVoices, violinTuning, virtualInstrumentIds, type ExtraInstrument, type VirtualInstrument } from './music/virtual-instruments';
import './virtual-instruments.css';

type Played = InstrumentVoice & { position?: StringPosition };
type Session = {
  strike: (voices: readonly Played[], playback?: PlaybackInstrument) => void;
  prepare: (instrument: PlaybackInstrument, pitches: readonly SpelledPitch[]) => void;
  stop: () => void;
  resume: () => void;
  active: ReadonlySet<string>;
  last: Played | null;
  ready: boolean;
};

const text = {
  en: {
    lead: 'Play a chord, pick out a melody, or hear the same notes on a different instrument.',
    instruments: instrumentLabels.en,
    sounds: { acoustic: 'Steel strings', electric: 'Clean electric', ukulele: 'Tenor ukulele', bass: 'Four-string electric', violin: 'Bowed violin', glockenspiel: 'Metal bars', xylophone: 'Wooden bars' },
    tunings: { standard: 'Standard', dropD: 'Drop D', highG: 'High G', lowG: 'Low G', bassStandard: 'Standard' },
    selector: 'Choose instrument', fretboard: 'Playable fretboard', strings: 'Play the strings', strike: 'Play',
    strumHint: 'Drag through the strings or tap one to pluck it.',
    noteHint: 'Press a pad to play. The letters above the notes are keyboard shortcuts.',
    bowHint: 'Choose a string, then play an open note or a higher position.',
    down: 'Downstroke', up: 'Upstroke', arpeggio: 'Arpeggio', shape: 'Chord shapes', open: 'Open',
    tuning: 'Tuning', capo: 'Capo', noCapo: 'None', range: 'Frets', flip: 'Left-handed',
    played: 'Last note', none: '—', wake: 'Tap to start sound', demo: 'Play demo', stop: 'Stop sound', volume: 'Volume',
    keyboard: 'Keyboard shortcuts', numberKeys: '1–6 play strings. Q–O selects the labeled chord shapes. J/K strum. L arpeggiates. Esc stops.',
    noteKeys: 'A W S E D F T G Y H U J K play semitones. Esc stops.',
    register: 'Octave', violinString: 'Bow string', pads: 'Playable notes', error: 'Audio could not load. Try playing again.',
    credits: 'Artwork and audio credits', fretUnit: 'frets',
    modes: { chord: 'Chords', solo: 'Solo' }, view: { whole: 'Full guitar', neck: 'Fret zoom', strings: 'String zoom' },
    models: { steel: 'Steel string', nylon: 'Nylon string', 'single-coil': 'Single coil', humbucker: 'Humbucker', electric: 'Ibanez RG', bass: 'Four-string', ukulele: 'Tenor' },
    model: 'Model', views: 'Guitar view', mode: 'Play mode', auto: 'Strum on chord change', grid: 'Accessible fretboard',
    chordInstruction: 'Pick a chord and brush across the strings.', soloInstruction: 'Tap frets to play a melody.',
    prev: 'Previous position', next: 'Next position', reset: 'Clear fingering',
  },
  'zh-CN': {
    lead: '扫个和弦，弹一段旋律，或换件乐器听同一组音。',
    instruments: instrumentLabels['zh-CN'],
    sounds: { acoustic: '钢弦木吉他', electric: '电吉他清音', ukulele: 'Tenor 尤克里里', bass: '四弦电贝斯', violin: '弓弦录音', glockenspiel: '金属音条', xylophone: '木制音条' },
    tunings: { standard: '标准调弦', dropD: 'Drop D', highG: '高 G', lowG: '低 G', bassStandard: '标准调弦' },
    selector: '选择乐器', fretboard: '演奏指板', strings: '琴弦演奏区', strike: '弹奏',
    strumHint: '滑过几根弦可以扫弦，也可以单点拨弦。',
    noteHint: '点按音垫演奏。音名上方是相应的电脑按键。',
    bowHint: '先选一根弦，再拉空弦或更高的位置。',
    down: '下扫', up: '上扫', arpeggio: '分解', shape: '和弦指法', open: '空弦',
    tuning: '调弦', capo: '变调夹', noCapo: '不夹', range: '品位', flip: '左手指板',
    played: '刚弹的音', none: '—', wake: '点一下开始弹', demo: '试听示范', stop: '止音', volume: '音量',
    keyboard: '键盘快捷键', numberKeys: '数字 1–6 拨对应弦，Q 到 O 选对应指法，J／K 扫弦，L 分解，Esc 止音。',
    noteKeys: 'A W S E D F T G Y H U J K 依次弹半音，Esc 止音。',
    register: '八度', violinString: '选弦', pads: '音符演奏区', error: '音频未能加载，可重试播放。',
    credits: '图片和录音来源', fretUnit: '品',
    modes: { chord: '和弦', solo: '独奏' }, view: { whole: '整琴', neck: '放大琴颈', strings: '放大琴弦' },
    models: { steel: '钢弦', nylon: '尼龙弦', 'single-coil': '单线圈', humbucker: '双线圈', electric: 'Ibanez RG', bass: '四弦', ukulele: 'Tenor' },
    model: '琴型', views: '琴面视图', mode: '演奏模式', auto: '切换和弦即扫弦', grid: '键盘／大触点指板',
    chordInstruction: '先选和弦，再滑过琴弦。', soloInstruction: '直接点琴面上的弦品弹奏。',
    prev: '上一把位', next: '下一把位', reset: '清除指法',
  },
};

function usePlayerKeys(onKey: (key: string) => boolean) {
  useEffect(() => {
    function handle(event: KeyboardEvent) {
      const target = event.target;
      if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
        (target instanceof HTMLElement && (target.isContentEditable || target.closest('input, textarea, select, [role="dialog"]')))) return;
      if (onKey(event.key.toLowerCase())) event.preventDefault();
    }
    window.addEventListener('keydown', handle);
    return () => window.removeEventListener('keydown', handle);
  }, [onKey]);
}

function InstrumentStage({ instrument, locale, siteRoot, session, detail, onStart, children }: {
  instrument: VirtualInstrument; locale: Locale; siteRoot: string; session: Session; detail: string; onStart: () => void; children?: React.ReactNode;
}) {
  const copy = text[locale];
  return <section className="virtual-stage" data-instrument={instrument} aria-label={copy.instruments[instrument]}>
    <div className="virtual-photo-frame"><img className="virtual-photo" src={`${siteRoot}instrument-photos/${instrument}.webp`} alt={copy.instruments[instrument]} draggable={false} /></div>
    <div className="virtual-stage-info">
      <p className="virtual-timbre">{copy.sounds[instrument]}</p>
      <h2>{copy.instruments[instrument]}</h2>
      <p className="virtual-stage-detail">{detail}</p>
      <div className="virtual-note-display"><span>{copy.played}</span><strong>{session.last ? formatPitch(session.last.pitch) : copy.none}</strong></div>
      {!session.ready && <button className="virtual-first-touch" type="button" onClick={onStart}>{copy.wake}</button>}
    </div>
    {children}
  </section>;
}

function FrettedInstrument({ instrument, locale, siteRoot, session }: {
  instrument: Instrument; locale: Locale; siteRoot: string; session: Session;
}) {
  const copy = text[locale];
  const scenes = guitarScenes[instrument];
  const [sceneIndex, setSceneIndex] = useState(0);
  const [mode, setMode] = useState<'chord' | 'solo'>(instrument === 'bass' ? 'solo' : 'chord');
  const [view, setView] = useState<GuitarView>('whole');
  const [portrait, setPortrait] = useState(() => matchMedia('(max-width: 640px)').matches);
  const [autoStrum, setAutoStrum] = useState(false);
  const [tuningId, setTuningId] = useState(defaultTuning(instrument));
  const [capo, setCapo] = useState(0);
  const [firstFret, setFirstFret] = useState(0);
  const [leftHanded, setLeftHanded] = useState(false);
  const [chosen, setChosen] = useState('open');
  const [frets, setFrets] = useState(() => instrumentShape(instrument, 'open', tuningId, 0));
  const scene = scenes[sceneIndex];
  const maxFret = scene.frets.length;
  const playback = scene.id === 'nylon' ? 'nylon' : instrument;
  const tuning = tuningsFor(instrument)[tuningId]!;
  const strings = tuning.map((_, index) => tuning.length - index);
  const pitches = useMemo(() => new Map(fretboardNotes(tuning, maxFret, capo).map(note => [positionKey(note), note.pitch])), [tuning, maxFret, capo]);
  const held = new Map(stringVoices(tuning, frets, strings, capo).map(note => [note.string, note]));
  const marks = new Set([...held.values()].map(positionKey));
  const step = portrait ? 4 : 6;
  const first = Math.min(Math.max(capo, firstFret), maxFret);
  const last = Math.min(maxFret, first + step - 1);
  const shapes = shapeNames(instrument);
  const shapeKeys = 'qwertyuio';

  useEffect(() => {
    const query = matchMedia('(max-width: 640px)');
    const change = () => setPortrait(query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);

  function playStrings(order: readonly number[], gap = .016, shape = frets) {
    const notes = stringVoices(tuning, shape, order, capo);
    const level = notes.length > 1 && gap < .04 ? .47 : .67;
    session.strike(notes.map((note, index) => ({ pitch: note.pitch, position: note, key: String(note.string), offset: index * gap, level })), playback);
  }

  function selectShape(next: string, nextTuning = tuningId, nextCapo = capo, sound = false) {
    const shape = instrumentShape(instrument, next, nextTuning, nextCapo);
    if (sound) {
      session.stop();
      session.prepare(playback, stringVoices(tuning, shape, strings, nextCapo).map(note => note.pitch));
    }
    setChosen(next);
    setFrets(shape);
    setFirstFret(nextCapo);
    if (sound && autoStrum) playStrings(strings, .016, shape);
  }

  function changeMode(next: 'chord' | 'solo') {
    if (next === mode) return;
    session.stop();
    selectShape('open');
    setMode(next);
    if (next === 'solo' && (view === 'strings' || portrait)) setView('neck');
  }

  function press(position: StringPosition, pitch: SpelledPitch) {
    if (mode === 'chord') {
      setChosen('custom');
      setFrets(current => current.map((fret, index) => index === tuning.length - position.string ? position.fret : fret));
    }
    session.strike([{ key: String(position.string), position, pitch }], playback);
  }

  function playDemo() {
    session.stop();
    const sequence = tuning.length === 4
      ? [[4, 0], [4, 2], [3, 0], [3, 2], [2, 0], [3, 2], [4, 0]] : [[6, 0], [5, 2], [4, 2], [3, 0], [2, 0], [3, 0], [6, 0]];
    session.strike(sequence.flatMap(([string, fret], index) => {
      const position = { string, fret: fret + capo };
      const pitch = pitches.get(positionKey(position));
      return pitch ? [{ key: String(string), pitch, position, offset: index * .235 }] : [];
    }), playback);
  }

  usePlayerKeys(key => {
    if (key === 'escape') { session.stop(); return true; }
    if (key === 'j') { playStrings(strings); return true; }
    if (key === 'k') { playStrings([...strings].reverse()); return true; }
    if (key === 'l') { playStrings(strings, .115); return true; }
    const shape = mode === 'chord' && instrument !== 'bass' ? shapes[shapeKeys.indexOf(key)] : undefined;
    if (shape) { selectShape(shape, tuningId, capo, true); return true; }
    if (/^[1-6]$/.test(key) && Number(key) <= tuning.length) { playStrings([Number(key)]); return true; }
    return false;
  });

  const model = copy.models[scene.id];
  const title = copy.instruments[instrument];
  const selection = session.last?.position ?? null;

  return <>
    <section className="guitar-stage" data-instrument={instrument} data-model={scene.id} aria-label={title}>
      <header className="guitar-stage-header">
        <div>
          <h2>{title}</h2>
          <p>{model} <span>·</span> {maxFret} {copy.fretUnit} <span>·</span> {copy.tunings[tuningId]}</p>
        </div>
        <div className="guitar-stage-note"><span>{copy.played}</span><output aria-live="off">{session.last ? formatPitch(session.last.pitch) : copy.none}</output></div>
      </header>
      <div className="guitar-stage-view">
        <div className="guitar-segments" role="group" aria-label={copy.views}>
          {(['whole', 'neck', 'strings'] as const).map(item => <button key={item} type="button" aria-pressed={view === item} onClick={() => setView(item)}>{copy.view[item]}</button>)}
        </div>
        {!session.ready && <button className="virtual-first-touch guitar-unlock" type="button" onClick={() => {
          session.prepare(playback, [...held.values()].map(note => note.pitch));
          const firstString = held.keys().next().value;
          if (firstString !== undefined) playStrings([firstString]);
        }}>{copy.wake}</button>}
      </div>
      {view === 'neck' && <div className="guitar-position" aria-label={copy.range}>
        <button type="button" aria-label={copy.prev} disabled={first <= capo} onClick={() => setFirstFret(Math.max(capo, first - step))}>‹</button>
        <span>{first}–{last} {copy.fretUnit}</span>
        <button type="button" aria-label={copy.next} disabled={last >= maxFret} onClick={() => setFirstFret(first + step)}>›</button>
      </div>}
      <GuitarStage scene={scene} view={view} portrait={portrait} mirror={leftHanded} count={tuning.length} capo={capo}
        first={first} last={last} locale={locale} title={title} siteRoot={siteRoot} pitches={pitches}
        held={held} current={selection} showShape={mode === 'chord'} active={session.active} onFret={press} onSweep={order => playStrings(order, .011)} onResume={session.resume} />
      <div className="guitar-stage-foot">
        <p>{view === 'strings' ? copy.strumHint : mode === 'solo' ? copy.soloInstruction : copy.chordInstruction}</p>
        <div className="guitar-segments" role="group" aria-label={copy.mode}>
          {(['chord', 'solo'] as const).map(item => <button key={item} type="button" aria-pressed={mode === item} onClick={() => changeMode(item)}>{copy.modes[item]}</button>)}
        </div>
      </div>
      {mode === 'chord' && instrument !== 'bass' && <div className="guitar-console-row guitar-chord-row">
        <div className="virtual-shapes" aria-label={copy.shape} role="group">
          {shapes.map((name, index) => <button key={name} type="button" aria-pressed={chosen === name}
            aria-keyshortcuts={shapeKeys[index].toUpperCase()} onClick={() => selectShape(name, tuningId, capo, true)}>
            {name === 'open' ? copy.open : name}<kbd aria-hidden="true">{shapeKeys[index].toUpperCase()}</kbd>
          </button>)}
          {chosen === 'custom' && <button type="button" onClick={() => selectShape('open')}>{copy.reset}</button>}
        </div>
        <label className="guitar-check"><input type="checkbox" checked={autoStrum} onChange={event => setAutoStrum(event.target.checked)} />{copy.auto}</label>
      </div>}
    </section>
    <section className="guitar-console" aria-label={copy.strings}>
      <div className="guitar-console-row">
        <div className="virtual-settings">
          {scenes.length > 1 && <label>{copy.model}<select aria-label={copy.model} value={sceneIndex} onChange={event => {
            session.stop();
            setSceneIndex(Number(event.target.value));
            selectShape(chosen === 'custom' ? 'open' : chosen);
          }}>
            {scenes.map((item, index) => <option key={item.id} value={index}>{copy.models[item.id]}{item.id === 'electric' ? '' : ` · ${item.frets.length}`}</option>)}
          </select></label>}
          <label>{copy.tuning}<select aria-label={copy.tuning} value={tuningId} onChange={event => {
            const next = event.target.value as TuningId;
            session.stop();
            setTuningId(next);
            selectShape(chosen === 'custom' ? 'open' : chosen, next);
          }}>
            {(Object.keys(tuningsFor(instrument)) as TuningId[]).map(option => <option key={option} value={option}>{copy.tunings[option]}</option>)}
          </select></label>
          {instruments[instrument].supportsCapo && <label>{copy.capo}<select aria-label={copy.capo} value={capo} onChange={event => {
            const next = Number(event.target.value);
            session.stop();
            setCapo(next);
            selectShape(chosen === 'custom' ? 'open' : chosen, tuningId, next);
          }}><option value={0}>{copy.noCapo}</option>{Array.from({ length: 12 }, (_, index) => index + 1).map(fret => <option key={fret} value={fret}>{fret}</option>)}</select></label>}
          <label className="guitar-check"><input type="checkbox" checked={leftHanded} onChange={event => setLeftHanded(event.target.checked)} />{copy.flip}</label>
        </div>
        <div className="virtual-transport guitar-transport">
          <button type="button" onClick={() => playStrings(strings)}><Icon path={mdiArrowDown} size={.72} />{copy.down}<kbd>J</kbd></button>
          <button type="button" onClick={() => playStrings([...strings].reverse())}><Icon path={mdiArrowUp} size={.72} />{copy.up}<kbd>K</kbd></button>
          <button type="button" onClick={() => playStrings(strings, .115)}><Icon path={mdiMusicNote} size={.72} />{copy.arpeggio}<kbd>L</kbd></button>
          <button type="button" onClick={playDemo}><Icon path={mdiPlay} size={.75} />{copy.demo}</button>
          <button type="button" onClick={session.stop}><Icon path={mdiStop} size={.72} />{copy.stop}</button>
        </div>
      </div>
      <details className="guitar-grid">
        <summary>{copy.grid}</summary>
        <FretboardGrid locale={locale} title={copy.fretboard} instrument={instrument} fretCount={maxFret}
          stringCount={tuning.length} firstFret={capo} lastFret={maxFret} capo={capo} pitches={pitches} leftHanded={leftHanded}
          selection={selection} matchKeys={marks} onSelect={press} />
      </details>
    </section>
  </>;
}

function NoteInstrument({ instrument, locale, siteRoot, session }: {
  instrument: ExtraInstrument; locale: Locale; siteRoot: string; session: Session;
}) {
  const copy = text[locale];
  const [register, setRegister] = useState(instrument === 'violin' ? 0 : 6);
  const pitches = notePads(instrument, register);
  const low = pitches.find(Boolean);
  const high = [...pitches].reverse().find(Boolean);
  const range = low && high ? `${formatPitch(low)}–${formatPitch(high)}` : '';
  function play(pitch: SpelledPitch) {
    session.strike([{ pitch, key: formatPitch(pitch) }]);
  }
  usePlayerKeys(key => {
    if (key === 'escape') { session.stop(); return true; }
    const pitch = pitches[playKeys.indexOf(key)];
    if (!pitch) return false;
    play(pitch);
    return true;
  });

  function demo() {
    session.stop();
    if (instrument === 'violin') setRegister(3);
    else setRegister(6);
    session.strike([84, 86, 88, 86, 84].map((midi, index) => {
      const pitch = midiPitch(midi);
      return { pitch, key: formatPitch(pitch), offset: index * .29, level: .68 };
    }));
  }

  return <>
    <div className="virtual-deck">
      <InstrumentStage instrument={instrument} locale={locale} siteRoot={siteRoot} session={session} detail={range} onStart={() => { session.stop(); if (low) play(low); }} />
      <section className="virtual-controls virtual-register">
        <header><h2>{instrument === 'violin' ? copy.violinString : copy.register}</h2>
          <p>{instrument === 'violin' ? copy.bowHint : copy.noteHint}</p></header>
        <div className="virtual-shapes" role="group" aria-label={instrument === 'violin' ? copy.violinString : copy.register}>
          {(instrument === 'violin' ? violinTuning.map((_, index) => index) : malletOctaves(instrument)).map(item =>
            <button type="button" key={item} aria-pressed={item === register} onClick={() => { session.stop(); setRegister(item); }}>
              {instrument === 'violin' ? formatPitch(violinTuning[item]) : item}
            </button>)}
        </div>
        <div className="virtual-transport">
          <button type="button" className="virtual-primary" onClick={demo}><Icon path={mdiPlay} size={.85} />{copy.demo}</button>
          <button type="button" onClick={session.stop}><Icon path={mdiStop} size={.8} />{copy.stop}</button>
        </div>
      </section>
    </div>
    <section className="virtual-neck virtual-pad-section" data-instrument={instrument} aria-label={copy.pads}>
      <header><div><h2>{copy.pads}</h2><p>{copy.noteHint}</p></div></header>
      <div className="virtual-pads" role="group" aria-label={copy.pads}>
        {pitches.map((pitch, index) => {
          const label = pitch ? formatPitch(pitch) : '—';
          return <button key={index} type="button" disabled={!pitch} data-sounding={session.active.has(label)}
            data-accidental={Boolean(pitch?.accidental)} aria-label={`${copy.strike} · ${label}`}
            onPointerDown={event => { if (pitch && event.button === 0) play(pitch); }}
            onPointerUp={session.resume}
            onClick={event => { session.resume(); if (pitch && event.detail === 0) play(pitch); }}>
            <kbd>{playKeys[index].toUpperCase()}</kbd><span>{label}</span>
          </button>;
        })}
      </div>
    </section>
  </>;
}

function instrumentFromAddress(): VirtualInstrument {
  const name = new URLSearchParams(window.location.search).get('instrument');
  return virtualInstrumentIds.find(id => id === name) ?? 'acoustic';
}

export default function VirtualInstruments({ locale, title, siteRoot }: { locale: Locale; title: string; siteRoot: string }) {
  const copy = text[locale];
  const [instrument, setInstrument] = useState(instrumentFromAddress);
  const [volume, setVolume] = useState(.8);
  const [active, setActive] = useState<ReadonlySet<string>>(new Set());
  const [last, setLast] = useState<Played | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(false);
  const player = useMemo(() => createInstrumentPlayer(siteRoot), [siteRoot]);
  const hits = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const epoch = useRef(0);

  function stop() {
    epoch.current++;
    player.stop();
    for (const timer of hits.current.values()) clearTimeout(timer);
    hits.current.clear();
    setActive(new Set());
    setLast(null);
  }

  useEffect(() => {
    window.addEventListener('pagehide', stop);
    return () => {
      window.removeEventListener('pagehide', stop);
      for (const timer of hits.current.values()) clearTimeout(timer);
      hits.current.clear();
      player.dispose();
    };
  }, [player]);

  function strike(voices: readonly Played[], playback: PlaybackInstrument = instrument) {
    const token = epoch.current;
    setError(false);
    void player.play(playback, voices, note => {
      setLast(note);
      setReady(true);
      setActive(current => new Set([...current, note.key]));
      clearTimeout(hits.current.get(note.key));
      hits.current.set(note.key, setTimeout(() => {
        hits.current.delete(note.key);
        setActive(current => new Set([...current].filter(item => item !== note.key)));
      }, instrument === 'violin' ? 900 : 450));
    }).catch(() => { if (token === epoch.current) setError(true); });
  }

  const session = { strike, prepare: player.prepare, stop, resume: player.resume, last, active, ready };
  return <main className="site-width virtual-tools" id="main-content" tabIndex={-1}>
    <header className="virtual-heading">
      <div><h1>{title}</h1><p>{copy.lead}</p></div>
      <label className="virtual-volume" title={copy.volume}><Icon path={mdiVolumeMedium} size={.93} />
        <input type="range" min={0} max={1} step={.01} value={volume} aria-label={copy.volume} onChange={event => {
          const next = event.target.valueAsNumber;
          setVolume(next); player.setVolume(next);
        }} /></label>
    </header>
    <div className="virtual-tabs" role="group" aria-label={copy.selector}>
      {virtualInstrumentIds.map(id => <button key={id} type="button" aria-pressed={id === instrument} onClick={() => {
        if (id === instrument) return;
        stop();
        setLast(null);
        setError(false);
        setInstrument(id);
        const address = new URL(window.location.href);
        address.searchParams.set('instrument', id);
        window.history.replaceState(window.history.state, '', address);
      }}>{copy.instruments[id]}</button>)}
    </div>
    {isFretted(instrument)
      ? <FrettedInstrument key={instrument} instrument={instrument} session={session} locale={locale} siteRoot={siteRoot} />
      : <NoteInstrument key={instrument} instrument={instrument} session={session} locale={locale} siteRoot={siteRoot} />}
    {error && <p className="virtual-error" role="alert">{copy.error}</p>}
    <footer className="virtual-footer">
      <details><summary>{copy.keyboard}</summary><p>{isFretted(instrument) ? copy.numberKeys : copy.noteKeys}</p></details>
      <a href={`${siteRoot}licenses/virtual-instruments.html`}>{copy.credits}</a>
    </footer>
  </main>;
}
