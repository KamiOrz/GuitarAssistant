import { mdiFolderOpenOutline, mdiMicrophoneOutline, mdiPause, mdiPlay, mdiStop } from '@mdi/js';
import { Icon } from '@mdi/react';
import { useEffect, useRef, useState } from 'react';
import type { Locale } from './locale';
import { AudioWaveform } from './AudioWaveform';
import { audioDemo, clockText, waveformPeaks } from './music/audio-timeline';
import { comparisonTimeline, firstAttack, levelDb, recordStream, releaseInput, trackStart, type ComparisonTrack, type ListenMode } from './music/recording';
import { encodePcmWav } from './music/wav';
import { calibrateInput } from './music/calibrate-input';
import './audio-tools.css';

type Clip = { name: string; audio: AudioBuffer; peaks: Float32Array };
type Monitor = { stream: MediaStream; source: MediaStreamAudioSourceNode; analyser: AnalyserNode };
type ActiveDeck = { source: AudioBufferSourceNode; gain: GainNode };
type Calibration = Awaited<ReturnType<typeof calibrateInput>>;

const text = {
  en: {
    detail: 'Line up a reference and your take. Switch between them at the same moment.',
    reference: 'A · Reference', take: 'B · Your take', empty: 'No audio loaded', open: 'Open audio',
    demo: 'Load demo', demoName: 'Practice riff', captureName: 'Current recording',
    status: 'Input', defaultDevice: 'System default', device: 'Input device', namedDevice: 'Microphone',
    connect: 'Check input', disconnect: 'Close input', disconnected: 'Input closed', connected: 'Input ready',
    waiting: 'Opening microphone…', recording: 'Recording', finishing: 'Preparing recording…',
    record: 'Start recording', stop: 'Stop recording', download: 'Download WAV', level: 'Input level',
    along: 'Play A while recording', calib: 'Input calibration', ambient: 'Measure noise', echo: 'Test speaker loopback',
    measure: 'Measuring…', cancel: 'Cancel measurement', noise: 'Noise floor', delay: 'Round trip',
    noEcho: 'Test tone was unclear', how: 'Measure in a quiet room. For loopback, use speakers so the mic can hear the short test tone. Bluetooth can add delay. Retest after changing devices.',
    headphone: 'Use headphones when recording along to keep the reference out of the mic.',
    listen: 'Listen', both: 'A + B', play: 'Play', pause: 'Pause', rewind: 'Back to start', position: 'Playback position',
    offset: 'B start offset (ms)', align: 'Align first attacks', zero: 'Reset offset', volume: 'Volume',
    privacy: 'Audio stays in this tab. Stop recording to release the microphone.',
    unsupported: 'This file could not be opened. Try a WAV or MP3 under 80 MB and eight minutes.',
    micError: 'The microphone could not be opened or was disconnected. Check the selected input and browser permissions.',
    recordError: 'This browser could not complete a recording. You can still compare two local files.',
    short: 'The recording was too short to open. Try recording again for a few seconds.',
    noAttack: 'An attack was unclear. Align the clips with the B offset field.',
    calError: 'Input calibration could not complete. You can still align the clips manually.',
  },
  'zh-CN': {
    detail: '把示范和自己的录音对齐，在同一个位置来回听。',
    reference: 'A · 示范', take: 'B · 你的录音', empty: '未加载音频', open: '打开音频',
    demo: '打开示范', demoName: '练习乐句', captureName: '本次录音',
    status: '麦克风', defaultDevice: '系统默认', device: '输入设备', namedDevice: '麦克风',
    connect: '检查输入', disconnect: '关闭输入', disconnected: '麦克风已关闭', connected: '麦克风就绪',
    waiting: '正在打开麦克风…', recording: '正在录音', finishing: '正在准备录音…',
    record: '开始录音', stop: '停止录音', download: '下载 WAV', level: '输入电平',
    along: '录音时播放 A', calib: '输入校准', ambient: '测环境底噪', echo: '测试扬声器回环',
    measure: '测量中…', cancel: '取消测量', noise: '底噪', delay: '往返延迟',
    noEcho: '未识别到清晰的测试音', how: '安静时测底噪。测试回环时请用外放，让麦克风能听到短提示音。蓝牙可能增加延迟，换设备后可重测。',
    headphone: '跟录时戴耳机，避免麦克风录入示范音频。',
    listen: '监听', both: 'A + B', play: '播放', pause: '暂停', rewind: '回到开头', position: '播放位置',
    offset: 'B 起点偏移（毫秒）', align: '对齐首次起音', zero: '重置偏移', volume: '音量',
    privacy: '音频仅留在当前页面。停止录音后会关闭麦克风。',
    unsupported: '无法打开音频，可试试不超过 80 MB 和八分钟的 WAV 或 MP3。',
    micError: '麦克风打不开或已断开，请检查设备和浏览器权限。',
    recordError: '浏览器无法完成这次录音，仍可打开两段本地音频对照。',
    short: '录音太短。可重录几秒再试。',
    noAttack: '未找到清晰的起音，可通过 B 起点偏移手动对齐。',
    calError: '校准未完成，仍可手动对齐。',
  },
} as const;

