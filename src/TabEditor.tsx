import { useEffect, useReducer, useRef, useState } from 'react';
import type { Locale } from './locale';
import type { GuitarString } from './music/guitar';
import { formatPitch } from './music/pitch';
import { rhythmMeters, type RhythmMeter } from './music/rhythm-drill';
import { createTabEditorAudio } from './music/tab-editor-audio';
import { originalTab, readAsciiTab, tabBlankEvent, tabCanUseInstrument, tabDurations, tabHistory, tabLastFret, tabMeasureTicks, tabNoteText, tabStrings, tabStringsOpen, tabTechniques, writeAsciiTab, type TabDocument, type TabDuration, type TabEvent, type TabInstrument, type TabTechnique, type TabTuning } from './music/tab-editor';
import './tab-editor.css';

const words = {
  en: {
    instrument: 'Instrument', acoustic: 'Acoustic guitar', electric: 'Electric guitar', tuning: 'Tuning', standard: 'Standard', dropD: 'Drop D', meter: 'Time signature',
    bpm: 'BPM', undo: 'Undo', redo: 'Redo', demo: 'Load demo', blank: 'New empty TAB', play: 'Play TAB', stop: 'Stop', bar: 'Bar', addBar: 'Add bar',
    removeBar: 'Remove bar', addEvent: 'Add event', removeEvent: 'Remove event', event: 'Event', string: 'String', fret: 'Fret', target: 'Target fret',
    write: 'Write fret', removeNote: 'Remove note', rest: 'Make rest', restName: 'Rest', duration: 'Duration', applyDuration: 'Set duration', technique: 'Technique',
    left: 'Remaining', overflow: 'Over by', ready: 'Bar full', unit: 'quarter-note beats', eighth: 'eighth-note units',
    invalidFret: 'Choose frets within this instrument and a valid technique direction.', instrumentError: 'Some frets are beyond the selected instrument’s range.',
    timing: 'Imported TAB has no confirmed durations. Set each event or confirm the suggested values.', confirm: 'Confirm suggested durations',
    invalidTab: 'Paste six aligned rows with bar lines. Use fret numbers from 0 to 24.', error: 'Could not play this TAB.',
    ascii: 'ASCII TAB', paste: 'Paste ASCII TAB', load: 'Import pasted TAB', copy: 'Copy ASCII', copied: 'Copied', copyError: 'Copy manually from the preview.',
    types: { plain: 'Plain', slide: 'Slide', hammer: 'Hammer-on', pull: 'Pull-off', bend: 'Bend' },
    durations: ['Sixteenth', 'Eighth', 'Dotted eighth', 'Quarter', 'Dotted quarter', 'Half', 'Dotted half', 'Whole'],
  },
  'zh-CN': {
    instrument: '乐器', acoustic: '木吉他', electric: '电吉他', tuning: '调弦', standard: '标准调弦', dropD: 'Drop D', meter: '拍号',
    bpm: 'BPM', undo: '撤销', redo: '重做', demo: '载入示范', blank: '新建空谱', play: '播放六线谱', stop: '停止', bar: '小节', addBar: '添加小节',
    removeBar: '删除小节', addEvent: '添加事件', removeEvent: '删除事件', event: '事件', string: '弦', fret: '品号', target: '目标品',
    write: '写入弦品', removeNote: '删除此弦音', rest: '改为休止', restName: '休止', duration: '时值', applyDuration: '确定时值', technique: '技巧',
    left: '还剩', overflow: '超出', ready: '小节已满', unit: '四分拍', eighth: '个八分音符',
    invalidFret: '请在实际品数内输入，确认技巧方向正确。', instrumentError: '有弦品超出所选琴型的实际品数。',
    timing: '文本 TAB 缺少时值。请逐格设置时值，或确认当前建议时值。', confirm: '确认建议时值',
    invalidTab: '请粘贴六行对齐且带小节线的 TAB，品号范围是 0–24。', error: '暂时无法播放这段六线谱。',
    ascii: 'ASCII TAB', paste: '粘贴 ASCII TAB', load: '导入文本 TAB', copy: '复制 ASCII', copied: '已复制', copyError: '可从预览手动复制。',
    types: { plain: '普通', slide: '滑音', hammer: '击弦', pull: '勾弦', bend: '推弦' },
    durations: ['十六分', '八分', '附点八分', '四分', '附点四分', '二分', '附点二分', '全音符'],
  },
} as const;

