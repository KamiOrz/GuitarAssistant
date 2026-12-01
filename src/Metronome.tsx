import { mdiMinus, mdiPlay, mdiPlus, mdiStop, mdiVolumeMedium, mdiVolumeOff } from '@mdi/js';
import { Icon } from '@mdi/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Locale } from './locale';
import { clampBpm, createTapTempo, maxBpm, minBpm } from './music/beat-clock';
import { createMetronomeAudio, type BeatPosition, type MetronomeSettings } from './music/metronome-audio';
import './metronome.css';

const meters = [2, 3, 4] as const;
const divisions = [1, 2, 4] as const;
const voices = ['wood', 'digital', 'cowbell'] as const;
type PlaybackStatus = 'ready' | 'starting' | 'playing';

const initial: MetronomeSettings = { bpm: 80, meter: 4, subdivision: 1, voice: 'wood', accent: true };

const labels = {
  en: {
    tempo: 'Tempo', slower: 'Decrease tempo', faster: 'Increase tempo', tap: 'Tap tempo',
    start: 'Start', stop: 'Stop', starting: 'Starting', ready: 'Ready', playing: 'Playing',
    signature: 'Time signature', subdivision: 'Subdivision', subdivisions: ['Quarter', 'Eighth', 'Sixteenth'],
    sound: 'Sound', voice: 'Click sound', voices: ['Woodblock', 'Digital', 'Cowbell'],
    accent: 'Accent first beat', volume: 'Volume', mute: 'Mute', unmute: 'Unmute',
    beat: 'Beat', nextBar: 'Changes next bar', nextBeat: 'Changes next beat',
    error: 'Audio could not start. Try pressing Start again.',
  },
  'zh-CN': {
    tempo: '速度', slower: '减慢速度', faster: '加快速度', tap: '点按测速',
    start: '开始', stop: '停止', starting: '正在启动', ready: '待播放', playing: '播放中',
    signature: '拍号', subdivision: '细分', subdivisions: ['四分', '八分', '十六分'],
    sound: '声音', voice: '节拍音色', voices: ['木鱼', '电子音', '牛铃'],
    accent: '首拍重音', volume: '音量', mute: '静音', unmute: '取消静音',
    beat: '第 {value} 拍', nextBar: '下一小节生效', nextBeat: '下一主拍生效',
    error: '无法启动声音，请再按一次开始。',
  },
} as const;