const tracks: ComparisonTrack[] = ['reference', 'take'];
const maxRecording = 180;
const maxOffset = 480000;
const limitOffset = (value: number) => Math.max(-maxOffset, Math.min(maxOffset, Math.round(value)));

export default function RecordingComparison({ locale, title }: { locale: Locale; title: string }) {
  const copy = text[locale];
  const context = useRef<AudioContext | null>(null);
  const fileA = useRef<HTMLInputElement>(null);
  const fileB = useRef<HTMLInputElement>(null);
  const monitor = useRef<Monitor | null>(null);
  const capture = useRef<MediaRecorder | null>(null);
  const micToken = useRef(0);
  const fileTokens = useRef({ reference: 0, take: 0 });
  const active = useRef<Partial<Record<ComparisonTrack, ActiveDeck>>>({});
  const transport = useRef<{ started: number; position: number; duration: number } | null>(null);
  const playToken = useRef(0);
  const job = useRef<AbortController | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const recordAt = useRef(0);
  const pendingInput = useRef<Promise<Monitor | null> | null>(null);
  const [clips, setClips] = useState<Partial<Record<ComparisonTrack, Clip>>>({});
  const [reading, setReading] = useState<Partial<Record<ComparisonTrack, boolean>>>({});
  const [offset, setOffset] = useState(0);
  const [mode, setMode] = useState<ListenMode>('reference');
  const [volume, setVolume] = useState({ reference: .78, take: .78 });
  const [position, setPosition] = useState(0);
  const [level, setLevel] = useState(-90);
  const [device, setDevice] = useState('');
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [inputState, setInputState] = useState<'disconnected' | 'waiting' | 'connected' | 'recording' | 'finishing'>('disconnected');
  const [playing, setPlaying] = useState(false);
  const [along, setAlong] = useState(false);
  const [calibration, setCalibration] = useState<Calibration | null>(null);
  const [calibrating, setCalibrating] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [message, setMessage] = useState<keyof typeof text.en | null>(null);
  const timing = comparisonTimeline(clips.reference?.audio.duration ?? 0, clips.take?.audio.duration ?? 0, offset / 1000);
  const busy = inputState === 'recording' || inputState === 'finishing' || inputState === 'waiting' || calibrating;
  const capturing = inputState === 'recording';
  const loaded = Boolean(clips.reference || clips.take);

  function audioContext() {
    context.current ??= new AudioContext();
    return context.current;
  }

  function removeDecks() {
    for (const deck of Object.values(active.current)) {
      deck.source.stop();
      deck.source.disconnect();
      deck.gain.disconnect();
    }
    active.current = {};
  }

  function currentPosition() {
    const motion = transport.current;
    return motion && context.current
      ? Math.min(motion.duration, motion.position + Math.max(0, context.current.currentTime - motion.started))
      : position;
  }

  function stopPlayback(time = currentPosition()) {
    playToken.current++;
    removeDecks();
    transport.current = null;
    setPosition(time);
    setPlaying(false);
  }

  function applyVolumes(nextMode: ListenMode, nextVolume = volume) {
    const now = context.current?.currentTime ?? 0;
    for (const track of tracks) active.current[track]?.gain.gain.setTargetAtTime(nextMode === 'both' ? nextVolume[track] * .55 : nextMode === track ? nextVolume[track] : 0, now, .007);
  }

  async function play(at = position, nextMode = mode) {
    if (!loaded) return;
    stopPlayback(at);
    const token = playToken.current;
    const player = audioContext();
    try { await player.resume(); }
    catch { if (token === playToken.current) setMessage('unsupported'); return; }
    if (token !== playToken.current) return;
    const start = at >= timing.duration ? 0 : at;
    const when = player.currentTime + .035;
    for (const track of tracks) {
      const audio = clips[track]?.audio;
      if (!audio) continue;
      const placement = trackStart(start, timing[track], audio.duration);
      if (!placement) continue;
      const source = player.createBufferSource();
      const gain = player.createGain();
      gain.gain.value = 0;
      source.buffer = audio;
      source.connect(gain).connect(player.destination);
      active.current[track] = { source, gain };
      source.start(when + placement.delay, placement.offset);
    }
    transport.current = { started: when, position: start, duration: timing.duration };
    setPosition(start);
    applyVolumes(nextMode);
    setPlaying(true);
  }

  async function listInputs() {
    try {
      const result = await navigator.mediaDevices?.enumerateDevices();
      setDevices(result?.filter(item => item.kind === 'audioinput' && item.deviceId && item.deviceId !== 'default') ?? []);
    } catch { setDevices([]); }
  }

  function closeInput(update = true) {
    micToken.current++;
    pendingInput.current = null;
    job.current?.abort();
    job.current = null;
    const opened = monitor.current;
    monitor.current = null;
    if (opened) {
      opened.source.disconnect();
      opened.analyser.disconnect();
      releaseInput(opened.stream);
    }
    if (update) {
      setCalibrating(false);
      setLevel(-90);
      setInputState('disconnected');
    }
  }

  function dispose() {
    fileTokens.current.reference++;
    fileTokens.current.take++;
    playToken.current++;
    clearTimeout(closeTimer.current);
    const recorder = capture.current;
    capture.current = null;
    if (recorder) {
      recorder.onstop = null;
      recorder.onerror = null;
      if (recorder.state !== 'inactive') recorder.stop();
    }
    closeInput(false);
    removeDecks();
    transport.current = null;
  }

  useEffect(() => {
    const media = navigator.mediaDevices;
    void listInputs();
    function changed() {
      setCalibration(null);
      void listInputs();
    }
    function leave() {
      dispose();
      setPlaying(false);
      setCalibrating(false);
      setLevel(-90);
      setInputState('disconnected');
      setReading({});
    }
    media?.addEventListener('devicechange', changed);
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      media?.removeEventListener('devicechange', changed);
      dispose();
      void context.current?.close();
      context.current = null;
    };
    // Device callbacks access the current streams through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    function tick() {
      const next = currentPosition();
      if (next >= timing.duration) { stopPlayback(timing.duration); return; }
      setPosition(next);
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // The transport is mutable and uses the current AudioContext clock.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, timing.duration]);

  useEffect(() => {
    if (inputState !== 'connected' && !capturing) return;
    const data = new Float32Array(2048);
    const timer = setInterval(() => {
      monitor.current?.analyser.getFloatTimeDomainData(data);
      if (!monitor.current) return;
      setLevel(Math.round(levelDb(data)));
      if (capturing && context.current) setElapsed(context.current.currentTime - recordAt.current);
    }, 85);
    return () => clearInterval(timer);
  }, [inputState, capturing]);

  function openInput() {
    if (monitor.current) return Promise.resolve(monitor.current);
    if (pendingInput.current) return pendingInput.current;
    const token = ++micToken.current;
    setMessage(null);
    setInputState('waiting');
    const opening = (async () => {
      let stream: MediaStream | null = null;
      try {
        const audio = audioContext();
        const resume = audio.resume();
        // A resume failure is caught even when the permission prompt stays open.
        void resume.catch(() => {});
        stream = await navigator.mediaDevices.getUserMedia({ audio: {
          deviceId: device ? { exact: device } : undefined,
          echoCancellation: false, autoGainControl: false, noiseSuppression: false,
        } });
        if (token !== micToken.current) { releaseInput(stream); return null; }
        await resume;
        if (token !== micToken.current) { releaseInput(stream); return null; }
        const source = audio.createMediaStreamSource(stream);
        const analyser = audio.createAnalyser();
        analyser.fftSize = 2048;
        source.connect(analyser);
        const opened = { source, analyser, stream };
        monitor.current = opened;
        for (const track of stream.getAudioTracks()) track.addEventListener('ended', () => {
          if (monitor.current?.stream !== stream) return;
          stopRecording();
          stopPlayback();
          closeInput();
          setCalibration(null);
          setMessage('micError');
        }, { once: true });
        setInputState('connected');
        void listInputs();
        return opened;
      } catch {
        releaseInput(stream);
        if (token === micToken.current) { closeInput(); setMessage('micError'); }
        return null;
      }
    })();
    pendingInput.current = opening;
    void opening.then(() => { if (pendingInput.current === opening) pendingInput.current = null; });
    return opening;
  }

  async function setCalibrationFromInput(echo: boolean) {
    const opened = monitor.current ?? await openInput();
    if (!opened || monitor.current !== opened) return;
    stopPlayback();
    setMessage(null);
    const controller = new AbortController();
    job.current?.abort();
    job.current = controller;
    setCalibrating(true);
    try {
      const result = await calibrateInput(audioContext(), opened.source, echo, controller.signal);
      if (!controller.signal.aborted) setCalibration(result);
    } catch {
      if (!controller.signal.aborted) setMessage('calError');
    } finally {
      if (job.current === controller) { job.current = null; setCalibrating(false); }
    }
  }

  function stopRecording() {
    const recorder = capture.current;
    if (!recorder || recorder.state === 'inactive') return;
    clearTimeout(closeTimer.current);
    recorder.stop();
    closeInput();
    setInputState('finishing');
    if (along) stopPlayback();
  }

  async function decode(track: ComparisonTrack, blob: Blob, name: string) {
    const token = ++fileTokens.current[track];
    setReading(previous => ({ ...previous, [track]: true }));
    setMessage(null);
    try {
      if (blob.size > 80 * 1024 ** 2) throw new Error('File too large');
      const audio = await audioContext().decodeAudioData(await blob.arrayBuffer());
      if (audio.duration > 480 || audio.numberOfChannels > 2) throw new Error('Unsupported audio extent');
      if (token !== fileTokens.current[track]) return;
      install(track, name, audio);
    } catch {
      if (token === fileTokens.current[track]) setMessage(blob instanceof File ? 'unsupported' : 'short');
    } finally {
      if (token === fileTokens.current[track]) {
        setReading(previous => ({ ...previous, [track]: false }));
        if (!(blob instanceof File)) setInputState('disconnected');
      }
    }
  }

  function install(track: ComparisonTrack, name: string, audio: AudioBuffer) {
    stopPlayback(0);
    setClips(previous => ({ ...previous, [track]: { name, audio, peaks: waveformPeaks(audio) } }));
    setMode(track);
  }

  async function startRecording() {
    const opened = monitor.current ?? await openInput();
    if (!opened || monitor.current !== opened || capture.current) return;
    stopPlayback(position);
    setMessage(null);
    try {
      const recorder = recordStream(opened.stream, blob => {
        if (capture.current !== recorder) return;
        capture.current = null;
        clearTimeout(closeTimer.current);
        if (monitor.current === opened) closeInput();
        void decode('take', blob, copy.captureName);
      }, () => {
        clearTimeout(closeTimer.current);
        capture.current = null;
        closeInput();
        setMessage('recordError');
      });
      capture.current = recorder;
      recordAt.current = audioContext().currentTime;
      setElapsed(0);
      setInputState('recording');
      if (along && clips.reference) {
        const at = Math.max(timing.reference, position >= timing.duration ? timing.reference : position);
        setOffset(limitOffset(1000 * (at + timing.origin + .035)));
        setMode('reference');
        void play(at, 'reference');
      } else setOffset(0);
      closeTimer.current = setTimeout(stopRecording, maxRecording * 1000);
    } catch {
      closeInput();
      setMessage('recordError');
    }
  }

  function downloadTake() {
    const clip = clips.take;
    if (!clip) return;
    const channels = Array.from({ length: clip.audio.numberOfChannels }, (_, i) => clip.audio.getChannelData(i));
    const href = URL.createObjectURL(new Blob([encodePcmWav(channels, clip.audio.sampleRate)], { type: 'audio/wav' }));
    const link = document.createElement('a');
    link.href = href;
    link.download = 'Guitar Assistant take.wav';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }

  function setAlignment(value: number) {
    if (!Number.isFinite(value)) return;
    const next = limitOffset(value);
    stopPlayback(Math.max(0, currentPosition() + timing.origin - Math.min(0, next / 1000)));
    setOffset(next);
    setMessage(null);
  }

  function align() {
    if (!clips.reference || !clips.take) return;
    const attack = (clip: Clip) => firstAttack(clip.audio.getChannelData(0), clip.audio.sampleRate);
    const a = attack(clips.reference);
    const b = attack(clips.take);
    if (a === undefined || b === undefined) { setMessage('noAttack'); return; }
    setAlignment(1000 * (a - b));
  }

  function seek(time: number) {
    if (playing) void play(time);
    else setPosition(time);
  }

  return <main className="site-width audio-tools recording-tools" id="main-content" tabIndex={-1}>
    <header className="note-head"><h1>{title}</h1><p>{copy.detail}</p></header>
    <div className="recording-layout">
      <section className="note-panel audio-deck" aria-label={copy.listen}>
        {tracks.map((track, i) => {
          const clip = clips[track];
          const label = copy[track];
          const file = i ? fileB : fileA;
          return <div className="recording-deck" key={track} data-track={track}>
            <div className="audio-deck-top">
              <div><h2>{label}</h2><p className="audio-hint recording-filename">{clip?.name ?? copy.empty}</p></div>
              <div className="audio-actions">
                <input type="file" ref={file} accept="audio/*,.m4a,.flac,.opus" hidden onChange={event => {
                  const selected = event.currentTarget.files?.[0];
                  if (selected) void decode(track, selected, selected.name);
                  event.currentTarget.value = '';
                }} />
                <button type="button" disabled={busy || reading[track]} aria-label={`${copy.open} · ${label}`}
                  onClick={() => file.current?.click()}><Icon path={mdiFolderOpenOutline} size={0.8} />{copy.open}</button>
                {i === 0 && <button type="button" disabled={busy || reading.reference} onClick={() => install('reference', copy.demoName, audioDemo(audioContext()))}>{copy.demo}</button>}
                {i === 1 && <button type="button" disabled={!clip || busy || reading.take} onClick={downloadTake}>{copy.download}</button>}
              </div>
            </div>
            <AudioWaveform duration={timing.duration} sourceStart={timing[track]} sourceDuration={clip?.audio.duration}
              peaks={clip?.peaks} position={Math.min(position, timing.duration)} name={`${copy.position} · ${label}`}
              onSeek={time => { if (!capturing) seek(time); }} />
            <label className="recording-volume">{copy.volume}
              <input type="range" aria-label={`${copy.volume} · ${label}`} min={0} max={1} step={.01} value={volume[track]}
                onChange={event => {
                  const next = { ...volume, [track]: Number(event.target.value) };
                  setVolume(next);
                  applyVolumes(mode, next);
                }} />
              <span>{Math.round(volume[track] * 100)}%</span>
            </label>
          </div>;
        })}
        <div className="audio-transport">
          <div className="audio-actions">
            <button type="button" className="audio-primary" disabled={!loaded || busy} onClick={() => playing ? stopPlayback() : void play()}>
              <Icon path={playing ? mdiPause : mdiPlay} size={0.9} />{playing ? copy.pause : copy.play}
            </button>
            <button type="button" disabled={!loaded || busy} onClick={() => seek(0)}>{copy.rewind}</button>
          </div>
          <div className="audio-time">{clockText(Math.min(position, timing.duration))} <span>/ {clockText(timing.duration)}</span></div>
        </div>
        <div className="recording-mode audio-actions" role="group" aria-label={copy.listen}>
          {(['reference', 'take', 'both'] as const).map(item => <button key={item} type="button" aria-pressed={mode === item} disabled={busy || (item === 'both' ? !clips.reference || !clips.take : !clips[item])}
            onClick={() => { setMode(item); applyVolumes(item); }}>{copy[item]}</button>)}
        </div>
        <div className="recording-offset audio-actions">
          <label>{copy.offset}<input type="number" min={-maxOffset} max={maxOffset} step={10} defaultValue={offset} key={offset} disabled={!clips.take || busy}
            onBlur={event => {
              const value = event.currentTarget.valueAsNumber;
              setAlignment(value);
              event.currentTarget.value = String(Number.isFinite(value) ? limitOffset(value) : offset);
            }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} /></label>
          <button type="button" disabled={!clips.reference || !clips.take || busy} onClick={align}>{copy.align}</button>
          <button type="button" disabled={!offset || busy} onClick={() => setAlignment(0)}>{copy.zero}</button>
        </div>
      </section>
      <section className="note-panel audio-grid-panel recording-input" aria-label={copy.status}>
        <div className="audio-control-head"><h2><Icon path={mdiMicrophoneOutline} size={0.85} />{copy.status}</h2>
          <span className={capturing ? 'recording-badge is-recording' : 'recording-badge'} aria-live="polite">{copy[inputState]}</span>
        </div>
        <label className="audio-control-head">{copy.device}
          <select value={device} disabled={busy} onChange={event => {
            setDevice(event.target.value); closeInput(); setCalibration(null);
          }}>
            <option value="">{copy.defaultDevice}</option>
            {devices.map((item, i) => <option key={item.deviceId} value={item.deviceId}>{item.label || `${copy.namedDevice} ${i + 1}`}</option>)}
          </select>
        </label>
        <div className="recording-meter">
          <span>{copy.level}</span><span>{level > -89 ? `${level} dBFS` : '—'}</span>
          <meter aria-label={copy.level} min={-70} max={0} low={-45} high={-3} optimum={-12} value={Math.max(-70, level)} />
        </div>
        <div className="audio-actions">
          <button type="button" disabled={capturing || calibrating || inputState === 'finishing'} onClick={() => monitor.current || pendingInput.current ? closeInput() : void openInput()}>
            {monitor.current || inputState === 'waiting' ? copy.disconnect : copy.connect}
          </button>
          <button className="audio-primary" type="button" disabled={busy && !capturing} onClick={() => capturing ? stopRecording() : void startRecording()}>
            <Icon path={capturing ? mdiStop : mdiMicrophoneOutline} size={.85} />{capturing ? copy.stop : copy.record}
          </button>
          {capturing && <span className="audio-time">{clockText(elapsed)} / 3:00</span>}
        </div>
        <label className="audio-check"><input type="checkbox" checked={along} onChange={event => setAlong(event.target.checked)} disabled={!clips.reference || busy} />{copy.along}</label>
        {along && <p className="audio-hint">{copy.headphone}</p>}
        <div className="recording-calibration">
          <h3>{copy.calib}</h3>
          <p className="audio-hint">{copy.how}</p>
          <div className="audio-actions">
            <button type="button" disabled={busy} onClick={() => void setCalibrationFromInput(false)}>{copy.ambient}</button>
            <button type="button" disabled={busy} onClick={() => void setCalibrationFromInput(true)}>{copy.echo}</button>
            {calibrating && <button type="button" onClick={() => job.current?.abort()}>{copy.cancel}</button>}
          </div>
          <div className="audio-hint" aria-live="polite">{calibrating ? copy.measure : calibration && <>
            {copy.noise} · {calibration.noise} dBFS
            {calibration.echo && (calibration.delay === undefined ? ` · ${copy.noEcho}` : ` · ${copy.delay} · ${calibration.delay} ms`)}
          </>}</div>
        </div>
        <p className="audio-notice" aria-live="polite">{message ? copy[message] : copy.privacy}</p>
      </section>
    </div>
  </main>;
}
