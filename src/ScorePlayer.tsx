import { useEffect, useRef, useState } from 'react';
import { AlphaTabApi, PlayerMode, ScrollMode, StaveProfile, synth, type model } from '@coderline/alphatab';
import type { Locale } from './locale';
import { pitchFromMidi } from './music/note-reference';
import { formatPitch } from './music/pitch';
import { encodeScoreProject, loadOriginalScore, loadScoreProject, maxScoreBytes, scoreBarAt, scoreBarRange, scoreFileTypes, scoreProjectExtension } from './music/score-project';
import './score-player.css';

const labels = {
  en: {
    open: 'Open local score', demo: 'Open original demo', download: 'Download project', formats: 'MusicXML, Guitar Pro or Guitar Assistant project',
    local: 'Drag a score here or choose a local file.', source: 'Original demo · Guitar Assistant · MIT', loaded: 'Local file', loading: 'Opening the score…',
    play: 'Play', pause: 'Pause', stop: 'Stop', speed: 'Speed', loop: 'Loop selection', countIn: 'Count-in', click: 'Metronome',
    first: 'Start bar', last: 'End bar', position: 'Go to bar', bar: 'Bar', bars: 'bars', tempo: 'Original tempo', meter: 'Time signature',
    tracks: 'Tracks', view: 'Score track', all: 'All tracks', mute: 'Mute', solo: 'Solo', show: 'Notation', both: 'Staff and TAB', staff: 'Staff', tab: 'TAB',
    tuning: 'Sounding open strings', score: 'Score view', noTitle: 'Untitled score', notReady: 'Preparing playback…',
    invalid: 'This score could not be read. Try an uncompressed MusicXML, a Guitar Pro file, or a project exported here.',
    tooLarge: 'The score exceeds 20 MB.', engine: 'The score engine could not finish. Try opening the demo or reloading the page.',
    badRange: 'This section is not present in the playback order.',
  },
  'zh-CN': {
    open: '打开本地曲谱', demo: '打开原创示范', download: '下载项目文件', formats: 'MusicXML、Guitar Pro 或 Guitar Assistant 项目',
    local: '将曲谱拖到这里，或选择本地文件。', source: '原创示范 · Guitar Assistant · MIT', loaded: '本地文件', loading: '正在打开曲谱…',
    play: '播放', pause: '暂停', stop: '停止', speed: '速度', loop: '循环选区', countIn: '预备拍', click: '节拍声',
    first: '起始小节', last: '结束小节', position: '跳到小节', bar: '小节', bars: '小节', tempo: '原曲速度', meter: '拍号',
    tracks: '轨道', view: '查看轨道', all: '全部轨道', mute: '静音', solo: '独奏', show: '谱面', both: '五线谱和 TAB', staff: '五线谱', tab: 'TAB',
    tuning: '空弦实响', score: '曲谱视图', noTitle: '未命名曲谱', notReady: '正在准备播放…',
    invalid: '无法读取曲谱。请尝试未压缩的 MusicXML、Guitar Pro 或在这里导出的项目。',
    tooLarge: '曲谱超过 20 MB。', engine: '谱面引擎未能完成加载。可重新打开示范或刷新页面。',
    badRange: '该小节范围未出现在曲目的实际播放顺序中。',
  },
} as const;

const speeds = [0.5, 0.6, 0.75, 0.85, 1, 1.15, 1.25, 1.5];
type ErrorCode = 'invalid' | 'tooLarge' | 'engine' | 'badRange';
type View = 'both' | 'staff' | 'tab';
const profiles: Record<View, StaveProfile> = { both: StaveProfile.ScoreTab, staff: StaveProfile.Score, tab: StaveProfile.Tab };

