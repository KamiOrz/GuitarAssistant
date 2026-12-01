import { useEffect, useMemo, useState } from 'react';
import { FretboardGrid, fretName, stringName, type FretboardMark } from './FretboardGrid';
import { scaleNames } from './ScalePatterns';
import type { Locale } from './locale';
import { parseChordSymbol } from './music/chord-symbol';
import { fretboardNotes, instruments, positionKey, type StringPosition } from './music/fretboard';
import { standardTuning } from './music/guitar';
import { createJamAudio, type JamPosition, type JamTrackName } from './music/jam-audio';
import { jamFrame, jamGrooves, jamProgressions, jamStyles, parseJamChords, randomJam, type Drum, type DrumGrid, type JamBass, type JamGuitar, type JamLocks, type JamSelection } from './music/jam-track';
import { keys, tonicName } from './music/key-signatures';
import { createNotePlayer } from './music/note-player';
import { formatPitch, noteName, pitchClass, type SpelledPitch } from './music/pitch';
import { createScale, scaleIds, scalePositions } from './music/scales';
import './jam-track.css';

const copy = {
  en: {
    arrangement: 'Arrangement', startingKey: 'Starting key', style: 'Groove', progression: 'Progression', scale: 'Lead scale', lock: 'Lock',
    roll: 'Randomize', tempo: 'Tempo', shift: 'Change key every', bars: 'bars', off: 'Off', difficulty: 'Difficulty', warmup: 'Warm-up',
    steady: 'Steady', challenge: 'Challenge', custom: 'Custom chords', customTip: 'Optional · e.g. Am F C G', invalid: 'Enter up to 16 valid chord symbols.',
    current: 'Current chord', next: 'Next chord', key: 'Playing key', newKey: 'Next key', bar: 'Bar', beat: 'Beat',
    play: 'Play backing', stop: 'Stop', loading: 'Loading samples', replay: 'Restart', ready: 'Ready',
    targets: 'Target notes', chord: 'Open chord voicings', scaleLink: 'Open scale patterns', board: 'Improvisation fretboard',
    drumGrid: 'Drum pattern', reset: 'Reset drums', guitar: 'Guitar pattern', bass: 'Bass line', mixer: 'Tracks', audible: 'Play',
    styles: { pop: 'Pop', rock: 'Rock', blues: 'Blues', jazz: 'Jazz' },
    progressions: { pop: 'I–V–vi–IV', minor: 'i–VI–III–VII', blues: '12-bar blues', jazz: 'ii–V–I' },
    instruments: { kick: 'Kick', snare: 'Snare', hat: 'Hi-hat', guitar: 'Guitar', bass: 'Bass' },
    guitars: { strum: 'Strumming', arp: 'Arpeggio' }, basses: { root: 'Root notes', fifth: 'Root and fifth', walk: 'Walking line' },
    audioError: 'Could not start the backing audio. Try again.',
  },
  'zh-CN': {
    arrangement: '伴奏配置', startingKey: '起始调性', style: '风格', progression: '和弦进行', scale: '即兴音阶', lock: '锁定',
    roll: '随机重抽', tempo: '速度', shift: '自动换调间隔', bars: '小节', off: '关闭', difficulty: '难度', warmup: '热身',
    steady: '常规', challenge: '挑战', custom: '自选和弦', customTip: '可选，例如 Am F C G', invalid: '请输入最多 16 个有效和弦符号。',
    current: '当前和弦', next: '下一和弦', key: '当前调', newKey: '下一调', bar: '小节', beat: '拍',
    play: '播放伴奏', stop: '停止', loading: '正在加载音色', replay: '重新开始', ready: '就绪',
    targets: '和弦目标音', chord: '打开和弦指法', scaleLink: '打开音阶指型', board: '即兴指板',
    drumGrid: '鼓点编辑', reset: '恢复风格鼓点', guitar: '吉他节奏', bass: '贝斯走向', mixer: '音轨', audible: '启用',
    styles: { pop: '流行', rock: '摇滚', blues: '布鲁斯', jazz: '爵士' },
    progressions: { pop: 'I–V–vi–IV', minor: 'i–VI–III–VII', blues: '十二小节布鲁斯', jazz: '二五一' },
    instruments: { kick: '底鼓', snare: '军鼓', hat: '踩镲', guitar: '吉他', bass: '贝斯' },
    guitars: { strum: '扫弦', arp: '分解' }, basses: { root: '只弹根音', fifth: '根音和五度', walk: '行走低音' },
    audioError: '伴奏音频启动失败，请重试。',
  },
} as const;