const meters = ['4/4', '3/4', '6/8'] as const;
type Point = { bar: number; index: number };
type Issue = 'invalidFret' | 'instrumentError' | 'invalidTab' | 'error' | 'copied' | 'copyError';

export default function TabEditor({ locale, title, siteRoot }: { locale: Locale; title: string; siteRoot: string }) {
  const c = words[locale];
  const [history, dispatch] = useReducer(tabHistory, undefined, () => ({ past: [], present: originalTab(), future: [] }));
  const doc = history.present;
  const [barIndex, setBarIndex] = useState(0);
  const [eventIndex, setEventIndex] = useState(0);
  const [string, setString] = useState<GuitarString>(1);
  const [fret, setFret] = useState('0');
  const [target, setTarget] = useState('2');
  const [technique, setTechnique] = useState<TabTechnique>('plain');
  const [ticks, setTicks] = useState<TabDuration>(12);
  const [paste, setPaste] = useState('');
  const [issue, setIssue] = useState<Issue>();
  const [playing, setPlaying] = useState(false);
  const [cursor, setCursor] = useState<Point | null>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [audio] = useState(() => createTabEditorAudio(siteRoot, setCursor, () => setPlaying(false)));
  const bar = Math.min(barIndex, doc.measures.length - 1);
  const measure = doc.measures[bar];
  const index = Math.min(eventIndex, measure.events.length - 1);
  const item = measure.events[index];
  const selected = item.notes.find((note) => note.string === string);
  const maximum = tabLastFret(doc);
  const meter = rhythmMeters[doc.meter];
  const unknown = doc.measures.some((entry) => entry.events.some((event) => event.unknown));
  const overflow = doc.measures.some((entry) => tabMeasureTicks(entry) > meter.length);

  useEffect(() => () => audio.dispose(), [audio]);
  useEffect(() => {
    setFret(String(selected?.fret ?? 0));
    setTarget(String(selected?.target ?? 2));
    setTechnique(selected?.technique ?? 'plain');
    setTicks(item.ticks);
  }, [item.ticks, selected, bar, index, string]);

  useEffect(() => {
    if (!cursor || !grid.current) return;
    const frame = grid.current;
    const cell = frame.querySelector('th[data-sounding="true"]');
    if (!cell) return;
    const outer = frame.getBoundingClientRect();
    const inner = cell.getBoundingClientRect();
    if (inner.left < outer.left || inner.right > outer.right) frame.scrollLeft += inner.left - outer.left - 52;
  }, [cursor]);

  function stop() {
    audio.stop();
    setPlaying(false);
  }

  function commit(next: TabDocument) {
    stop();
    setIssue(undefined);
    dispatch(next);
  }

  function undo(action: 'undo' | 'redo') {
    stop();
    setIssue(undefined);
    dispatch(action);
  }

  useEffect(() => {
    function key(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'z'
        || (event.target instanceof Element && event.target.closest('input,textarea,[contenteditable]'))) return;
      event.preventDefault();
      undo(event.shiftKey ? 'redo' : 'undo');
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);

  function choose(nextBar: number, nextEvent: number, nextString: GuitarString) {
    setBarIndex(nextBar);
    setEventIndex(nextEvent);
    setString(nextString);
  }

  function setEvent(change: TabEvent) {
    commit({ ...doc, measures: doc.measures.map((entry, j) => j !== bar ? entry : {
      events: entry.events.map((event, k) => k === index ? change : event),
    }) });
  }

  function writeFret() {
    const position = Number(fret);
    const goal = technique === 'plain' ? undefined : Number(target);
    const invalid = !fret.trim() || !Number.isInteger(position) || position < 0 || position > maximum
      || goal !== undefined && (!target.trim() || !Number.isInteger(goal) || goal < 0 || goal > maximum || goal === position
        || (technique === 'hammer' || technique === 'bend') && goal < position || technique === 'pull' && goal > position);
    if (invalid) { setIssue('invalidFret'); return; }
    setEvent({ ...item, notes: [...item.notes.filter((note) => note.string !== string), { string, fret: position, technique, target: goal }] });
  }

  function importText() {
    const imported = readAsciiTab(paste);
    if (!imported) { setIssue('invalidTab'); return; }
    const next = { ...doc, measures: imported.measures, tuning: imported.tuning ?? doc.tuning };
    if (!tabCanUseInstrument(next, next.instrument)) next.instrument = 'electric';
    commit(next);
    setBarIndex(0);
    setEventIndex(0);
    setTicks(12);
  }

  function addEvent() {
    const events = [...measure.events, { ...tabBlankEvent(), ticks }];
    commit({ ...doc, measures: doc.measures.map((entry, j) => j === bar ? { events } : entry) });
    setEventIndex(events.length - 1);
    setFret('0');
    setTechnique('plain');
  }

  function addMeasure() {
    commit({ ...doc, measures: [...doc.measures, { events: [tabBlankEvent()] }] });
    setBarIndex(doc.measures.length);
    setEventIndex(0);
    setTicks(12);
  }

  function loadDemo(empty: boolean) {
    const defaultDoc = originalTab();
    commit(empty ? { ...doc, measures: [{ events: [tabBlankEvent()] }] } : defaultDoc);
    setBarIndex(0);
    setEventIndex(0);
    setString(1);
    setFret('0');
    setTicks(12);
    setTechnique('plain');
  }

  function play() {
    if (playing) { stop(); return; }
    setIssue(undefined);
    setPlaying(true);
    void audio.play(doc).catch(() => { stop(); setIssue('error'); });
  }

  async function copy() {
    try { await navigator.clipboard.writeText(writeAsciiTab(doc)); setIssue('copied'); }
    catch { setIssue('copyError'); }
  }

  function barCapacity(sum: number) {
    const difference = meter.length - sum;
    const unit = doc.meter === '6/8' ? c.eighth : c.unit;
    return difference === 0 ? c.ready : `${difference > 0 ? c.left : c.overflow} ${Math.abs(difference) / meter.unit} ${unit}`;
  }

  return <main className="site-width tab-editor-page" id="main-content" tabIndex={-1}>
    <h1>{title}</h1>
    <section className="note-panel tab-overview">
      <div className="tab-controls">
        <label>{c.instrument}<select value={doc.instrument} onChange={(event) => {
          const instrument = event.target.value as TabInstrument;
          if (!tabCanUseInstrument(doc, instrument)) { setIssue('instrumentError'); return; }
          commit({ ...doc, instrument });
        }}><option value="acoustic">{c.acoustic}</option><option value="electric">{c.electric}</option></select></label>
        <label>{c.tuning}<select value={doc.tuning} onChange={(event) => commit({ ...doc, tuning: event.target.value as TabTuning })}>
          <option value="standard">{c.standard}</option><option value="dropD">{c.dropD}</option></select></label>
        <label>{c.meter}<select value={doc.meter} onChange={(event) => commit({ ...doc, meter: event.target.value as RhythmMeter })}>
          {meters.map((value) => <option key={value}>{value}</option>)}</select></label>
        <label>{c.bpm}<select value={doc.bpm} onChange={(event) => commit({ ...doc, bpm: Number(event.target.value) })}>
          {[48, 60, 72, 84, 96, 108, 120, 144].map((value) => <option key={value}>{value}</option>)}</select></label>
        <button className="tab-main" disabled={!playing && (unknown || overflow)} onClick={play}>{playing ? c.stop : c.play}</button>
      </div>
      <div className="tab-controls">
        <button disabled={!history.past.length} onClick={() => undo('undo')}>{c.undo}</button>
        <button disabled={!history.future.length} onClick={() => undo('redo')}>{c.redo}</button>
        <button onClick={() => loadDemo(true)}>{c.blank}</button><button onClick={() => loadDemo(false)}>{c.demo}</button>
        <button onClick={addMeasure}>{c.addBar}</button>
        <button disabled={doc.measures.length < 2} onClick={() => commit({ ...doc, measures: doc.measures.filter((_, i) => i !== bar) })}>{c.removeBar}</button>
      </div>
      {unknown && <div className="tab-controls"><p className="tab-warning">{c.timing}</p>
        <button onClick={() => commit({ ...doc, measures: doc.measures.map(({ events }) => ({ events: events.map((entry) => ({ ...entry, unknown: false })) })) })}>{c.confirm}</button>
      </div>}
      {issue && <p role={issue === 'copied' ? 'status' : 'alert'}>{c[issue]}</p>}
    </section>

    <section className="note-panel">
      <div className="tab-measures" ref={grid} role="region" aria-label={c.bar} tabIndex={0}>
        {doc.measures.map((entry, b) => <div className="tab-measure" key={b} data-active={b === bar}>
          <h2>{c.bar} {b + 1} <small>{barCapacity(tabMeasureTicks(entry))}</small></h2>
          <table aria-label={`${c.bar} ${b + 1}`}><thead><tr><th scope="col">{c.string}</th>
            {entry.events.map(({ ticks, notes, unknown }, i) => <th scope="col" key={i} data-sounding={cursor?.bar === b && cursor.index === i}>
              {unknown ? '?' : ticks / meter.unit}{notes.length === 0 ? ' · ' + c.restName : ''}
            </th>)}</tr></thead>
            <tbody>{tabStrings.map((line) => <tr key={line}><th scope="row">{line} {formatPitch(tabStringsOpen(doc)[6 - line])}</th>
              {entry.events.map(({ notes }, i) => {
                const note = notes.find((part) => part.string === line);
                return <td key={i} data-sounding={cursor?.bar === b && cursor.index === i}><button aria-label={`${c.bar} ${b + 1} · ${c.event} ${i + 1} · ${c.string} ${line}`}
                  aria-description={note ? tabNoteText(note) : '—'} aria-pressed={b === bar && i === index && line === string} onClick={() => choose(b, i, line)}>{note ? tabNoteText(note) : '—'}</button></td>;
              })}
            </tr>)}</tbody>
          </table>
        </div>)}
      </div>
    </section>

    <section className="note-panel tab-edit">
      <h2>{c.bar} {bar + 1} · {c.event} {index + 1} · {c.string} {string}</h2>
      <div className="tab-controls">
        <label>{c.fret}<input value={fret} onChange={(event) => setFret(event.target.value)} type="number" min={0} max={maximum} /></label>
        <label>{c.technique}<select value={technique} onChange={(event) => setTechnique(event.target.value as TabTechnique)}>
          {tabTechniques.map((value) => <option key={value} value={value}>{c.types[value]}</option>)}</select></label>
        {technique !== 'plain' && <label>{c.target}<input value={target} onChange={(event) => setTarget(event.target.value)} type="number" min={0} max={maximum} /></label>}
        <button className="tab-main" onClick={writeFret}>{c.write}</button>
        <button disabled={!selected} onClick={() => setEvent({ ...item, notes: item.notes.filter((note) => note.string !== string) })}>{c.removeNote}</button>
        <button onClick={() => setEvent({ ...item, notes: [] })}>{c.rest}</button>
      </div>
      <div className="tab-controls">
        <label>{c.duration}<select value={ticks} onChange={(event) => setTicks(Number(event.target.value) as TabDuration)}>
          {tabDurations.map((value, i) => <option key={value} value={value}>{c.durations[i]}</option>)}</select></label>
        <button onClick={() => setEvent({ ...item, ticks, unknown: false })}>{c.applyDuration}</button>
        <button onClick={addEvent}>{c.addEvent}</button>
        <button disabled={measure.events.length < 2} onClick={() => commit({ ...doc, measures: doc.measures.map((entry, j) =>
          j === bar ? { events: entry.events.filter((_, k) => k !== index) } : entry) })}>{c.removeEvent}</button>
      </div>
    </section>

    <section className="note-panel tab-ascii">
      <div className="note-head"><h2>{c.ascii}</h2><button onClick={() => void copy()}>{c.copy}</button></div>
      <pre aria-label={c.ascii}>{writeAsciiTab(doc)}</pre>
      <label>{c.paste}<textarea spellCheck={false} value={paste} onChange={(event) => setPaste(event.target.value)} /></label>
      <div className="tab-controls"><button disabled={!paste.trim()} onClick={importText}>{c.load}</button></div>
    </section>
  </main>;
}
