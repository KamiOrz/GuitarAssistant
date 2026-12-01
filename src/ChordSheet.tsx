import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import type { Locale } from './locale';
import { keyTonics } from './music/capo';
import { chordSheetKey, chordSheetRuns, originalChordSheet, readChordSheet, transposeChordSheet } from './music/chord-sheet';
import './chord-sheet.css';

const words = {
  en: {
    source: 'Original ChordPro', preview: 'Lead sheet', open: 'Open file', example: 'Load original example', print: 'Print sheet',
    copy: 'Copy transposed text', done: 'Copied', copyError: 'Clipboard unavailable. Download the ChordPro instead.', download: 'Download ChordPro',
    from: 'Original key', target: 'Target key', key: 'Key', scroll: 'Start scrolling', pause: 'Pause scrolling', top: 'Back to top', speed: 'Scroll speed',
    fileError: 'This file could not be read as UTF-8 text.', size: 'Choose a text file under 1 MB.', empty: 'Paste ChordPro to preview the sheet.',
    chart: 'Untitled chord sheet', verse: 'Verse', chorus: 'Chorus', bridge: 'Bridge', tab: 'TAB', grid: 'Chord grid',
  },
  'zh-CN': {
    source: 'ChordPro 原文', preview: '弹唱预览', open: '打开文件', example: '载入原创示范', print: '打印歌词谱',
    copy: '复制移调文本', done: '已复制', copyError: '无法访问剪贴板，可下载 ChordPro。', download: '下载 ChordPro',
    from: '原调', target: '目标调', key: '调', scroll: '开始滚动', pause: '暂停滚动', top: '回到顶部', speed: '滚动速度',
    fileError: '无法以 UTF-8 文本读取文件。', size: '请选择 1 MB 以内的文本文件。', empty: '粘贴 ChordPro 即可预览。',
    chart: '未命名歌词谱', verse: '主歌', chorus: '副歌', bridge: '桥段', tab: 'TAB', grid: '和弦格',
  },
} as const;

function LyricsLine({ value, href }: { value: string; href: (target: string) => string }) {
  return <p className="sheet-lyrics">{chordSheetRuns(value).map(({ text, chord, annotation }, i) => {
    if (!chord && !annotation) return <Fragment key={i}>{text}</Fragment>;
    const alignment = /^(\s*\S+\s?)([\s\S]*)$/u.exec(text);
    const lead = alignment?.[1] ?? text;
    const remaining = alignment?.[2] ?? '';
    return <Fragment key={i}>
      <span className="sheet-aligned">
        {chord && !/^N\.?C\.?$/iu.test(chord)
          ? <a href={href(`chords/?${new URLSearchParams({ chord })}`)} target="_blank" rel="noopener noreferrer">{chord}</a>
          : <small>{chord ?? annotation}</small>}
        <span>{lead || ' '}</span>
      </span>{remaining}
    </Fragment>;
  })}</p>;
}

