import {
  mdiArrowLeft,
  mdiArrowRight,
  mdiChevronDown,
  mdiChevronRight,
  mdiClose,
  mdiGuitarPick,
  mdiMenu,
  mdiMetronome,
  mdiMusicNote,
  mdiMicrophoneOutline,
  mdiTableLarge,
} from '@mdi/js';
import { Icon } from '@mdi/react';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Fretboard } from './Fretboard';
import { Tuner } from './Tuner';
import { Metronome } from './Metronome';
import { ChordLibrary } from './ChordLibrary';
import { ScalePatterns } from './ScalePatterns';
import { CapoCalculator } from './CapoCalculator';
import { AccessibilityOptions } from './AccessibilityOptions';
import { localeFromUrl, localizedHref, withLocale, type Locale } from './locale';
import { siteCopy, toolPages, type NavGroup, type SiteCopy, type ToolPage } from './siteCopy';

type Page = 'home' | 'fretboard' | 'capo' | ToolPage;
type SiteHref = (target: string) => string;

const quickTools = [
  { key: 'tuner', icon: mdiMicrophoneOutline },
  { key: 'metronome', icon: mdiMetronome },
  { key: 'chords', icon: mdiTableLarge },
  { key: 'capo', icon: mdiMusicNote },
] as const;

export function isToolPage(page: string | undefined): page is ToolPage {
  return toolPages.some((tool) => tool === page);
}

interface SiteProps {
  page: Page;
  siteRoot: string;
}

interface LocalizedProps {
  copy: SiteCopy;
  href: SiteHref;
}

interface SiteHeaderProps extends LocalizedProps {
  page: Page;
  locale: Locale;
  onLanguageChange: (locale: Locale) => void;
  cueSrc: string;
  reducedMotion: boolean;
  onReducedMotionChange: (reduced: boolean) => void;
}

