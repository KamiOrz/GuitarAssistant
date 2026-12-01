import { mdiArrowRight, mdiClose, mdiMagnify } from '@mdi/js';
import { Icon } from '@mdi/react';
import { useEffect, useRef, useState } from 'react';
import type { Locale } from './locale';
import { searchTools } from './tool-search';

const text = {
  en: { label: 'Find a tool', example: 'Try dominant 7, tab, or tuner', clear: 'Clear search', results: 'Matches', noMatch: 'No matching tool. Try a name or a shorter term.' },
  'zh-CN': { label: '搜索工具', example: '试试属七、六线谱、调音', clear: '清空搜索', results: '个结果', noMatch: '未找到工具。可以换个名称或缩短关键词。' },
};

export function HomeSearch({ locale, href, children }: { locale: Locale; href: (target: string) => string; children: React.ReactNode }) {
  const [query, setQuery] = useState(() => new URL(window.location.href).searchParams.get('q')?.slice(0, 120) ?? '');
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const wording = text[locale];
  const results = searchTools(query, locale);
  const hasQuery = Boolean(query.trim());

  useEffect(() => {
    function focusFromMenu() {
      if (window.location.hash === '#tool-search') input.current?.focus();
    }
    focusFromMenu();
    window.addEventListener('hashchange', focusFromMenu);
    return () => window.removeEventListener('hashchange', focusFromMenu);
  }, []);

  function update(next: string) {
    setQuery(next);
    const address = new URL(window.location.href);
    if (next.trim()) address.searchParams.set('q', next);
    else address.searchParams.delete('q');
    window.history.replaceState(window.history.state, '', address);
  }

  function clear() {
    update('');
    input.current?.focus();
  }

  return <>
    <form role="search" className="home-search" id="tool-search" aria-label={wording.label} onSubmit={event => {
      event.preventDefault();
      if (results[0]) window.location.assign(href(results[0].route));
    }}>
      <label htmlFor="find-tool" className="home-search-label"><Icon path={mdiMagnify} size={1.1} />{wording.label}</label>
      <div className="home-search-field">
        <input ref={input} id="find-tool" type="search" maxLength={120} value={query} placeholder={wording.example}
          onChange={event => update(event.currentTarget.value)}
          onKeyDown={event => {
            if (event.key === 'Escape' && hasQuery) { event.preventDefault(); clear(); }
            if (event.key === 'ArrowDown' && results.length) {
              event.preventDefault(); list.current?.querySelector('a')?.focus();
            }
          }} />
        {hasQuery && <button type="button" aria-label={wording.clear} onClick={clear}><Icon path={mdiClose} size={0.9} /></button>}
      </div>
    </form>
    {hasQuery ? <div className="home-results">
      <p className="search-status" role="status">
        {results.length ? (locale === 'en' ? `${wording.results} · ${results.length}` : `${results.length} ${wording.results}`) : wording.noMatch}
      </p>
      {results.length > 0 && <ul className="tool-list search-list" ref={list} onKeyDown={event => {
        if (event.key === 'Escape') { event.preventDefault(); clear(); }
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          const links = Array.from(list.current?.querySelectorAll('a') ?? []);
          const at = links.indexOf(document.activeElement as HTMLAnchorElement);
          const next = at + (event.key === 'ArrowDown' ? 1 : -1);
          event.preventDefault();
          if (next < 0) input.current?.focus();
          else links[Math.min(links.length - 1, next)]?.focus();
        }
      }}>
        {results.map(result => <li key={result.route}>
          <a href={href(result.route)} className="search-result">
            <div><span className="search-result-label">{result.label}</span><span className="search-result-hint">{result.detail}</span></div>
            <span className="search-result-group">{result.group}</span>
            <Icon path={mdiArrowRight} size={0.9} />
          </a>
        </li>)}
      </ul>}
    </div> : children}
  </>;
}
