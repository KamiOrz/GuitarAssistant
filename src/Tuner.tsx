import { mdiCheck, mdiMicrophoneOutline, mdiStop, mdiVolumeMedium } from '@mdi/js';
import { Icon } from '@mdi/react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Locale } from './locale';
import { guitarStrings, standardTuning, type GuitarString } from './music/guitar';
import { createNotePlayer } from './music/note-player';
import { formatPitch, pitchFrequency } from './music/pitch';
import { createTuningTracker, tunerScale, type TunerReading } from './music/tuner';
import { createTunerInput, type MicStatus } from './music/tuner-input';
import './tuner.css';

const strings = guitarStrings.map((string, index) => ({
  string, pitch: standardTuning[index], name: formatPitch(standardTuning[index]), frequency: pitchFrequency(standardTuning[index]),
}));
const waiting: TunerReading = { kind: 'quiet' };
const referenceTail = 230;
type Voice = 'acoustic' | 'electric';

const copyByLocale = {
  en: {
    standard: 'Standard tuning', strings: 'Six strings', pickString: 'Select a string', calibration: 'A4 = 440 Hz',
    string: 'String', target: 'Target', measured: 'Measured', deviation: 'Deviation', cents: 'cents',
    flatSide: 'Flat', sharpSide: 'Sharp', center: 'In tune',
    start: 'Enable microphone', stop: 'Stop tuning', listen: 'Play reference', stopReference: 'Stop reference',
    voice: 'Reference tone', acoustic: 'Steel-string acoustic', electric: 'Clean electric',
    micOff: 'Mic off', micWaiting: 'Permission pending', micOn: 'Listening', micError: 'Mic unavailable',
    audioError: 'Could not play the reference. Tap to retry.',
    reference: ['Playing reference', 'Pitch readings resume after playback.'],
    holding: ['Last reading', 'Pluck again to update.'],
    states: {
      off: ['Ready to tune', 'Enable the microphone, then pluck the selected string.'],
      requesting: ['Allow microphone access', 'Confirm the browser prompt to start tuning.'],
      denied: ['Microphone access is blocked', 'Allow microphone access in site settings, then try again.'],
      noDevice: ['No microphone found', 'Connect an input and try again.'],
      deviceError: ['Microphone unavailable', 'Check the connection or close another app using the input, then try again.'],
      unsupported: ['Microphone unavailable here', 'Open this page in a supported browser over HTTPS or localhost.'],
      quiet: ['Waiting for a note', 'Pluck the selected string by itself.'],
      settling: ['Reading the note', 'Let the string ring briefly.'],
      flat: ['Flat', 'Tighten slightly, then pluck again.'],
      sharp: ['Sharp', 'Loosen slightly, then pluck again.'],
      tuned: ['In tune', 'Ready for the next string.'],
      wrongPitch: ['Check the string or octave', 'Compare the selected string with its reference tone.'],
    },
  },
  'zh-CN': {
    standard: '标准调弦', strings: '六根弦', pickString: '选一根弦', calibration: 'A4 = 440 Hz',
    string: '弦', target: '目标频率', measured: '实测频率', deviation: '音分偏差', cents: '音分',
    flatSide: '偏低', sharpSide: '偏高', center: '到位',
    start: '开启麦克风', stop: '停止调音', listen: '听参考音', stopReference: '停止参考音',
    voice: '参考音色', acoustic: '钢弦木吉他', electric: '电吉他清音',
    micOff: '麦克风关闭', micWaiting: '等待授权', micOn: '正在监听', micError: '麦克风不可用',
    audioError: '参考音暂时无法播放，请再点一次。',
    reference: ['正在播放参考音', '播完后继续测量琴弦。'],
    holding: ['上次读数', '再拨一次更新。'],
    states: {
      off: ['准备调音', '开启麦克风，再拨响选中的弦。'],
      requesting: ['等待麦克风授权', '在浏览器提示中允许使用麦克风。'],
      denied: ['麦克风权限被拒绝', '在浏览器的网站设置中允许麦克风，再重新开启。'],
      noDevice: ['找不到麦克风', '连接麦克风后重新开启。'],
      deviceError: ['麦克风暂不可用', '检查连接或占用此输入的应用，再重新开启。'],
      unsupported: ['当前页面无法使用麦克风', '用支持麦克风的浏览器打开 HTTPS 或本机地址。'],
      quiet: ['等待拨弦', '单独拨响选中的弦。'],
      settling: ['正在识别', '让琴弦继续响一下。'],
      flat: ['偏低', '稍微拧紧，再拨一次。'],
      sharp: ['偏高', '稍微放松，再拨一次。'],
      tuned: ['到位', '可以检查下一根弦。'],
      wrongPitch: ['核对弦号或八度', '试听参考音，确认拨的是所选弦。'],
    },
  },
} as const;