function SiteHeader({ page, copy, href, locale, onLanguageChange, cueSrc, reducedMotion, onReducedMotionChange }: SiteHeaderProps) {
  const header = useRef<HTMLElement>(null);
  const mobileToggle = useRef<HTMLButtonElement>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState<NavGroup | null>(null);

  function closeMenus() {
    setOpenGroup(null);
    setMobileOpen(false);
  }

  useEffect(() => {
    if (mobileOpen) {
      header.current?.querySelector<HTMLAnchorElement>('.primary-nav a')?.focus();
    }
  }, [mobileOpen]);

  useEffect(() => {
    if (!mobileOpen && openGroup === null) return;

    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) {
        closeMenus();
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;

      if (openGroup !== null) {
        header.current?.querySelector<HTMLButtonElement>(`[aria-controls="nav-${openGroup}"]`)?.focus();
        setOpenGroup(null);
      } else {
        mobileToggle.current?.focus();
        setMobileOpen(false);
      }
    }

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);

    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [mobileOpen, openGroup]);

  function goToTools(event: MouseEvent<HTMLAnchorElement>) {
    closeMenus();

    if (page === 'home' && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      if (window.location.hash !== '#tools') {
        window.history.pushState(null, '', '#tools');
      }
      document.getElementById('tools')?.focus();
    }
  }

  function groupMenu(group: NavGroup) {
    const { name, upcoming } = copy.nav.groups[group];
    const isOpen = openGroup === group;

    return (
      <div className="nav-group">
        <button
          className="nav-control"
          type="button"
          aria-expanded={isOpen}
          aria-controls={`nav-${group}`}
          onClick={() => setOpenGroup(isOpen ? null : group)}
        >
          {name}
          <Icon path={mdiChevronDown} size={0.75} aria-hidden="true" />
        </button>
        <div id={`nav-${group}`} className="nav-panel" hidden={!isOpen}>
          {group === 'fretboard' && (
            <>
              <a href={href('fretboard/')} onClick={closeMenus} aria-current={page === 'fretboard' ? 'page' : undefined}>
                {copy.fretboardTitle}
              </a>
              <a href={href('chords/')} onClick={closeMenus}>{copy.tools.chords.previewLabel}</a>
              <a href={href('scales/')} onClick={closeMenus} aria-current={page === 'scales' ? 'page' : undefined}>{copy.tools.scales.name}</a>
            </>
          )}
          {group === 'more' && (
            <AccessibilityOptions
              copy={copy.accessibility}
              cueSrc={cueSrc}
              reducedMotion={reducedMotion}
              onReducedMotionChange={onReducedMotionChange}
            />
          )}
          {upcoming.length > 0 && <><p className="nav-panel-label">{copy.nav.planned}</p>
          <ul>
            {upcoming.map((item) => <li key={item}>{item}</li>)}
          </ul></>}
        </div>
      </div>
    );
  }

  return (
    <header className="site-header" ref={header}>
      <div className="site-width header-inner">
        <a className="wordmark" href={href('')} aria-label={copy.nav.home}>
          <Icon path={mdiGuitarPick} size={1.8} aria-hidden="true" />
          <span>{copy.brand}</span>
        </a>

        <nav id="site-navigation" className="primary-nav" aria-label={copy.nav.main} data-open={mobileOpen}>
          <a className="nav-control" href={href('#tools')} onClick={goToTools}>{copy.nav.tools}</a>
          {groupMenu('fretboard')}
          {groupMenu('theory')}
          <a
            className="nav-control"
            href={href('sequence/')}
            aria-current={page === 'sequence' ? 'page' : undefined}
            onClick={closeMenus}
          >
            {copy.nav.practice}
          </a>
          {groupMenu('more')}
        </nav>

        <div className="header-actions">
          <div className="locale-switch" role="group" aria-label={copy.nav.language}>
            <button
              type="button"
              lang="en"
              aria-label="English"
              aria-pressed={locale === 'en'}
              onClick={() => onLanguageChange('en')}
            >EN</button>
            <button
              type="button"
              lang="zh-CN"
              aria-label="简体中文"
              aria-pressed={locale === 'zh-CN'}
              onClick={() => onLanguageChange('zh-CN')}
            >中文</button>
          </div>
          <button
            ref={mobileToggle}
            className="mobile-toggle"
            type="button"
            aria-label={mobileOpen ? copy.nav.close : copy.nav.open}
            aria-controls="site-navigation"
            aria-expanded={mobileOpen}
            onClick={() => mobileOpen ? closeMenus() : setMobileOpen(true)}
          >
            <Icon path={mobileOpen ? mdiClose : mdiMenu} size={1.2} aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}