const drums = ['kick', 'snare', 'hat'] as const;
const tracks = [...drums, 'guitar', 'bass'] as const;
const fretCount = instruments.acoustic.defaultFretCount;
const positions = fretboardNotes(standardTuning, fretCount, 0);
const pitchMap = new Map(positions.map((note) => [positionKey(note), note.pitch]));
const steps = Array.from({ length: 16 }, (_, index) => index);
type Difficulty = 'warmup' | 'steady' | 'challenge';

export function JamTrack({ locale, title, siteRoot, href }: {
  locale: Locale; title: string; siteRoot: string; href: (target: string) => string;
}) {
  const c = copy[locale];
  const [entry] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const text = params.get('progression') ?? '';
    const chords = text.length <= 220 ? parseJamChords(text) : null;
    const key = Number(params.get('key'));
    return {
      text: chords?.length ? text : '',
      key: chords?.length && Number.isInteger(key) && Math.abs(key) <= 7 ? key : 0,
      major: Boolean(chords?.length && params.get('mode') === 'major'),
    };
  });
  const [selection, setSelection] = useState<JamSelection>({
    key: entry.key, style: 'pop', progression: entry.major ? 'pop' : 'minor',
    scale: entry.major ? 'majorPentatonic' : 'minorPentatonic',
  });
  const [locks, setLocks] = useState<JamLocks>({});
  const [every, setEvery] = useState(0);
  const [bpm, setBpm] = useState(88);
  const [difficulty, setDifficulty] = useState<Difficulty>('steady');
  const [customText, setCustomText] = useState(entry.text);
  const [grid, setGrid] = useState<DrumGrid>(jamGrooves.pop.drums);
  const [guitar, setGuitar] = useState<JamGuitar>('strum');
  const [bass, setBass] = useState<JamBass>('fifth');
  const [enabled, setEnabled] = useState<ReadonlySet<JamTrackName>>(() => new Set(tracks));
  const [position, setPosition] = useState<JamPosition | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [selectedFret, setSelectedFret] = useState<(StringPosition & { pitch: SpelledPitch }) | null>(null);
  const [audio] = useState(() => createJamAudio(siteRoot, setPosition));
  const [player] = useState(() => createNotePlayer(siteRoot));
  const custom = useMemo(() => parseJamChords(customText), [customText]);
  const plan = { ...selection, custom: custom ?? [], every: locks.key ? 0 : every, bpm, drums: grid, guitar, bass };
  const bar = position?.bar ?? 0;
  const now = jamFrame(plan, bar);
  const next = jamFrame(plan, bar + 1);
  const mode = selection.progression === 'minor' ? 'minor' : 'major';
  const tonic = tonicName(now.key, mode);
  const chord = parseChordSymbol(now.symbol)!;
  const pitchClasses = new Set(chord.tones.map(({ pitch }) => pitchClass(pitch)));
  const scale = useMemo(() => createScale(tonic, selection.scale), [tonic, selection.scale]);
  const marks = new Map<string, FretboardMark>();
  if (difficulty !== 'warmup') {
    for (const note of scalePositions(scale, 12)) {
      marks.set(positionKey(note), { label: noteName(note.pitch), tonic: note.degree === '1', region: 'adjacent' });
    }
  }
  for (const note of positions) {
    if (note.fret <= 12 && pitchClasses.has(pitchClass(note.pitch))) {
      marks.set(positionKey(note), { label: noteName(chord.tones.find(({ pitch }) => pitchClass(pitch) === pitchClass(note.pitch))!.pitch),
        tonic: pitchClass(chord.root) === pitchClass(note.pitch), region: 'current' });
    }
  }

  useEffect(() => () => { audio.dispose(); player.dispose(); }, [audio, player]);
  useEffect(() => audio.mix(enabled), [audio, enabled]);

  function stop() {
    audio.stop();
    player.stop();
    setPlaying(false);
    setLoading(false);
    setError(false);
    setSelectedFret(null);
  }

  function edit(change: () => void) { stop(); change(); }

  function patch(values: Partial<JamSelection>) {
    edit(() => {
      setSelection({ ...selection, ...values });
      if (values.style && values.style !== selection.style) setGrid(jamGrooves[values.style].drums);
    });
  }

  function randomize() {
    edit(() => {
      const result = randomJam(selection, { ...locks, progression: locks.progression || !!customText.trim() });
      setSelection(result);
      if (!locks.style) setGrid(jamGrooves[result.style].drums);
    });
  }

  async function play() {
    stop();
    if (!custom) return;
    setLoading(true);
    try {
      if (await audio.start(plan)) {
        setLoading(false);
        setPlaying(true);
      }
    } catch {
      setLoading(false);
      setError(true);
    }
  }

  function toggleTrack(track: JamTrackName) {
    const updated = new Set(enabled);
    if (updated.has(track)) updated.delete(track);
    else updated.add(track);
    setEnabled(updated);
  }

  function toggleStep(track: Drum, step: number) {
    edit(() => setGrid({ ...grid, [track]: grid[track].includes(step) ? grid[track].filter((value) => value !== step) : [...grid[track], step] }));
  }

  function lock(field: keyof JamSelection, label: string) {
    return <label className="jam-lock"><input type="checkbox" aria-label={`${c.lock} ${label}`} checked={!!locks[field]}
      onChange={(event) => { if (field === 'key' && every) stop(); setLocks({ ...locks, [field]: event.target.checked }); }} />{c.lock}</label>;
  }

  return <main id="main-content" className="site-width jam-page" tabIndex={-1}>
    <h1>{title}</h1>
    <section className="jam-panel jam-stage" aria-label={c.arrangement}>
      <div className="jam-top">
        <div className="jam-readout"><small>{c.key} · {tonic}</small><strong>{bpm} <span>BPM</span></strong>
          <small>{loading ? c.loading : position ? `${c.bar} ${bar + 1} · ${c.beat} ${Math.floor(position.step / 4) + 1}` : c.ready}</small>
        </div>
        <ol className="jam-beats" aria-label={c.beat}>{[0, 1, 2, 3].map((beat) => <li key={beat}
          data-active={position !== null && Math.floor(position.step / 4) === beat}>{beat + 1}</li>)}</ol>
        <div className="jam-actions">
          <button className="jam-play" type="button" disabled={!custom} onClick={() => playing || loading ? stop() : void play()}>
            {playing || loading ? '■ ' + c.stop : '▶ ' + c.play}
          </button>
          {playing && <button type="button" onClick={() => void play()}>{c.replay}</button>}
        </div>
      </div>
      <div className="jam-chords">
        <div className="jam-chord jam-current"><small>{c.current}</small><strong>{now.symbol}</strong></div>
        <div className="jam-chord"><small>{c.next}</small><strong>{next.symbol}</strong>
          {now.key !== next.key && <span>{c.newKey} · {tonicName(next.key, mode)}</span>}</div>
      </div>
      <div className="jam-bar" role="progressbar" aria-label={c.bar} aria-valuemin={0} aria-valuemax={16} aria-valuenow={position ? position.step + 1 : 0}>
        <span style={{ width: `${position ? (position.step + 1) * 6.25 : 0}%` }} /></div>
      {error && <p role="alert">{c.audioError}</p>}
    </section>

    <section className="jam-panel" aria-label={c.board}>
      <div className="jam-top jam-targets"><div><small>{c.targets}</small><strong>{chord.tones.map(({ pitch }) => noteName(pitch)).join(' · ')}</strong></div>
        <div className="jam-actions">
          <a href={href(`chords/?${new URLSearchParams({ chord: now.symbol })}`)}>{c.chord} ↗</a>
          <a href={href(`scales/?${new URLSearchParams({ root: tonic, type: selection.scale })}`)}>{c.scaleLink} ↗</a>
        </div>
      </div>
      <div className="jam-neck">
        <FretboardGrid locale={locale} title={c.board} instrument="acoustic" fretCount={fretCount} lastFret={12}
          stringCount={6} capo={0} pitches={pitchMap} marks={marks} selection={selectedFret}
          onSelect={(point, pitch) => {
            setSelectedFret({ ...point, pitch });
            void player.play(pitch, 'acoustic').catch(() => setError(true));
          }} />
      </div>
      {selectedFret && <p>{formatPitch(selectedFret.pitch)} · {stringName(selectedFret.string, locale)} · {fretName(selectedFret.fret, 0, locale)}</p>}
    </section>

    <section className="jam-panel" aria-label={c.arrangement}>
      <div className="jam-top"><h2>{c.arrangement}</h2><button type="button" onClick={randomize}>{c.roll}</button></div>
      <div className="jam-fields">
        <div><label>{c.startingKey}<select value={selection.key} onChange={(event) => patch({ key: Number(event.target.value) })}>
          {keys.map((key) => <option key={key.fifths} value={key.fifths}>{tonicName(key, mode)}</option>)}
        </select></label>{lock('key', c.startingKey)}</div>
        <div><label>{c.style}<select value={selection.style} onChange={(event) => patch({ style: event.target.value as JamSelection['style'] })}>
          {jamStyles.map((value) => <option key={value} value={value}>{c.styles[value]}</option>)}
        </select></label>{lock('style', c.style)}</div>
        <div><label>{c.progression}<select value={selection.progression} onChange={(event) => patch({ progression: event.target.value as JamSelection['progression'] })}>
          {jamProgressions.map((value) => <option key={value} value={value}>{c.progressions[value]}</option>)}
        </select></label>{lock('progression', c.progression)}</div>
        <div><label>{c.scale}<select value={selection.scale} onChange={(event) => patch({ scale: event.target.value as JamSelection['scale'] })}>
          {scaleIds.map((value) => <option key={value} value={value}>{scaleNames[locale][value]}</option>)}
        </select></label>{lock('scale', c.scale)}</div>
        <label>{c.tempo}<input type="range" min={40} max={200} value={bpm} onChange={(event) => edit(() => setBpm(Number(event.target.value)))} /></label>
        <label>{c.shift}<select value={every} disabled={!!locks.key} onChange={(event) => edit(() => setEvery(Number(event.target.value)))}>
          <option value={0}>{c.off}</option>{[2, 4, 8, 12, 16].map((number) => <option key={number} value={number}>{number} {c.bars}</option>)}
        </select></label>
        <label>{c.difficulty}<select value={difficulty} onChange={(event) => edit(() => {
          const level = event.target.value as Difficulty; setDifficulty(level); setBpm({ warmup: 65, steady: 88, challenge: 125 }[level]);
        })}>{(['warmup', 'steady', 'challenge'] as const).map((value) => <option key={value} value={value}>{c[value]}</option>)}</select></label>
        <label className="jam-custom">{c.custom}<input maxLength={220} value={customText} aria-invalid={!custom} placeholder={c.customTip}
          onChange={(event) => { const value = event.target.value; edit(() => setCustomText(value)); }} /></label>
      </div>
      {!custom && <p role="status">{c.invalid}</p>}
    </section>

    <section className="jam-panel" aria-label={c.drumGrid}>
      <div className="jam-top"><h2>{c.drumGrid}</h2><button type="button" onClick={() => edit(() => setGrid(jamGrooves[selection.style].drums))}>{c.reset}</button></div>
      <div className="jam-drum-scroll">
        <div className="jam-drums"><span />{steps.map((step) => <small key={step}>{step % 4 === 0 ? step / 4 + 1 : '·'}</small>)}
          {drums.map((drum) => <div className="jam-drum-row" key={drum}><span>{c.instruments[drum]}</span>
            {steps.map((step) => <button type="button" key={step} data-current={position?.step === step} aria-pressed={grid[drum].includes(step)}
              aria-label={`${c.instruments[drum]} · ${step + 1}`} onClick={() => toggleStep(drum, step)}>{grid[drum].includes(step) ? '●' : '·'}</button>)}
          </div>)}
        </div>
      </div>
      <div className="jam-fields">
        <label>{c.guitar}<select value={guitar} onChange={(event) => edit(() => setGuitar(event.target.value as JamGuitar))}>
          {(['strum', 'arp'] as const).map((value) => <option key={value} value={value}>{c.guitars[value]}</option>)}</select></label>
        <label>{c.bass}<select value={bass} onChange={(event) => edit(() => setBass(event.target.value as JamBass))}>
          {(['root', 'fifth', 'walk'] as const).map((value) => <option key={value} value={value}>{c.basses[value]}</option>)}</select></label>
      </div>
      <div className="jam-actions" role="group" aria-label={c.mixer}>
        {tracks.map((track) => <label key={track}><input type="checkbox" checked={enabled.has(track)}
          aria-label={`${c.audible} ${c.instruments[track]}`} onChange={() => toggleTrack(track)} />{c.instruments[track]}</label>)}
      </div>
    </section>
  </main>;
}