export function Tuner({ locale, title, siteRoot }: { locale: Locale; title: string; siteRoot: string }) {
  const copy = copyByLocale[locale];
  const [selected, setSelected] = useState<GuitarString>(6);
  const [mic, setMic] = useState<MicStatus>('off');
  const [reading, setReading] = useState<TunerReading>(waiting);
  const [voice, setVoice] = useState<Voice>('acoustic');
  const [referencePlaying, setReferencePlaying] = useState(false);
  const [referenceError, setReferenceError] = useState(false);
  const current = strings.find((entry) => entry.string === selected)!;
  const target = useRef(current.frequency);
  const reference = useRef({ playing: false, request: 0, listenAfter: 0 });
  const [tracker] = useState(createTuningTracker);
  const [player] = useState(() => createNotePlayer(siteRoot, { tuningReference: true }));
  const [input] = useState(() => createTunerInput((status) => {
    tracker.reset();
    setReading(waiting);
    setMic(status);
  }, (estimate) => {
    const now = performance.now();
    if (reference.current.playing || now < reference.current.listenAfter) return;
    setReading(tracker.track(estimate, target.current, now));
  }));

  function resetReading() {
    tracker.reset();
    setReading(waiting);
  }

  function finishReference(request: number) {
    if (reference.current.request !== request) return;

    reference.current.playing = false;
    reference.current.listenAfter = performance.now() + referenceTail;
    setReferencePlaying(false);
    resetReading();
  }

  function stopReference() {
    if (!reference.current.playing) return;
    player.stop();
    finishReference(++reference.current.request);
  }

  function toggleReference() {
    if (reference.current.playing) {
      stopReference();
      return;
    }

    const request = ++reference.current.request;
    reference.current.playing = true;
    setReferencePlaying(true);
    setReferenceError(false);
    resetReading();
    void player.play(current.pitch, voice, () => finishReference(request)).catch(() => {
      if (reference.current.request !== request) return;
      finishReference(request);
      setReferenceError(true);
    });
  }

  useEffect(() => {
    function releasePage() {
      input.stop();
      player.stop();
      reference.current.request++;
      reference.current.playing = false;
      setReferencePlaying(false);
    }

    function stopWhenHidden() {
      if (document.hidden) releasePage();
    }

    document.addEventListener('visibilitychange', stopWhenHidden);
    window.addEventListener('pagehide', releasePage);
    return () => {
      document.removeEventListener('visibilitychange', stopWhenHidden);
      window.removeEventListener('pagehide', releasePage);
      reference.current.request++;
      input.dispose();
      player.dispose();
    };
  }, [input, player]);

  function selectString(string: GuitarString, frequency: number) {
    if (selected === string) return;
    stopReference();
    setReferenceError(false);
    target.current = frequency;
    setSelected(string);
    resetReading();
  }

  const micActive = mic === 'requesting' || mic === 'listening';
  const measured = mic === 'listening' && !referencePlaying && 'cents' in reading ? reading : null;
  const marker = measured && measured.kind !== 'wrongPitch'
    ? measured.kind === 'tuned' ? 0 : Math.max(-tunerScale, Math.min(tunerScale, measured.cents)) : null;
  const state = referencePlaying ? copy.reference : measured?.held ? copy.holding
    : copy.states[mic === 'listening' ? reading.kind : mic];
  const micLabel = mic === 'listening' ? copy.micOn : mic === 'requesting' ? copy.micWaiting
    : mic === 'off' ? copy.micOff : copy.micError;
  const formatHertz = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const stringLabel = (string: GuitarString) => locale === 'zh-CN' ? `${string} ${copy.string}` : `${copy.string} ${string}`;
  const centValue = measured ? Math.round(measured.cents) : null;
  const centsText = centValue === null ? '—' : `${centValue > 0 ? '+' : centValue < 0 ? '−' : ''}${Math.abs(centValue)}`;

  return (
    <main id="main-content" className="site-width tuner-page" tabIndex={-1}>
      <header className="tuner-heading">
        <h1>{title}</h1>
        <p>{copy.standard}<span aria-hidden="true">·</span>{copy.calibration}</p>
      </header>
      <div className="tuner-layout">
        <section className="tuner-console" aria-label={copy.target} data-result={measured?.kind} data-held={measured?.held}>
          <div className="tuner-console-top">
            <span className="tuner-mic-state" data-listening={mic === 'listening'}><i aria-hidden="true" />{micLabel}</span>
            <span>{stringLabel(selected)}</span>
          </div>

          <div className="tuner-face">
            <div className="tuner-note" aria-label={current.name}>
              <span>{current.pitch.letter}</span><sub>{current.pitch.octave}</sub>
            </div>
            <div className="tuner-message" role="status" aria-atomic="true">
              <strong>{measured?.kind === 'tuned' && !measured.held && <Icon path={mdiCheck} size={0.95} aria-hidden="true" />}{state[0]}</strong>
              <span>{state[1]}</span>
            </div>
          </div>

          <div className="tuner-scale" aria-hidden="true">
            <div className="tuner-scale-track">
              <span className="tuner-center-zone" />
              {marker !== null && <b className="tuner-needle" style={{ '--needle': `${marker + tunerScale}%` } as CSSProperties} />}
            </div>
            <div className="tuner-scale-labels"><span>{copy.flatSide}</span><span>{copy.center}</span><span>{copy.sharpSide}</span></div>
          </div>

          <dl className="tuner-readings">
            <div><dt>{copy.target}</dt><dd>{formatHertz.format(current.frequency)}<span>Hz</span></dd></div>
            <div><dt>{copy.measured}</dt><dd>{measured ? formatHertz.format(measured.frequency) : '—'}<span>Hz</span></dd></div>
            <div><dt>{copy.deviation}</dt><dd>{centsText}<span>{copy.cents}</span></dd></div>
          </dl>

          <div className="tuner-actions">
            <button type="button" className="tuner-start" onClick={() => micActive ? input.stop() : void input.start()}>
              <Icon path={micActive ? mdiStop : mdiMicrophoneOutline} size={0.85} aria-hidden="true" />
              {micActive ? copy.stop : copy.start}
            </button>
            <button type="button" className="tuner-reference" onClick={toggleReference} aria-pressed={referencePlaying}>
              <Icon path={referencePlaying ? mdiStop : mdiVolumeMedium} size={0.85} aria-hidden="true" />
              {referencePlaying ? copy.stopReference : copy.listen}
            </button>
          </div>
          {referenceError && <p className="tuner-error" role="alert">{copy.audioError}</p>}
        </section>

        <section className="tuner-strings" aria-labelledby="tuner-strings-title">
          <div className="tuner-strings-heading">
            <h2 id="tuner-strings-title">{copy.pickString}</h2><span>{copy.strings}</span>
          </div>
          <ul>
            {strings.map((entry) => <li key={entry.string}>
              <button type="button" aria-label={`${stringLabel(entry.string)} · ${entry.name}`}
                aria-pressed={entry.string === selected} onClick={() => selectString(entry.string, entry.frequency)}>
                <span className="tuner-string-label">{stringLabel(entry.string)}</span>
                <span className="tuner-string-note">{entry.name}</span>
                <span className="tuner-string-frequency" aria-hidden="true">{formatHertz.format(entry.frequency)} Hz</span>
              </button>
            </li>)}
          </ul>
          <label className="tuner-voice">{copy.voice}
            <select value={voice} onChange={(event) => {
              stopReference();
              setReferenceError(false);
              setVoice(event.target.value === 'electric' ? 'electric' : 'acoustic');
            }}>
              <option value="acoustic">{copy.acoustic}</option><option value="electric">{copy.electric}</option>
            </select>
          </label>
        </section>
      </div>
    </main>
  );
}
