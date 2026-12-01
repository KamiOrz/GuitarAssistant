import { useEffect, useRef, useState } from 'react';
import { mdiFolderOpenOutline, mdiPause, mdiPlay, mdiRepeat, mdiWaveform } from '@mdi/js';
import { Icon } from '@mdi/react';
import type { Locale } from './locale';
import type { StretchNode } from 'signalsmith-stretch';
import type { AudioAnalysis } from './music/audio-analysis';
import { tonalRoots } from './music/audio-analysis';
import { alignRegion, audioDemo, clockText, moveBoundary, playPosition, waveformPeaks, type BeatGrid, type Region } from './music/audio-timeline';
import { AudioWaveform } from './AudioWaveform';
import './audio-tools.css';

type Clip = { name: string; audio: AudioBuffer; peaks: Float32Array };
type Motion = { input: number; output: number; rate: number; region?: Region };
type Engine = { node: StretchNode; gain: GainNode; latency: number };
const speedChoices = [0.5, 0.75, 1, 1.25, 1.5];
const pitchChoices = Array.from({ length: 25 }, (_, i) => i - 12);
const signed = (value: number) => value > 0 ? `+${value}` : String(value).replace('-', '−');

const wording = {
  en: {
    detail: 'Isolate a phrase, slow it down, then play it in the key you need.',
    open: 'Open audio', demo: 'Try demo', example: 'A minor riff', empty: 'Choose a local recording to see its waveform.',
    play: 'Play', pause: 'Pause', back: 'Replay A', loop: 'A/B loop', timeline: 'Playback position',
    edge: ['Move A', 'Move B'] as [string, string], start: 'A · Start (s)', end: 'B · End (s)', set: 'Set',
    speed: 'Speed', pitch: 'Pitch shift', semitones: 'semitones', original: 'Original pitch', volume: 'Volume',
    analysis: 'Beat grid', beat: 'BPM', phase: 'First beat (s)', key: 'Estimated key',
    analyse: 'Analyse audio', working: 'Analysing…', snap: 'Snap A/B to beats', candidates: 'Tempo candidates',
    manual: 'Set manually', unknown: 'Unclear', detected: 'estimate', mode: ['major', 'minor'], estimate: 'Estimates use up to the first minute. Adjust BPM or the first beat by ear.',
    local: 'Audio stays in this tab.', starting: 'Preparing audio…',
    tooBig: 'Choose a file under 80 MB.', unsupported: 'This audio could not be opened. Try a WAV or MP3.',
    tooLong: 'Choose mono or stereo audio up to eight minutes long.', audioError: 'Playback could not start. Try reopening this page in a browser with AudioWorklet support.',
    analysisError: 'Analysis did not complete. You can still set the grid manually.',
  },
  'zh-CN': {
    detail: '截出一段难句，先放慢听清楚，再移到你要练的调。',
    open: '打开音频', demo: '试试示范', example: 'A 小调练习句', empty: '打开本地录音后查看波形。',
    play: '播放', pause: '暂停', back: '回到 A', loop: 'A/B 循环', timeline: '播放位置',
    edge: ['移动 A 点', '移动 B 点'] as [string, string], start: 'A · 起点（秒）', end: 'B · 终点（秒）', set: '设为',
    speed: '速度', pitch: '移调', semitones: '半音', original: '原音高', volume: '音量',
    analysis: '拍点网格', beat: '速度（BPM）', phase: '起拍（秒）', key: '候选调性',
    analyse: '分析音频', working: '分析中…', snap: 'A/B 贴合拍点', candidates: '速度候选',
    manual: '手动设置', unknown: '无法判断', detected: '估计', mode: ['大调', '小调'], estimate: '分析音频开头最多一分钟，可按实际听感改速度或起拍位置。',
    local: '音频仅留在当前页面。', starting: '正在准备音频…',
    tooBig: '请选择小于 80 MB 的文件。', unsupported: '音频无法打开，可试试 WAV 或 MP3。',
    tooLong: '请选择八分钟以内的单声道或立体声录音。', audioError: '无法播放。可用支持 AudioWorklet 的浏览器重开页面。',
    analysisError: '分析未完成，仍可手动设置拍点。',
  },
};