export function Metronome({ locale, title }: { locale: Locale; title: string }) {
  const copy = labels[locale];
  const [settings, setSettings] = useState(initial);
  const [draft, setDraft] = useState<string | null>(null);
  const [position, setPosition] = useState<BeatPosition | null>(null);
  const [volume, setVolume] = useState(70);
  const [muted, setMuted] = useState(false);
  const [status, setStatus] = useState<PlaybackStatus>('ready');
  const [error, setError] = useState(false);
  const currentSettings = useRef(initial);
  const playback = useRef(status);
  const attempt = useRef(0);
  const [audio] = useState(() => createMetronomeAudio(initial, setPosition));
  const [tapTempo] = useState(createTapTempo);
  const playing = status !== 'ready';
  const beatCount = position?.beat.meter ?? settings.meter;
  const subdivision = position?.beat.subdivision ?? settings.subdivision;

  function configure(patch: Partial<MetronomeSettings>) {
    const next = { ...currentSettings.current, ...patch };
    currentSettings.current = next;
    setSettings(next);
    audio.configure(next);
  }

  function commitTempo() {
    if (draft !== null && draft.trim() !== '') {
      const value = Number(draft);
      if (Number.isFinite(value)) configure({ bpm: clampBpm(value) });
    }
    setDraft(null);
  }

  const setPlayback = useCallback((next: PlaybackStatus) => {
    playback.current = next;
    setStatus(next);
  }, []);

  const stop = useCallback(() => {
    attempt.current++;
    audio.stop();
    setPlayback('ready');
  }, [audio, setPlayback]);

  const toggle = useCallback(async () => {
    if (playback.current !== 'ready') {
      stop();
      return;
    }
    setError(false);
    setPlayback('starting');
    const request = ++attempt.current;
    try {
      if (await audio.start() && request === attempt.current) setPlayback('playing');
    } catch {
      if (request !== attempt.current) return;
      stop();
      setError(true);
    }
  }, [audio, setPlayback, stop]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.code !== 'Space' || event.repeat || event.defaultPrevented
        || event.metaKey || event.ctrlKey || event.altKey
        || (event.target instanceof Element && event.target.closest('button, input, select, textarea, a, summary, [contenteditable], [role=button]'))) return;
      event.preventDefault();
      void toggle();
    }

    function stopWhenHidden() {
      if (document.hidden) stop();
    }

    window.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', stopWhenHidden);
    window.addEventListener('pagehide', stop);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', stopWhenHidden);
      window.removeEventListener('pagehide', stop);
      attempt.current++;
      audio.dispose();
    };
  }, [audio, stop, toggle]);

  return (
    <main id="main-content" className="site-width metronome-page" tabIndex={-1}>
      <h1>{title}</h1>
      <div className="metronome-layout">
        <section className="metronome-console" aria-label={copy.tempo}>
          <div className="metronome-console-top">
            <span className="metronome-status" data-playing={status === 'playing'} role="status">{copy[status]}</span>
            <span className="metronome-meter">{beatCount}/4</span>
          </div>
          <div className="metronome-tempo">
            <button type="button" className="metronome-step" disabled={settings.bpm <= minBpm} aria-label={copy.slower}
              onClick={() => configure({ bpm: clampBpm(currentSettings.current.bpm - 1) })}><Icon path={mdiMinus} size={0.87} /></button>
            <label>
              <input type="text" inputMode="numeric" aria-label={`${copy.tempo} (BPM)`} maxLength={3} value={draft ?? settings.bpm}
                onFocus={(event) => event.currentTarget.select()}
                onChange={(event) => { if (/^\d*$/.test(event.target.value)) setDraft(event.target.value); }}
                onBlur={commitTempo} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }} />
              <span>BPM</span>
            </label>
            <button type="button" className="metronome-step" disabled={settings.bpm >= maxBpm} aria-label={copy.faster}
              onClick={() => configure({ bpm: clampBpm(currentSettings.current.bpm + 1) })}><Icon path={mdiPlus} size={0.87} /></button>
          </div>
          <ol className="metronome-beats" style={{ gridTemplateColumns: `repeat(${beatCount}, minmax(0, 1fr))` }}>
            {Array.from({ length: beatCount }, (_, beat) => (
              <li key={beat} data-current={position?.beat.index === beat} data-first={beat === 0}
                aria-current={position?.beat.index === beat ? 'step' : undefined}
                aria-label={locale === 'zh-CN' ? copy.beat.replace('{value}', String(beat + 1)) : `${copy.beat} ${beat + 1}`}>
                <span className="metronome-beat-number">{beat + 1}</span>
                <span className="metronome-beat-steps" aria-hidden="true">
                  {Array.from({ length: subdivision }, (_, step) => (
                    <i key={step} data-current={position?.beat.index === beat && position.step === step} />
                  ))}
                </span>
              </li>
            ))}
          </ol>
          <div className="metronome-actions">
            <button type="button" className="metronome-toggle" onClick={() => void toggle()}>
              <Icon path={playing ? mdiStop : mdiPlay} size={1} />{playing ? copy.stop : copy.start}
            </button>
            <button type="button" className="metronome-tap" onClick={() => {
              const bpm = tapTempo(performance.now());
              if (bpm !== undefined) configure({ bpm });
            }}>{copy.tap}</button>
          </div>
          {error && <p className="metronome-error" role="alert">{copy.error}</p>}
        </section>

        <div className="metronome-options">
          <section className="metronome-option" aria-label={copy.signature}>
            <fieldset>
              <legend>{copy.signature}</legend>
              <div className="metronome-segment">
                {meters.map((meter) => <button type="button" key={meter} aria-pressed={settings.meter === meter}
                  onClick={() => configure({ meter })}>{meter}/4</button>)}
              </div>
              {position && settings.meter !== beatCount && <small>{copy.nextBar}</small>}
            </fieldset>
            <fieldset>
              <legend>{copy.subdivision}</legend>
              <div className="metronome-segment">
                {divisions.map((value, index) => <button type="button" key={value} aria-pressed={settings.subdivision === value}
                  onClick={() => configure({ subdivision: value })}>{copy.subdivisions[index]}</button>)}
              </div>
              {position && settings.subdivision !== subdivision && <small>{copy.nextBeat}</small>}
            </fieldset>
          </section>
          <section className="metronome-option" aria-label={copy.sound}>
            <fieldset>
              <legend>{copy.voice}</legend>
              <div className="metronome-segment">
                {voices.map((voice, index) => <button type="button" key={voice} aria-pressed={settings.voice === voice}
                  onClick={() => configure({ voice })}>{copy.voices[index]}</button>)}
              </div>
            </fieldset>
            <label className="metronome-accent">
              <input type="checkbox" checked={settings.accent} onChange={(event) => configure({ accent: event.target.checked })} />
              {copy.accent}
            </label>
            <div className="metronome-volume">
              <button type="button" className="metronome-mute" aria-label={muted ? copy.unmute : copy.mute} onClick={() => {
                audio.setVolume(muted ? volume / 100 : 0);
                setMuted(!muted);
              }}><Icon path={muted || volume === 0 ? mdiVolumeOff : mdiVolumeMedium} size={0.87} /></button>
              <input type="range" min={0} max={100} value={volume} aria-label={copy.volume} onChange={(event) => {
                const value = Number(event.target.value);
                setVolume(value);
                setMuted(false);
                audio.setVolume(value / 100);
              }} />
              <span>{muted ? 0 : volume}%</span>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