export default function ChordSheet({ locale, title, href }: { locale: Locale; title: string; href: (target: string) => string }) {
  const c = words[locale];
  const [sourceText, setSourceText] = useState(originalChordSheet);
  const [sourceKey, setSourceKey] = useState<string>();
  const [targetKey, setTargetKey] = useState<string>();
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(32);
  const [status, setStatus] = useState<'done' | 'copyError' | 'fileError' | 'size'>();
  const pane = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const fileId = useRef(0);
  const detected = useMemo(() => chordSheetKey(sourceText), [sourceText]) ?? { tonic: 'C', mode: 'major' as const };
  const original = { tonic: sourceKey ?? detected.tonic, mode: detected.mode };
  const target = { tonic: targetKey ?? original.tonic, mode: detected.mode };
  const converted = useMemo(() => transposeChordSheet(sourceText, { tonic: original.tonic, mode: original.mode },
    { tonic: target.tonic, mode: target.mode }), [sourceText, original.tonic, original.mode, target.tonic, target.mode]);
  const lines = useMemo(() => readChordSheet(converted), [converted]);
  const name = lines.find(({ kind }) => kind === 'title')?.value || c.chart;

  useEffect(() => {
    if (!running || !pane.current) return;
    const container = pane.current;
    let previous: number | undefined;
    let carry = 0;
    let frame = 0;
    const tick = (now: number) => {
      if (previous !== undefined) carry += speed * Math.min(100, now - previous) / 1000;
      previous = now;
      const step = Math.floor(carry);
      carry -= step;
      if (step) container.scrollTop += step;
      if (container.scrollTop >= container.scrollHeight - container.clientHeight - 1) {
        setRunning(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, speed]);

  function replace(text: string) {
    setSourceText(text);
    setSourceKey(undefined);
    setTargetKey(undefined);
    setRunning(false);
    if (pane.current) pane.current.scrollTop = 0;
  }

  async function open(file?: File) {
    if (!file) return;
    const current = ++fileId.current;
    setStatus(undefined);
    if (file.size > 1024 * 1024) { setStatus('size'); return; }
    try {
      const decoder = new TextDecoder('utf-8', { fatal: true });
      const text = decoder.decode(await file.arrayBuffer());
      if (current === fileId.current) replace(text);
    } catch {
      if (current === fileId.current) setStatus('fileError');
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([converted], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name.replace(/[\\/:*?"<>|]/gu, ' ').trim() + '.cho';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copy() {
    try { await navigator.clipboard.writeText(converted); setStatus('done'); }
    catch { setStatus('copyError'); }
  }

  const keyOptions = [...new Set([...keyTonics, detected.tonic, original.tonic, target.tonic])];
  const modeSuffix = detected.mode === 'minor' ? 'm' : '';
  const hasSourceKey = lines.some(({ kind }) => kind === 'key');

  return <main className="site-width chord-sheet-page" id="main-content" tabIndex={-1}>
    <h1>{title}</h1>
    <section className="note-panel sheet-toolbar">
      <div className="sheet-controls">
        <input hidden type="file" ref={input} accept=".cho,.chopro,.chordpro,.crd,.pro,.txt,text/plain" onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = '';
          void open(chosen);
        }} />
        <button onClick={() => input.current?.click()}>{c.open}</button>
        <button onClick={() => { fileId.current++; setStatus(undefined); replace(originalChordSheet); }}>{c.example}</button>
        <label>{c.from}<select value={original.tonic} onChange={(event) => { setStatus(undefined); setSourceKey(event.target.value); }}>
          {keyOptions.map((key) => <option key={key} value={key}>{key}{modeSuffix}</option>)}</select></label>
        <label>{c.target}<select value={target.tonic} onChange={(event) => { setStatus(undefined); setTargetKey(event.target.value); }}>
          {keyOptions.map((key) => <option key={key} value={key}>{key}{modeSuffix}</option>)}</select></label>
      </div>
      <div className="sheet-controls">
        <button className="sheet-main" disabled={!sourceText.trim()} onClick={download}>{c.download}</button>
        <button disabled={!sourceText.trim()} onClick={() => void copy()}>{c.copy}</button>
        <button disabled={!sourceText.trim()} onClick={() => { setRunning(false); window.print(); }}>{c.print}</button>
      </div>
      {status && <small role="status">{c[status]}</small>}
    </section>
    <div className="sheet-layout">
      <section className="note-panel sheet-editor">
        <h2>{c.source}</h2>
        <textarea spellCheck={false} aria-label={c.source} value={sourceText} onChange={(event) => {
          fileId.current++; setSourceText(event.target.value); setStatus(undefined);
        }} />
      </section>
      <section className="note-panel sheet-view">
        <div className="note-head sheet-screen"><h2>{c.preview}</h2>
          <div className="sheet-controls">
            <label>{c.speed}<select value={speed} onChange={(event) => setSpeed(Number(event.target.value))}>
              {[14, 22, 32, 46, 64, 90].map((value) => <option key={value} value={value}>{value} px/s</option>)}</select></label>
            <button disabled={!sourceText.trim()} onClick={() => setRunning(!running)}>{running ? c.pause : c.scroll}</button>
            <button onClick={() => { setRunning(false); if (pane.current) pane.current.scrollTop = 0; }}>{c.top}</button>
          </div>
        </div>
        <div ref={pane} tabIndex={0} className="sheet-paper" aria-label={c.preview}>
          {!sourceText.trim() && <p>{c.empty}</p>}
          {!!sourceText.trim() && !hasSourceKey && <p className="sheet-key">{c.key} · {target.tonic}{modeSuffix}</p>}
          {lines.map(({ kind, raw, section, value }, i) => {
            if (kind === 'title') return <h2 key={i}>{value}</h2>;
            if (kind === 'subtitle' || kind === 'comment') return <p key={i} className={`sheet-${kind}`}>{value}</p>;
            if (kind === 'key') return <p key={i} className="sheet-key">{c.key} · {value}</p>;
            if (kind === 'section') return <h3 key={i} className="sheet-section" data-section={section}>{value || (section && c[section])}</h3>;
            if (kind === 'literal') return <pre key={i}>{raw || ' '}</pre>;
            if (kind === 'blank' && i < lines.length - 1) return <div className="sheet-blank" key={i} aria-hidden="true" />;
            if (kind === 'lyrics') return <div data-section={section} key={i}><LyricsLine value={raw} href={href} /></div>;
            return null;
          })}
        </div>
      </section>
    </div>
  </main>;
}