function Home({ siteRoot, copy, href }: LocalizedProps & Pick<SiteProps, 'siteRoot'>) {
  return (
    <main id="main-content" className="site-width home-grid" tabIndex={-1}>
      <section id="tools" className="quick-tools" aria-labelledby="page-title" tabIndex={-1}>
        <h1 id="page-title">{copy.home.title}</h1>
        <h2 className="section-title">{copy.home.quickTools}</h2>
        <ul className="tool-list">
          {quickTools.map(({ key, icon }) => {
            const tool = key === 'capo' ? copy.capo : copy.tools[key];

            return (
              <li key={key}>
                <a className="tool-link" href={href(`${key}/`)} aria-label={tool.previewLabel}>
                  <span className="tool-icon" data-highlight={key === 'tuner'}>
                    <Icon path={icon} size={2.5} aria-hidden="true" />
                  </span>
                  <span className="tool-copy">
                    <span className="tool-name">{tool.name}</span>
                    <span className="tool-description">{tool.hint}</span>
                  </span>
                  <Icon className="tool-chevron" path={mdiChevronRight} size={1.15} aria-hidden="true" />
                </a>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="practice-card" aria-labelledby="practice-title">
        <h2 id="practice-title">{copy.tools.sequence.name}</h2>
        <p className="practice-context">{copy.home.context}</p>
        <ol className="note-groups" aria-label={copy.home.noteGroups}>
          <li>132</li>
          <li>243</li>
          <li>354</li>
        </ol>
        <img
          className="fretboard-preview"
          src={`${siteRoot}fretboard-preview.webp`}
          alt={copy.home.fretboardAlt}
          width={1882}
          height={836}
        />
        <a className="primary-action" href={href('sequence/')}>
          {copy.home.previewPractice} <Icon path={mdiArrowRight} size={1.15} aria-hidden="true" />
        </a>
      </section>
    </main>
  );
}

function ToolPreview({ page, copy, href }: LocalizedProps & { page: ToolPage }) {
  const tool = copy.tools[page];

  return (
    <main id="main-content" className="site-width preview-page" tabIndex={-1}>
      <a className="back-link" href={href('#tools')}>
        <Icon path={mdiArrowLeft} size={0.9} aria-hidden="true" /> {copy.toolPreview.back}
      </a>
      <section className="preview-content" aria-labelledby="page-title">
        <p className="preview-label">{copy.toolPreview.planned}</p>
        <h1 id="page-title">{tool.name}</h1>
        <p>{tool.description}</p>
      </section>
    </main>
  );
}

export function App({ page, siteRoot }: SiteProps) {
  const [locale, setLocale] = useState(() => localeFromUrl(new URL(window.location.href)));
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const copy = siteCopy[locale];

  function href(target: string) {
    return localizedHref(new URL(window.location.href), siteRoot, target, locale);
  }

  function changeLanguage(next: Locale) {
    if (next === locale) return;

    const nextUrl = withLocale(new URL(window.location.href), next);
    window.history.replaceState(window.history.state, '', nextUrl);
    setLocale(next);
  }

  useEffect(() => {
    document.documentElement.lang = locale;
    if (page === 'home') {
      document.title = copy.brand;
    } else {
      const title = page === 'fretboard' ? copy.fretboardTitle : page === 'capo' ? copy.capo.name : copy.tools[page].name;
      document.title = `${title} · ${copy.brand}`;
    }
  }, [copy, locale, page]);

  useEffect(() => {
    if (page === 'home' && window.location.hash === '#tools') {
      document.getElementById('tools')?.scrollIntoView();
    }
  }, [page]);

  return (
    <div className="app-shell" id="top" data-reduced-motion={reducedMotion}>
      <a className="skip-link" href="#main-content">{copy.skipLink}</a>
      <SiteHeader
        page={page}
        copy={copy}
        href={href}
        locale={locale}
        onLanguageChange={changeLanguage}
        cueSrc={`${siteRoot}accessibility-cue.wav`}
        reducedMotion={reducedMotion}
        onReducedMotionChange={setReducedMotion}
      />
      {page === 'home' && <Home siteRoot={siteRoot} copy={copy} href={href} />}
      {page === 'fretboard' && <Fretboard locale={locale} title={copy.fretboardTitle} siteRoot={siteRoot} />}
      {page === 'capo' && <CapoCalculator locale={locale} title={copy.capo.name} siteRoot={siteRoot} href={href} />}
      {page === 'tuner' && <Tuner locale={locale} title={copy.tools.tuner.name} siteRoot={siteRoot} />}
      {page === 'metronome' && <Metronome locale={locale} title={copy.tools.metronome.name} />}
      {page === 'chords' && <ChordLibrary locale={locale} title={copy.tools.chords.name} siteRoot={siteRoot} />}
      {page === 'scales' && <ScalePatterns locale={locale} title={copy.tools.scales.name} siteRoot={siteRoot} />}
      {page === 'sequence' && <ToolPreview page={page} copy={copy} href={href} />}
      <footer className="site-width site-footer">
        <a href={href('')}>{copy.brand}</a>
        <div className="site-footer-links">
          <a href="https://github.com/KamiOrz/GuitarAssistant">GitHub</a>
          <details className="site-douyin">
            <summary>{locale === 'zh-CN' ? '抖音' : 'Douyin'}</summary>
            <div className="site-douyin-content">
              <p>{locale === 'zh-CN' ? '抖音号' : 'Douyin ID'} <bdi>89224504038</bdi></p>
              <a href={`${siteRoot}community/douyin-code.jpg`} target="_blank" rel="noopener noreferrer">
                <img src={`${siteRoot}community/douyin-code.jpg`} width={1080} height={1575} loading="lazy"
                  alt={locale === 'zh-CN' ? '打开吉他助手抖音二维码原图' : 'Open the full-size Guitar Assistant Douyin code'} />
              </a>
            </div>
          </details>
        </div>
      </footer>
    </div>
  );
}