export default function SlowLoop({ locale, title }: { locale: Locale; title: string }) {
  const text = wording[locale];
  const input = useRef<HTMLInputElement>(null);
  const contextRef = useRef<AudioContext | null>(null);
  const engine = useRef<Engine | null>(null);
  const generation = useRef(0);
  const worker = useRef<Worker | null>(null);
  const motion = useRef<Motion | null>(null);
  const position = useRef(0);
  const [cursor, setCursor] = useState(0);
  const [clip, setClip] = useState<Clip | null>(null);
  const [pending, setPending] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [region, setRegion] = useState<Region>({ a: 0, b: 0 });
  const [loop, setLoop] = useState(true);
  const [rate, setRate] = useState(1);
  const [pitch, setPitch] = useState(0);
  const [volume, setVolume] = useState(0.8);
  const [grid, setGrid] = useState<BeatGrid>({ bpm: 120, offset: 0 });
  const [showGrid, setShowGrid] = useState(false);
  const [snap, setSnap] = useState(false);
  const [analysis, setAnalysis] = useState<AudioAnalysis | null>(null);
  const [key, setKey] = useState('');
  const [analysing, setAnalysing] = useState(false);
  const [error, setError] = useState<keyof typeof wording.en | null>(null);
  const duration = clip?.audio.duration ?? 0;

  function release(node: Engine | null) {
    node?.node.disconnect();
    node?.node.port.close();
    node?.gain.disconnect();
  }

  useEffect(() => () => {
    generation.current++;
    worker.current?.terminate();
    release(engine.current);
    engine.current = null;
    void contextRef.current?.close();
    contextRef.current = null;
  }, []);

  function context() {
    contextRef.current ??= new AudioContext();
    return contextRef.current;
  }

  function updatePosition(next: number) {
    position.current = next;
    setCursor(next);
  }

  function currentPosition() {
    const plan = motion.current;
    if (!plan || !contextRef.current) return position.current;
    const elapsed = Math.max(0, contextRef.current.currentTime - plan.output);
    return playPosition(plan.input + elapsed * plan.rate, duration, plan.region);
  }

  function schedule(next: number, speed: number, shift: number, range?: Region) {
    if (!engine.current || !contextRef.current) return;
    const time = range && (next < range.a || next >= range.b) ? range.a : Math.min(next, duration);
    const output = contextRef.current.currentTime + engine.current.latency + 0.015;
    engine.current.gain.gain.setTargetAtTime(volume, output, 0.006);
    void engine.current.node.schedule({ active: true, input: time, output, rate: speed, semitones: shift,
      loopStart: range?.a ?? 0, loopEnd: range?.b ?? 0 });
    motion.current = { input: time, output, rate: speed, region: range };
    updatePosition(time);
    setPlaying(true);
  }

  function pause(at = currentPosition()) {
    if (engine.current && contextRef.current) {
      const output = contextRef.current.currentTime;
      engine.current.gain.gain.cancelScheduledValues(output);
      engine.current.gain.gain.setTargetAtTime(0, output, 0.006);
      void engine.current.node.schedule({ active: false, input: at, output: output + 0.025, rate, semitones: pitch, loopStart: 0, loopEnd: 0 });
    }
    motion.current = null;
    updatePosition(at);
    setPlaying(false);
  }

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    function tick() {
      const next = currentPosition();
      if (next >= duration && !motion.current?.region) { pause(duration); return; }
      updatePosition(next);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // The live clock and schedule are held in refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, duration]);

  async function load(file?: File) {
    const token = ++generation.current;
    pause(0);
    release(engine.current);
    engine.current = null;
    worker.current?.terminate();
    worker.current = null;
    setAnalysing(false);
    setAnalysis(null);
    setShowGrid(false);
    setSnap(false);
    setKey('');
    setClip(null);
    setError(null);
    setPending(true);
    try {
      if (file && file.size > 80 * 1024 ** 2) { setError('tooBig'); return; }
      const audio = file ? await context().decodeAudioData(await file.arrayBuffer()) : audioDemo(context());
      if (token !== generation.current) return;
      if (audio.numberOfChannels > 2 || audio.duration > 480) { setError('tooLong'); return; }
      setClip({ audio, name: file?.name ?? text.example, peaks: waveformPeaks(audio) });
      setRegion({ a: 0, b: file ? audio.duration : 4 });
      setGrid({ bpm: 120, offset: 0 });
    } catch {
      if (token === generation.current) setError('unsupported');
    } finally {
      if (token === generation.current) setPending(false);
    }
  }

  async function play() {
    if (!clip) return;
    const token = ++generation.current;
    setError(null);
    setPending(true);
    let candidate: StretchNode | undefined;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const audioContext = context();
      await audioContext.resume();
      if (token !== generation.current) return;
      if (!engine.current) {
        const { default: makeStretch } = await import('signalsmith-stretch');
        if (token !== generation.current) return;
        const options = { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [clip.audio.numberOfChannels] };
        let expired = false;
        const creation = makeStretch(audioContext, options).then(node => {
          if (!expired && token === generation.current) return node;
          node.port.close();
          throw new Error('Playback request expired');
        });
        candidate = await Promise.race([creation, new Promise<never>((_, reject) => {
          timeout = setTimeout(() => { expired = true; reject(new Error('AudioWorklet timeout')); }, 8000);
        })]);
        candidate.onprocessorerror = () => {
          if (token !== generation.current && engine.current?.node !== candidate) return;
          pause();
          release(engine.current);
          engine.current = null;
          setError('audioError');
        };
        const gain = audioContext.createGain();
        gain.gain.value = 0;
        candidate.connect(gain).connect(audioContext.destination);
        const buffers = Array.from({ length: clip.audio.numberOfChannels }, (_, i) => clip.audio.getChannelData(i).slice());
        const [, latency] = await Promise.all([candidate.addBuffers(buffers, buffers.map(buffer => buffer.buffer)), candidate.latency()]);
        if (token !== generation.current) { release({ node: candidate, gain, latency }); return; }
        engine.current = { node: candidate, gain, latency };
      }
      if (token === generation.current) schedule(position.current >= duration ? 0 : position.current, rate, pitch, loop ? region : undefined);
    } catch {
      candidate?.disconnect();
      candidate?.port.close();
      if (token === generation.current) setError('audioError');
    } finally {
      clearTimeout(timeout);
      if (token === generation.current) setPending(false);
    }
  }

  function seek(time: number) {
    if (motion.current) schedule(time, rate, pitch, loop ? region : undefined);
    else updatePosition(time);
  }

  function changeRegion(next: Region) {
    setRegion(next);
    if (motion.current && loop) schedule(currentPosition(), rate, pitch, next);
  }

  function changeGrid(next: BeatGrid) {
    setShowGrid(true);
    setGrid(next);
    if (snap) changeRegion(alignRegion(region, duration, next));
  }

  function analyse() {
    if (!clip) return;
    worker.current?.terminate();
    setError(null);
    setAnalysing(true);
    let job: Worker;
    try { job = new Worker(new URL('./music/audio-analysis-worker.ts', import.meta.url), { type: 'module' }); }
    catch { setError('analysisError'); setAnalysing(false); return; }
    worker.current = job;
    const rate = clip.audio.sampleRate;
    const signal = clip.audio.getChannelData(0).slice(0, 60 * rate);
    if (clip.audio.numberOfChannels > 1) {
      const other = clip.audio.getChannelData(1);
      for (let i = 0; i < signal.length; i++) signal[i] = (signal[i] + other[i]) / 2;
    }
    job.onmessage = (event: MessageEvent<AudioAnalysis>) => {
      setAnalysis(event.data);
      setKey(event.data.key?.id ?? '');
      if (event.data.beats[0]) changeGrid({ bpm: event.data.beats[0].bpm, offset: event.data.beats[0].offset });
      setAnalysing(false);
      job.terminate();
      worker.current = null;
    };
    job.onerror = () => {
      setError('analysisError');
      setAnalysing(false);
      job.terminate();
      worker.current = null;
    };
    job.postMessage({ signal, rate }, [signal.buffer]);
  }

  const edgeTime = (edge: keyof Region, value: number) => changeRegion(moveBoundary(region, edge, value, duration, snap ? grid : undefined));
  return <main className="site-width audio-tools" id="main-content" tabIndex={-1}>
    <header className="note-head">
      <h1>{title}</h1><p>{text.detail}</p>
    </header>
    <section className="note-panel audio-deck" aria-label={title}>
      <div className="audio-deck-top">
        <div className="audio-file-name"><Icon path={mdiWaveform} size={0.85} /><span>{clip?.name ?? text.empty}</span></div>
        <div className="audio-actions">
          <input ref={input} type="file" accept="audio/*,.m4a,.flac,.opus" hidden onChange={event => {
            const file = event.target.files?.[0];
            if (file) void load(file);
            event.target.value = '';
          }} />
          <button type="button" onClick={() => input.current?.click()}><Icon path={mdiFolderOpenOutline} size={0.8} />{text.open}</button>
          <button type="button" onClick={() => void load()}>{text.demo}</button>
        </div>
      </div>
      <AudioWaveform peaks={clip?.peaks} duration={duration} region={clip ? region : undefined} position={cursor}
        name={text.timeline} edgeNames={text.edge} grid={showGrid ? grid : undefined} onSeek={seek} onBoundary={edgeTime} />
      <div className="audio-transport">
        <div className="audio-actions">
          <button className="audio-primary" type="button" disabled={!clip || pending} onClick={() => playing ? pause() : void play()}>
            <Icon path={playing ? mdiPause : mdiPlay} size={0.9} />{playing ? text.pause : text.play}
          </button>
          <button type="button" disabled={!clip || pending} onClick={() => seek(region.a)}>{text.back}</button>
          <button type="button" disabled={!clip || pending} aria-pressed={loop} onClick={() => {
            setLoop(!loop);
            if (motion.current) schedule(currentPosition(), rate, pitch, loop ? undefined : region);
          }}><Icon path={mdiRepeat} size={0.8} />{text.loop}</button>
        </div>
        <div className="audio-time">{clockText(cursor)} <span>/ {clockText(duration)}</span></div>
      </div>
      {clip && <div className="audio-endpoints">{(['a', 'b'] as const).map((edge, i) => <div key={edge}>
        <label>{i ? text.end : text.start}<input type="number" min={0} max={duration} step={0.01} disabled={pending}
          key={`${edge}-${region[edge]}`} defaultValue={Number(region[edge].toFixed(3))}
          onBlur={event => {
            if (!Number.isNaN(event.currentTarget.valueAsNumber)) edgeTime(edge, event.currentTarget.valueAsNumber);
            event.currentTarget.value = String(Number(region[edge].toFixed(3)));
          }}
          onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
        <button type="button" disabled={pending} onClick={() => edgeTime(edge, currentPosition())}>{text.set} {edge.toUpperCase()}</button>
      </div>)}</div>}
      <div className="audio-notice" aria-live="polite">{error ? String(text[error]) : pending ? text.starting : text.local}</div>
    </section>
    <div className="audio-lower">
      <section className="note-panel audio-controls">
        <label className="audio-control-head"><span>{text.speed}</span><output>{rate.toFixed(2)}×</output>
          <input type="range" aria-label={text.speed} min={0.5} max={1.5} step={0.05} value={rate} disabled={pending} onChange={e => {
            const next = Number(e.target.value); setRate(next);
            if (motion.current) schedule(currentPosition(), next, pitch, loop ? region : undefined);
          }} /></label>
        <div className="audio-actions audio-presets">{speedChoices.map(speed => <button type="button" key={speed} disabled={pending} aria-pressed={rate === speed} onClick={() => {
          setRate(speed);
          if (motion.current) schedule(currentPosition(), speed, pitch, loop ? region : undefined);
        }}>{speed}×</button>)}</div>
        <label className="audio-control-head"><span>{text.pitch}</span>
          <select value={pitch} disabled={pending} onChange={event => {
            const next = Number(event.target.value); setPitch(next);
            if (motion.current) schedule(currentPosition(), rate, next, loop ? region : undefined);
          }}>{pitchChoices.map(steps => <option key={steps} value={steps}>{steps === 0 ? text.original : `${signed(steps)} ${text.semitones}`}</option>)}</select>
        </label>
        <label className="audio-control-head"><span>{text.volume}</span><output>{Math.round(volume * 100)}%</output>
          <input type="range" aria-label={text.volume} min={0} max={1} step={0.01} value={volume} disabled={pending} onChange={event => {
            const next = Number(event.target.value); setVolume(next);
            if (motion.current && contextRef.current && engine.current) {
              const now = contextRef.current.currentTime;
              engine.current.gain.gain.cancelScheduledValues(now);
              engine.current.gain.gain.setTargetAtTime(next, now, 0.01);
            }
          }} /></label>
      </section>
      <section className="note-panel audio-grid-panel">
        <div className="audio-control-head"><h2>{text.analysis}</h2>
          <button type="button" disabled={!clip || pending || analysing} onClick={analyse}>{analysing ? text.working : text.analyse}</button>
        </div>
        <div className="audio-analysis-fields">
          <label>{text.beat}<input type="number" min={30} max={260} step={0.1} key={`bpm-${grid.bpm}`}
            defaultValue={grid.bpm} disabled={!clip || pending || analysing}
            onBlur={event => {
              const value = event.currentTarget.valueAsNumber;
              const next = Number.isFinite(value) ? Math.min(260, Math.max(30, value)) : grid.bpm;
              event.currentTarget.value = String(next);
              changeGrid({ ...grid, bpm: next });
            }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
          <label>{text.phase}<input type="number" min={0} max={duration} step={0.01} key={`phase-${grid.offset}`}
            defaultValue={grid.offset} disabled={!clip || pending || analysing}
            onBlur={event => {
              const value = event.currentTarget.valueAsNumber;
              const next = Number.isFinite(value) ? Math.min(duration, Math.max(0, value)) : grid.offset;
              event.currentTarget.value = String(next);
              changeGrid({ ...grid, offset: next });
            }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
          <label>{text.key}<select value={key} disabled={!clip || pending || analysing} onChange={event => setKey(event.target.value)}>
            <option value="">{analysis ? text.unknown : text.manual}</option>
            {tonalRoots.flatMap((note, root) => text.mode.map((mode, i) => <option key={`${root}-${i}`} value={`${root}-${i}`}>{note} {mode}</option>))}
          </select></label>
        </div>
        <label className="audio-check"><input type="checkbox" checked={snap} disabled={!clip || pending || analysing} onChange={event => {
          const enabled = event.target.checked;
          setSnap(enabled);
          if (enabled) { setShowGrid(true); changeRegion(alignRegion(region, duration, grid)); }
        }} />{text.snap}</label>
        {analysis && <div className="audio-actions audio-presets" aria-label={text.candidates}>
          {analysis.beats.map(beat => <button type="button" key={beat.bpm} disabled={pending || analysing}
            aria-pressed={grid.bpm === beat.bpm && grid.offset === beat.offset} onClick={() => changeGrid({ bpm: beat.bpm, offset: beat.offset })}>
            {beat.bpm} BPM <small>{Math.round(beat.confidence * 100)}%</small>
          </button>)}
          {!analysis.beats.length && <span>{text.candidates} · {text.unknown}</span>}
          {key && key === analysis.key?.id && <small>{text.key} · {Math.round(analysis.key.confidence * 100)}% {text.detected}</small>}
        </div>}
        <p className="audio-hint">{text.estimate}</p>
      </section>
    </div>
  </main>;
}
