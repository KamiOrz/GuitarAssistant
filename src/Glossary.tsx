import { useEffect, useState } from 'react';
import type { Locale } from './locale';
import { findGlossaryTerms, type TermCategory } from './music/glossary';
import { createRouteAudio } from './music/route-audio';
import { techniqueArticulations, techniquePhrase } from './music/technique-practice';
import './glossary.css';

const copy = {
  en: { search: 'Search terms or symbols', clear: 'Clear search', all: 'All', technique: 'Techniques', notation: 'Notation', theory: 'Theory',
    results: 'Results', example: 'TAB example', play: 'Play example', stop: 'Stop', drill: 'Open TAB practice', tool: 'Open related tool',
    empty: 'No matching terms.', error: 'Audio could not start. Try again.' },
  'zh-CN': { search: '搜索术语或符号', clear: '清除搜索', all: '全部', technique: '技法', notation: '记谱', theory: '乐理',
    results: '搜索结果', example: '六线谱示例', play: '试听示例', stop: '停止', drill: '打开六线谱跟练', tool: '打开相关工具',
    empty: '没有找到对应术语。', error: '暂时无法播放，请重试。' },
} as const;
const categories = ['all', 'technique', 'notation', 'theory'] as const;
const strings = ['e', 'B', 'G', 'D', 'A', 'E'];
const marks = { slide: '/', hammer: 'h', pull: 'p', bend: 'b', vibrato: '~', harmonic: '◇', mute: '×',
  down: '↓', up: '↑', thumb: 'p', index: 'i', middle: 'm', ring: 'a', barre: '▰', release: '◯', shift: '↔' } as const;

export default function Glossary({ locale, title, siteRoot, href }: { locale: Locale; title: string; siteRoot: string; href: (target: string) => string }) {
  const c = copy[locale];
  const language = locale === 'en' ? 0 : 1;
  const [query, setQuery] = useState(() => new URLSearchParams(window.location.search).get('q') ?? '');
  const [category, setCategory] = useState<TermCategory | 'all'>('all');
  const [selection, setSelection] = useState('');
  const [step, setStep] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const [audio] = useState(() => createRouteAudio(siteRoot, (index) => {
    setStep(index);
    if (index === null) setPlaying(false);
  }));
  const results = findGlossaryTerms(query, category === 'all' ? undefined : category);
  const current = results.find((term) => term.id === selection) ?? results[0];
  const phrase = current?.technique ? techniquePhrase(current.technique) : [];

  useEffect(() => () => audio.dispose(), [audio]);

  function resetPlayback() {
    audio.stop();
    setError(false);
  }

  async function play() {
    if (playing) { resetPlayback(); return; }
    setError(false);
    audio.sounds(true, false);
    try {
      if (await audio.start(phrase.map((note) => note.pitch), {
        bpm: 64, subdivision: 2, loop: false, articulations: techniqueArticulations(phrase),
      })) setPlaying(true);
    } catch {
      setError(true);
    }
  }

  return <main className="site-width glossary-page" id="main-content" tabIndex={-1}>
    <h1>{title}</h1>
    <section className="glossary-search">
      <label>{c.search}<input type="search" value={query} placeholder="Palm mute · 闷音 · P.M." onChange={(event) => {
        resetPlayback(); setSelection(''); setQuery(event.target.value);
      }} /></label>
      <button disabled={!query} onClick={() => { resetPlayback(); setQuery(''); setSelection(''); }}>{c.clear}</button>
      <div className="glossary-filters">{categories.map((item) => <button key={item} aria-pressed={category === item}
        onClick={() => { resetPlayback(); setCategory(item); }}>{c[item]}</button>)}</div>
    </section>
    <div className="glossary-layout">
      <section className="note-panel glossary-index" aria-label={c.results}>
        {results.length === 0 && <p role="status">{c.empty}</p>}
        {results.map((term) => <button key={term.id} aria-pressed={term.id === current?.id} onClick={() => { resetPlayback(); setSelection(term.id); }}>
          <strong>{term.name[language]}</strong><span>{term.symbol}</span>
        </button>)}
      </section>
      {current && <section className="note-panel glossary-detail">
        <div className="glossary-term"><div><h2>{current.name[language]}</h2><small>{current.name[1 - language]}</small></div><strong>{current.symbol}</strong></div>
        <p>{current.action[language]}</p>
        <pre>{current.example}</pre>
        {phrase.length > 0 && <>
          <div className="note-head"><h3>{c.example}</h3><button onClick={() => void play()}>{playing ? c.stop : c.play}</button></div>
          <div className="glossary-tab" tabIndex={0} role="region" aria-label={c.example}>
            <table aria-label={c.example}><tbody>{strings.map((string, row) => <tr key={string}><th scope="row">{string}</th>
              {phrase.map((note, column) => <td key={column} data-sounding={column === step}>
                {note.string === row + 1 && <span>{note.fret}{note.action && <small>{marks[note.action]}</small>}</span>}
              </td>)}
            </tr>)}</tbody></table>
          </div>
          {current.technique && <a href={href(`technique-practice/?${new URLSearchParams({ technique: current.technique })}`)}>{c.drill} ↗</a>}
        </>}
        {current.tool && <a href={href(current.tool)}>{c.tool} ↗</a>}
        {error && <p role="alert">{c.error}</p>}
      </section>}
    </div>
  </main>;
}