export default function ScorePlayer({ locale, title, siteRoot }: { locale: Locale; title: string; siteRoot: string }) {
  const c = labels[locale];
  const host = useRef<HTMLDivElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const engine = useRef<AlphaTabApi | null>(null);
  const fileEpoch = useRef(0);
  const [score, setScore] = useState<model.Score>();
  const [file, setFile] = useState('');
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<ErrorCode>();
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [range, setRange] = useState({ first: 1, last: 1 });
  const [loop, setLoop] = useState(false);
  const [countIn, setCountIn] = useState(false);
  const [click, setClick] = useState(false);
  const [position, setPosition] = useState(1);
  const [viewTrack, setViewTrack] = useState(-1);
  const [view, setView] = useState<View>('both');
  const [mask, setMask] = useState(new Set<number>());
  const [solo, setSolo] = useState<number>();
  const [drag, setDrag] = useState(false);

  const bars = score?.masterBars.length ?? 0;
  const meter = score?.masterBars[position - 1] ?? score?.masterBars[0];
  const tracks = score?.tracks ?? [];

  useEffect(() => {
    if (!host.current || !scroll.current) return;
    let api: AlphaTabApi;
    const base = new URL(`${siteRoot}score-engine/`, window.location.href);
    try {
      api = new AlphaTabApi(host.current, {
        core: { fontDirectory: new URL('font/', base).href },
        display: { staveProfile: StaveProfile.ScoreTab, scale: 0.97 },
        player: {
          playerMode: PlayerMode.EnabledSynthesizer, soundFont: new URL('soundfont/sonivox.sf3', base).href,
          scrollMode: ScrollMode.OffScreen, scrollElement: scroll.current, enableSeekToClick: true,
          enablePlaybackRangeSelection: false, resetPlaybackRangeOnClick: false,
        },
      });
    } catch {
      setLoading(false);
      setError('engine');
      return;
    }
    engine.current = api;
    api.scoreLoaded.on((next) => {
      setScore(next);
      setRange({ first: 1, last: next.masterBars.length });
      setPosition(1);
      setViewTrack(-1);
      setMask(new Set());
      setSolo(undefined);
      setLoading(false);
    });
    api.playerReady.on(() => setReady(true));
    api.playerStateChanged.on(({ state }) => setPlaying(state === synth.PlayerState.Playing));
    api.playerPositionChanged.on(({ currentTick }) => setPosition(scoreBarAt(api.tickCache?.masterBars ?? [], currentTick)));
    api.error.on(() => { setLoading(false); setError('engine'); });
    try { api.renderScore(loadOriginalScore()); }
    catch { setLoading(false); setError('engine'); }
    return () => {
      fileEpoch.current++;
      engine.current = null;
      api.destroy();
    };
  }, [siteRoot]);

  function show(next: model.Score, name: string) {
    const api = engine.current;
    if (!api) return;
    api.stop();
    setPlaying(false);
    setReady(false);
    setView('both');
    setFile(name);
    setLoop(false);
    api.isLooping = false;
    api.playbackRange = null;
    api.settings.display.staveProfile = profiles.both;
    api.updateSettings();
    api.renderScore(next);
  }

  async function open(candidate?: File) {
    if (!candidate) return;
    const epoch = ++fileEpoch.current;
    if (candidate.size > maxScoreBytes) { setLoading(false); setError('tooLarge'); return; }
    setLoading(true);
    setError(undefined);
    try {
      const data = new Uint8Array(await candidate.arrayBuffer());
      if (epoch !== fileEpoch.current) return;
      const next = loadScoreProject(candidate.name, data);
      show(next, candidate.name);
    } catch {
      if (epoch === fileEpoch.current) setError('invalid');
    } finally {
      if (epoch === fileEpoch.current) setLoading(false);
    }
  }

  function showDemo() {
    fileEpoch.current++;
    setError(undefined);
    try { show(loadOriginalScore(), ''); }
    catch { setError('engine'); }
  }

  function download() {
    if (!score) return;
    const marker = document.createElement('a');
    const url = URL.createObjectURL(new Blob([encodeScoreProject(score)], { type: 'application/json' }));
    const name = (score.title || 'Guitar Assistant score').replace(/[\\/:*?"<>|]/gu, ' ').trim();
    marker.href = url;
    marker.download = name + scoreProjectExtension;
    marker.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function setBars(first: number, last: number, nextLoop = loop) {
    const api = engine.current;
    if (!api) return;
    const next = scoreBarRange(api.tickCache?.masterBars ?? [], first, last);
    if (!next) { setError('badRange'); return; }
    setError(undefined);
    setRange({ first, last });
    setLoop(nextLoop);
    api.stop();
    api.playbackRange = first === 1 && last === bars ? null : next;
    api.isLooping = nextLoop;
    api.tickPosition = next.startTick;
    setPosition(first);
  }

  function seek(bar: number) {
    const api = engine.current;
    if (!api) return;
    if (bar < range.first || bar > range.last) setBars(1, bars, false);
    const beat = scoreBarRange(api.tickCache?.masterBars ?? [], bar, bar);
    if (beat) {
      api.tickPosition = beat.startTick;
      setPosition(bar);
    }
  }

  function changeMute(index: number) {
    const api = engine.current;
    if (!api || !score) return;
    const active = !mask.has(index);
    if (solo === index && active) {
      api.changeTrackSolo([tracks[index]], false);
      setSolo(undefined);
    }
    api.changeTrackMute([tracks[index]], active);
    const next = new Set(mask);
    if (active) next.add(index);
    else next.delete(index);
    setMask(next);
  }

  function changeSolo(index: number) {
    const api = engine.current;
    if (!api || !score) return;
    if (solo !== undefined) api.changeTrackSolo([tracks[solo]], false);
    if (solo === index) { setSolo(undefined); return; }
    if (mask.has(index)) {
      api.changeTrackMute([tracks[index]], false);
      const next = new Set(mask);
      next.delete(index);
      setMask(next);
    }
    api.changeTrackSolo([tracks[index]], true);
    setSolo(index);
  }

  const barOptions = Array.from({ length: bars }, (_, index) => index + 1);
  function barSelect(label: string, value: number, onChange: (value: number) => void) {
    return <label>{label}<select disabled={!ready} value={value} onChange={(event) => onChange(Number(event.target.value))}>
      {barOptions.map((bar) => <option key={bar}>{bar}</option>)}</select></label>;
  }

  return <main className="site-width score-player" id="main-content" tabIndex={-1}>
    <h1>{title}</h1>
    <section className="note-panel score-import" data-drag={drag} onDragOver={(event) => { event.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)} onDrop={(event) => { event.preventDefault(); setDrag(false); void open(event.dataTransfer.files[0]); }}>
      <div><p>{c.local}</p><small>{c.formats}</small></div>
      <div className="score-controls">
        <input hidden type="file" ref={input} accept={scoreFileTypes} onChange={(event) => {
          const candidate = event.target.files?.[0];
          event.target.value = '';
          void open(candidate);
        }} />
        <button className="score-main" onClick={() => input.current?.click()}>{c.open}</button><button onClick={showDemo}>{c.demo}</button>
        <button disabled={!score || loading} onClick={download}>{c.download}</button>
      </div>
      {loading && <p role="status">{c.loading}</p>}
      {error && <p role="alert">{c[error]}</p>}
    </section>

    {score && <section className="note-panel score-workstation">
      <div className="note-head"><div><h2>{score.title || c.noTitle}</h2><small>{file ? `${c.loaded} · ${file}` : c.source}</small></div>
        <div className="score-readouts">
          <span>{c.bar} <strong>{position}/{bars}</strong></span>
          <span>{c.tempo} <strong>{score.tempo} BPM</strong></span>
          {meter && <span>{c.meter} <strong>{meter.timeSignatureNumerator}/{meter.timeSignatureDenominator}</strong></span>}
        </div>
      </div>
      <div className="score-controls">
        <button className="score-main" disabled={!ready} onClick={() => playing ? engine.current?.pause() : engine.current?.play()}>{playing ? c.pause : c.play}</button>
        <button disabled={!ready} onClick={() => engine.current?.stop()}>{c.stop}</button>
        <label>{c.speed}<select value={speed} onChange={(event) => {
          const next = Number(event.target.value); setSpeed(next);
          if (engine.current) engine.current.playbackSpeed = next;
        }}>{speeds.map((value) => <option key={value} value={value}>{Math.round(value * 100)}%</option>)}</select></label>
        <label className="score-check"><input type="checkbox" checked={countIn} onChange={(event) => {
          setCountIn(event.target.checked);
          if (engine.current) engine.current.countInVolume = event.target.checked ? 0.85 : 0;
        }} />{c.countIn}</label>
        <label className="score-check"><input type="checkbox" checked={click} onChange={(event) => {
          setClick(event.target.checked);
          if (engine.current) engine.current.metronomeVolume = event.target.checked ? 0.68 : 0;
        }} />{c.click}</label>
      </div>
      <div className="score-controls">
        {barSelect(c.first, range.first, (value) => setBars(value, Math.max(range.last, value)))}
        {barSelect(c.last, range.last, (value) => setBars(Math.min(range.first, value), value))}
        {barSelect(c.position, position, seek)}
        <label className="score-check"><input type="checkbox" disabled={!ready} checked={loop} onChange={(event) => setBars(range.first, range.last, event.target.checked)} />{c.loop}</label>
      </div>
      {!ready && <small role="status">{c.notReady}</small>}
      <div className="score-controls">
        <label>{c.view}<select value={viewTrack} onChange={(event) => {
          const index = Number(event.target.value); setViewTrack(index);
          engine.current?.renderTracks(index < 0 ? tracks : [tracks[index]]);
        }}><option value={-1}>{c.all}</option>{tracks.map((track, index) => <option key={index} value={index}>{track.name}</option>)}</select></label>
        <label>{c.show}<select value={view} onChange={(event) => {
          const value = event.target.value as View; setView(value);
          if (engine.current) {
            engine.current.settings.display.staveProfile = profiles[value];
            engine.current.updateSettings();
            engine.current.render();
          }
        }}>{(['both', 'staff', 'tab'] as const).map((item) => <option key={item} value={item}>{c[item]}</option>)}</select></label>
      </div>
      <div className="score-tracks" aria-label={c.tracks}>{tracks.map((track, index) => {
        const tuning = track.staves.filter((staff) => staff.tuning.length).map((staff) => [...staff.tuning].reverse().map((number) => formatPitch(pitchFromMidi(number))).join(' · '));
        return <div className="score-track" key={index} data-solo={solo === index}>
          <div><strong>{track.name}</strong>{tuning.length > 0 && <small>{c.tuning} · {tuning.join(' / ')}</small>}</div>
          <div className="score-controls">
            <button disabled={!ready} aria-pressed={mask.has(index)} aria-label={`${c.mute} ${track.name}`} onClick={() => changeMute(index)}>{c.mute}</button>
            <button disabled={!ready} aria-pressed={solo === index} aria-label={`${c.solo} ${track.name}`} onClick={() => changeSolo(index)}>{c.solo}</button>
          </div>
        </div>;
      })}</div>
    </section>}
    <div className="score-paper" ref={scroll} aria-label={c.score} tabIndex={0}><div className="score-engraving" ref={host} /></div>
  </main>;
}
