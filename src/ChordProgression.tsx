import { useMemo, useState } from 'react';
import type { Locale } from './locale';
import type { Mode } from './music/capo';
import { formatProgression, progressionKeyCandidates, readProgression, transposeProgression, type ProgressionFormat } from './music/chord-progression';
import { keyAt, keys, tonicName } from './music/key-signatures';
import './chord-progression.css';

const words = {
  en: {
    input: 'Original progression', output: 'Transposed progression', mode: 'Mode', major: 'Major', minor: 'Minor', from: 'Original key', to: 'Target key',
    chords: 'Chord names', roman: 'Roman numerals', numbers: 'Nashville numbers', example: 'Load example', swap: 'Swap keys',
    hint: 'For Roman numerals or Nashville numbers, use /3 for scale degree 3 in the bass. Alterations count from the tonic’s major scale.',
    candidates: 'Possible original keys', transpose: 'Transpose', copy: 'Copy result', copied: 'Copied', copyError: 'Copy manually from the result field.',
    invalid: 'Check these symbols', empty: 'Enter a progression to see the result.', shapes: 'Guitar voicings', jam: 'Open in backing tracks',
  },
  'zh-CN': {
    input: '原进行', output: '移调结果', mode: '调式', major: '大调', minor: '小调', from: '原调', to: '目标调',
    chords: '和弦名', roman: '罗马级数', numbers: 'Nashville 数字', example: '载入示例', swap: '交换原调和目标调',
    hint: '罗马级数和 Nashville 数字用 /3 表示第三级低音。升降号以所选主音的自然大调音级为基准。',
    candidates: '原调候选', transpose: '移调', copy: '复制结果', copied: '已复制', copyError: '可从结果框手动复制。',
    invalid: '请检查这些符号', empty: '输入和弦进行即可查看结果。', shapes: '吉他指法', jam: '送入即兴伴奏',
  },
} as const;

const formats: ProgressionFormat[] = ['chords', 'roman', 'numbers'];
const examples = { chords: '| G   D/F♯ | Em   C |', roman: '| I   V/7 | vi   IV |', numbers: '| 1   5/7 | 6m   4 |' };

export function ChordProgression({ locale, title, href }: { locale: Locale; title: string; href: (target: string) => string }) {
  const c = words[locale];
  const [format, setFormat] = useState<ProgressionFormat>('chords');
  const [resultFormat, setResultFormat] = useState<ProgressionFormat>('chords');
  const [text, setText] = useState(examples.chords);
  const [mode, setMode] = useState<Mode>('major');
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(0);
  const [copyStatus, setCopyStatus] = useState<'copied' | 'copyError'>();
  const source = { tonic: tonicName(keyAt(from), mode), mode };
  const target = { tonic: tonicName(keyAt(to), mode), mode };
  const tokens = useMemo(() => readProgression(text, format, { tonic: source.tonic, mode }), [text, format, source.tonic, mode]);
  const candidates = useMemo(() => format === 'chords' ? progressionKeyCandidates(tokens) : [], [format, tokens]);
  const converted = transposeProgression(tokens, source, target);
  const invalid = tokens.filter((token) => token.kind === 'invalid');
  const result = formatProgression(converted, resultFormat, target);
  const chords = converted.flatMap((token) => token.kind === 'chord' ? [token.chord.name] : []);
  const jamText = chords.join(' ');
  const jamQuery = new URLSearchParams({ progression: jamText, key: String(to), mode });

  function changeFormat(value: ProgressionFormat) {
    if (value === format) return;
    setCopyStatus(undefined);
    if (invalid.length === 0) setText(formatProgression(tokens, value, source));
    setFormat(value);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(result);
      setCopyStatus('copied');
    } catch {
      setCopyStatus('copyError');
    }
  }

  function swap() {
    setText(formatProgression(converted, format, target));
    setFrom(to);
    setTo(from);
  }

  function keySelect(label: string, value: number, onChange: (key: number) => void) {
    return <label>{label}<select value={value} onChange={(event) => onChange(Number(event.target.value))}>
      {keys.map((key) => <option value={key.fifths} key={key.fifths}>{tonicName(key, mode)} · {c[mode]}</option>)}
    </select></label>;
  }

  return <main className="site-width chord-progression" id="main-content" tabIndex={-1} onChange={() => setCopyStatus(undefined)}>
    <h1>{title}</h1>
    <section className="progression-routing" aria-label={c.transpose}>
      {keySelect(c.from, from, setFrom)}
      <button onClick={swap} disabled={invalid.length > 0} aria-label={c.swap}>⇄</button>
      {keySelect(c.to, to, setTo)}
      <label>{c.mode}<select value={mode} onChange={(event) => setMode(event.target.value === 'minor' ? 'minor' : 'major')}>
        <option value="major">{c.major}</option><option value="minor">{c.minor}</option>
      </select></label>
    </section>
    <div className="progression-editors">
      <section className="note-panel">
        <div className="note-head"><h2>{c.input}</h2><button onClick={() => { setText(examples[format]); setMode('major'); setFrom(1); setTo(0); setCopyStatus(undefined); }}>{c.example}</button></div>
        <div className="progression-formats">
          {formats.map((item) => <button key={item} aria-pressed={format === item} onClick={() => changeFormat(item)}>{c[item]}</button>)}
        </div>
        <textarea aria-label={c.input} value={text} spellCheck={false} onChange={(event) => setText(event.target.value)} />
        {format !== 'chords' && <small>{c.hint}</small>}
        {invalid.length > 0 && <p className="progression-invalid" role="status">{c.invalid} · {invalid.map((token) => token.text).join('、')}</p>}
        {candidates.length > 0 && <div className="progression-formats"><small>{c.candidates}</small>
          {candidates.map((key) => <button key={key.tonic + key.mode} onClick={() => {
            const signature = keys.find((item) => tonicName(item, key.mode) === key.tonic);
            if (signature) { setFrom(signature.fifths); setMode(key.mode); setCopyStatus(undefined); }
          }}>{key.tonic} {c[key.mode]}</button>)}
        </div>}
      </section>
      <section className="note-panel">
        <div className="note-head"><h2>{c.output}</h2><button disabled={invalid.length > 0 || chords.length === 0} onClick={() => void copy()}>{c.copy}</button></div>
        <div className="progression-formats">
          {formats.map((item) => <button key={item} aria-pressed={resultFormat === item} onClick={() => { setResultFormat(item); setCopyStatus(undefined); }}>{c[item]}</button>)}
        </div>
        <textarea readOnly aria-label={c.output} value={result} placeholder={c.empty} />
        {copyStatus && <small role="status">{c[copyStatus]}</small>}
        {chords.length > 0 && <div className="progression-formats"><small>{c.shapes}</small>
          {[...new Set(chords)].map((symbol) => <a key={symbol} href={href(`chords/?${new URLSearchParams({ chord: symbol })}`)}>{symbol} ↗</a>)}
        </div>}
        {invalid.length === 0 && chords.length > 0 && chords.length <= 16 && jamText.length <= 220 && !tokens.some((token) => token.kind === 'rest') && <a className="progression-jam" href={href(`jam-track/?${jamQuery}`)}>{c.jam} ↗</a>}
      </section>
    </div>
  </main>;
}
