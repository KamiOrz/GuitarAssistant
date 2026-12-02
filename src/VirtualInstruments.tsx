import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { mdiArrowDown, mdiArrowUp, mdiMusicNote, mdiPlay, mdiStop, mdiVolumeMedium } from '@mdi/js';
import { Icon } from '@mdi/react';
import { FretboardGrid, fretName, stringName } from './FretboardGrid';
import type { Locale } from './locale';
import { instrumentLabels } from './siteCopy';
import { fretboardNotes, instruments, positionKey, tuningsFor, type Instrument, type StringPosition, type TuningId } from './music/fretboard';
import { createInstrumentPlayer, type InstrumentVoice } from './music/instrument-player';
import { formatPitch, type SpelledPitch } from './music/pitch';
import { defaultTuning, instrumentShape, isFretted, malletOctaves, midiPitch, notePads, playKeys, shapeNames, stringVoices, sweptStrings, violinTuning, virtualFrets, virtualInstrumentIds, type ExtraInstrument, type VirtualInstrument } from './music/virtual-instruments';
import './virtual-instruments.css';

type Played = InstrumentVoice & { position?: StringPosition };
type Session = {
  strike: (voices: readonly Played[]) => void;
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
    selector: 'Choose instrument', fretboard: 'Playable fretboard', strings: 'Play the strings', strike: 'Play', mute: 'Muted',
    strumHint: 'Drag through the strings or tap one to pluck it.',
    noteHint: 'Press a pad to play. The letters above the notes are keyboard shortcuts.',
    bowHint: 'Choose a string, then play an open note or a higher position.',
    down: 'Downstroke', up: 'Upstroke', arpeggio: 'Arpeggio', shape: 'Chord shapes', open: 'Open', custom: 'Custom',
    fretHelp: 'Tap a fret to sound it and set that string for your next strum.',
    tuning: 'Tuning', capo: 'Capo', noCapo: 'None', range: 'Frets', flip: 'Left-handed',
    played: 'Last note', none: '—', wake: 'Tap to start sound', demo: 'Play demo', stop: 'Stop sound', volume: 'Volume',
    keyboard: 'Keyboard shortcuts', numberKeys: '1–6 play strings. Q–O selects the labeled chord shapes. J/K strum. L arpeggiates. Esc stops.',
    noteKeys: 'A W S E D F T G Y H U J K play semitones. Esc stops.',
    register: 'Octave', violinString: 'Bow string', pads: 'Playable notes', error: 'Audio could not load. Try playing again.',
    credits: 'Photo and audio credits', fretUnit: 'frets',
  },
  'zh-CN': {
    lead: '扫个和弦，弹一段旋律，或换件乐器听同一组音。',
    instruments: instrumentLabels['zh-CN'],
    sounds: { acoustic: '钢弦木吉他', electric: '电吉他清音', ukulele: 'Tenor 尤克里里', bass: '四弦电贝斯', violin: '弓弦录音', glockenspiel: '金属音条', xylophone: '木制音条' },
    tunings: { standard: '标准调弦', dropD: 'Drop D', highG: '高 G', lowG: '低 G', bassStandard: '标准调弦' },
    selector: '选择乐器', fretboard: '演奏指板', strings: '琴弦演奏区', strike: '弹奏', mute: '闷弦',
    strumHint: '滑过几根弦可以扫弦，也可以单点拨弦。',
    noteHint: '点按音垫演奏。音名上方是相应的电脑按键。',
    bowHint: '先选一根弦，再拉空弦或更高的位置。',
    down: '下扫', up: '上扫', arpeggio: '分解', shape: '和弦指法', open: '空弦', custom: '自定义',
    fretHelp: '点弦品会发声，并保留这个位置供下一次拨弦。',
    tuning: '调弦', capo: '变调夹', noCapo: '不夹', range: '品位', flip: '左手指板',
    played: '刚弹的音', none: '—', wake: '点一下开始弹', demo: '试听示范', stop: '止音', volume: '音量',
    keyboard: '键盘快捷键', numberKeys: '数字 1–6 拨对应弦，Q 到 O 选对应指法，J／K 扫弦，L 分解，Esc 止音。',
    noteKeys: 'A W S E D F T G Y H U J K 依次弹半音，Esc 止音。',
    register: '八度', violinString: '选弦', pads: '音符演奏区', error: '音频未能加载，可重试播放。',
    credits: '图片与录音来源', fretUnit: '品',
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
  const maxFret = virtualFrets[instrument];
  const [tuningId, setTuningId] = useState(defaultTuning(instrument));
  const [capo, setCapo] = useState(0);
  const [firstFret, setFirstFret] = useState(0);
  const [leftHanded, setLeftHanded] = useState(false);
  const [chosen, setChosen] = useState('open');
  const [frets, setFrets] = useState(() => instrumentShape(instrument, 'open', tuningId, 0));
  const pointers = useRef(new Map<number, number>());
  const tuning = tuningsFor(instrument)[tuningId]!;
  const strings = tuning.map((_, index) => tuning.length - index);
  const pitches = useMemo(() => new Map(fretboardNotes(tuning, maxFret, capo).map(note => [positionKey(note), note.pitch])), [tuning, maxFret, capo]);
  const values = new Map(stringVoices(tuning, frets, strings, capo).map(note => [note.string, note]));
  const marks = new Set([...values.values()].map(positionKey));
  const pages = maxFret > 20 ? [0, 6, 12, 16] : [0, 6, 12];
  const shapes = shapeNames(instrument);
  const shapeKeys = 'qwertyuio';
  const radioShape = (name: string) => name === 'open' ? copy.open : name;
  const lastFret = Math.min(maxFret, firstFret + 8);

  function selectShape(next: string, nextTuning = tuningId, nextCapo = capo) {
    const shape = instrumentShape(instrument, next, nextTuning, nextCapo);
    session.stop();
    setChosen(next);
    setFrets(shape);
    setFirstFret(nextCapo >= 10 ? 12 : nextCapo > 5 ? 6 : 0);
  }

  function playStrings(order: readonly number[], gap = .016) {
    const notes = stringVoices(tuning, frets, order, capo);
    const level = notes.length > 1 && gap < .04 ? .47 : .67;
    session.strike(notes.map((note, index) => ({ pitch: note.pitch, position: note, key: String(note.string), offset: index * gap, level })));
  }

  function press(position: StringPosition, pitch: SpelledPitch) {
    setChosen('custom');
    setFrets(current => current.map((fret, index) => index === tuning.length - position.string ? position.fret : fret));
    session.strike([{ key: String(position.string), position, pitch }]);
  }

  function playDemo() {
    session.stop();
    const sequence = instrument === 'bass' || instrument === 'ukulele'
      ? [[4, 0], [4, 2], [3, 0], [3, 2], [2, 0], [3, 2], [4, 0]] : [[6, 0], [5, 2], [4, 2], [3, 0], [2, 0], [3, 0], [6, 0]];
    session.strike(sequence.flatMap(([string, fret], index) => {
      const position = { string, fret: fret + capo };
      const pitch = pitches.get(positionKey(position));
      return pitch ? [{ key: String(string), pitch, position, offset: index * .235 }] : [];
    }));
  }

  usePlayerKeys(key => {
    if (key === 'escape') { session.stop(); return true; }
    if (key === 'j') { playStrings(strings); return true; }
    if (key === 'k') { playStrings([...strings].reverse()); return true; }
    if (key === 'l') { playStrings(strings, .115); return true; }
    const shape = instrument === 'bass' ? undefined : shapes[shapeKeys.indexOf(key)];
    if (shape) { selectShape(shape); return true; }
    if (/^[1-6]$/.test(key) && Number(key) <= tuning.length) { playStrings([Number(key)]); return true; }
    return false;
  });

  function crossStrings(event: PointerEvent<HTMLDivElement>, start: boolean) {
    const track = event.currentTarget;
    if (start) {
      if (event.button !== 0) return;
      track.setPointerCapture(event.pointerId);
    } else if (!pointers.current.has(event.pointerId)) return;
    const bounds = track.getBoundingClientRect();
    const index = Math.min(strings.length - 1, Math.max(0, Math.floor((event.clientY - bounds.top) / bounds.height * strings.length)));
    const string = strings[index];
    const crossed = sweptStrings(start ? null : pointers.current.get(event.pointerId)!, string);
    pointers.current.set(event.pointerId, string);
    if (crossed.length) playStrings(crossed, .011);
  }

  const shownSelection = session.last?.position ?? null;
  return <>
    <div className="virtual-deck">
      <InstrumentStage instrument={instrument} locale={locale} siteRoot={siteRoot} session={session}
        detail={`${copy.tunings[tuningId]} · ${maxFret} ${copy.fretUnit}`} onStart={() => {
          session.stop();
          const first = values.keys().next().value;
          if (first !== undefined) playStrings([first]);
        }}>
        <div className="virtual-strings" role="group" aria-label={copy.strings}
          onPointerDown={event => crossStrings(event, true)} onPointerMove={event => crossStrings(event, false)}
          onLostPointerCapture={event => pointers.current.delete(event.pointerId)}
          onPointerUp={event => { pointers.current.delete(event.pointerId); session.resume(); }}
          onClick={session.resume}
          onPointerCancel={event => pointers.current.delete(event.pointerId)}>
          {strings.map(string => {
            const note = values.get(string);
            return <button type="button" key={string} className="virtual-string" data-sounding={session.active.has(String(string))}
              data-muted={!note} aria-label={`${copy.strike} · ${stringName(string, locale)} · ${note ? formatPitch(note.pitch) : copy.mute}`}
              title={note ? fretName(note.fret, capo, locale) : copy.mute}
              onClick={event => { if (event.detail === 0) playStrings([string]); }}>
              <span className="virtual-string-number">{string}</span><b>{note ? formatPitch(note.pitch) : '×'}</b><i aria-hidden="true" />
            </button>;
          })}
        </div>
      </InstrumentStage>
      <section className="virtual-controls" aria-label={copy.strings}>
        <header><h2>{copy.strings}</h2><p>{copy.strumHint}</p></header>
        {instrument !== 'bass' && <div className="virtual-shapes" aria-label={copy.shape} role="group">
          {shapes.map((name, index) => <button key={name} type="button" aria-pressed={chosen === name} aria-keyshortcuts={shapeKeys[index].toUpperCase()} onClick={() => selectShape(name)}>{radioShape(name)}<kbd aria-hidden="true">{shapeKeys[index].toUpperCase()}</kbd></button>)}
          {chosen === 'custom' && <span className="virtual-custom">{copy.custom}</span>}
        </div>}
        <div className="virtual-strokes">
          <button type="button" onClick={() => playStrings(strings)}><Icon path={mdiArrowDown} size={.8} />{copy.down}<kbd>J</kbd></button>
          <button type="button" onClick={() => playStrings([...strings].reverse())}><Icon path={mdiArrowUp} size={.8} />{copy.up}<kbd>K</kbd></button>
          <button type="button" onClick={() => playStrings(strings, .115)}><Icon path={mdiMusicNote} size={.8} />{copy.arpeggio}<kbd>L</kbd></button>
        </div>
        <div className="virtual-transport">
          <button type="button" className="virtual-primary" onClick={playDemo}><Icon path={mdiPlay} size={.85} />{copy.demo}</button>
          <button type="button" onClick={session.stop}><Icon path={mdiStop} size={.8} />{copy.stop}</button>
        </div>
      </section>
    </div>
    <section className="virtual-neck" aria-label={copy.fretboard}>
      <header>
        <div><h2>{copy.fretboard}</h2><p>{copy.fretHelp}</p></div>
        <div className="virtual-settings">
          <label>{copy.tuning}<select value={tuningId} onChange={event => {
            const next = event.target.value as TuningId;
            setTuningId(next);
            selectShape(chosen === 'custom' ? 'open' : chosen, next);
          }}>
            {(Object.keys(tuningsFor(instrument)) as TuningId[]).map(option => <option key={option} value={option}>{copy.tunings[option]}</option>)}
          </select></label>
          {instruments[instrument].supportsCapo && <label>{copy.capo}<select value={capo} onChange={event => {
            const next = Number(event.target.value);
            setCapo(next);
            selectShape(chosen === 'custom' ? 'open' : chosen, tuningId, next);
          }}><option value={0}>{copy.noCapo}</option>{Array.from({ length: 12 }, (_, index) => index + 1).map(fret => <option key={fret} value={fret}>{fret}</option>)}</select></label>}
          <label>{copy.range}<select value={firstFret} onChange={event => setFirstFret(Number(event.target.value))}>
            {pages.map(first => <option key={first} value={first} disabled={first + 8 < capo}>{first}–{Math.min(maxFret, first + 8)}</option>)}
          </select></label>
          <label className="virtual-check"><input type="checkbox" checked={leftHanded} onChange={event => setLeftHanded(event.target.checked)} />{copy.flip}</label>
        </div>
      </header>
      <FretboardGrid locale={locale} title={copy.fretboard} instrument={instrument} fretCount={maxFret}
        stringCount={tuning.length} firstFret={firstFret} lastFret={lastFret} capo={capo} pitches={pitches} leftHanded={leftHanded}
        selection={shownSelection} matchKeys={marks} onSelect={press} />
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

  function strike(voices: readonly Played[]) {
    const token = epoch.current;
    setError(false);
    void player.play(instrument, voices, note => {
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

  const session = { strike, stop, resume: player.resume, last, active, ready };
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
