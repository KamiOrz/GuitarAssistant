import {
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
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Fretboard } from './Fretboard';
import { Tuner } from './Tuner';
import { Metronome } from './Metronome';
import { ChordLibrary } from './ChordLibrary';
import { ScalePatterns } from './ScalePatterns';
import { ThreeNoteSequences } from './ThreeNoteSequences';
import { CircleOfFifths } from './CircleOfFifths';
import { ChordPractice } from './ChordPractice';
import { StrumPractice } from './StrumPractice';
import { ArpeggioPractice } from './ArpeggioPractice';
import { FretboardMemory } from './FretboardMemory';
import { JamTrack } from './JamTrack';
import { TechniquePractice } from './TechniquePractice';
import { PracticeRoutine } from './PracticeRoutine';
import { NoteReference } from './NoteReference';
import { IntervalFinder } from './IntervalFinder';
import { ChordProgression } from './ChordProgression';
import { CapoCalculator } from './CapoCalculator';
import { HomeSearch } from './HomeSearch';
import { AccessibilityOptions } from './AccessibilityOptions';
import { localeFromUrl, localizedHref, withLocale, type Locale } from './locale';
import { moreSections, navPages, siteCopy, toolPages, type MoreSection, type NavGroup, type SiteCopy, type ToolPage } from './siteCopy';

type Page = 'home' | 'fretboard' | 'capo' | ToolPage;
type SiteHref = (target: string) => string;

const Glossary = lazy(() => import('./Glossary'));
const SightReading = lazy(() => import('./SightReading'));
const RhythmDrill = lazy(() => import('./RhythmDrill'));
const IntervalDrill = lazy(() => import('./IntervalDrill'));
const ChordDrill = lazy(() => import('./ChordDrill'));
const ScaleDrill = lazy(() => import('./ScaleDrill'));
const KeySignatureDrill = lazy(() => import('./KeySignatureDrill'));
const MelodyDictation = lazy(() => import('./MelodyDictation'));
const MixedQuiz = lazy(() => import('./MixedQuiz'));
const PlayingFeedback = lazy(() => import('./PlayingFeedback'));
const ScorePlayer = lazy(() => import('./ScorePlayer'));
const ChordSheet = lazy(() => import('./ChordSheet'));
const TabEditor = lazy(() => import('./TabEditor'));
const ArrangementEditor = lazy(() => import('./ArrangementEditor'));
const SlowLoop = lazy(() => import('./SlowLoop'));
const RecordingComparison = lazy(() => import('./RecordingComparison'));
const OfflineTools = lazy(() => import('./OfflineTools'));
const VirtualInstruments = lazy(() => import('./VirtualInstruments'));

const quickTools = [
  { key: 'tuner', icon: mdiMicrophoneOutline },
  { key: 'metronome', icon: mdiMetronome },
  { key: 'chords', icon: mdiTableLarge },
  { key: 'capo', icon: mdiMusicNote },
] as const;
const navGroups: NavGroup[] = ['tools', 'fretboard', 'theory', 'practice', 'more'];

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
      header.current?.querySelector<HTMLButtonElement>('.primary-nav .nav-control')?.focus();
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

  function groupMenu(group: NavGroup) {
    const { name, upcoming } = copy.nav.groups[group];
    const pages = navPages[group];
    const isOpen = openGroup === group;
    const isCurrent = pages.some((item) => item === page);

    return (
      <div className="nav-group" key={group}>
        <button
          className="nav-control"
          type="button"
          aria-expanded={isOpen}
          aria-controls={`nav-${group}`}
          data-current={isCurrent}
          onClick={() => setOpenGroup(isOpen ? null : group)}
        >
          {name}
          <Icon path={mdiChevronDown} size={0.75} aria-hidden="true" />
        </button>
        <div id={`nav-${group}`} className="nav-panel" hidden={!isOpen}>
          {(group === 'more' ? (Object.entries(moreSections) as [MoreSection, readonly ToolPage[]][])
            .map(([section, items]) => ({ section, items })) : [{ section: null, items: pages }])
            .map(({ section, items }) => (
              <div className={section ? 'nav-section' : undefined} key={section ?? group}>
                {section && <p className="nav-panel-label" id={`nav-more-${section}`}>{copy.nav.moreSections[section]}</p>}
                <ul className="nav-entries" aria-labelledby={section ? `nav-more-${section}` : undefined}>
                  {section === 'site' && <li><a href={href('#tool-search')} onClick={closeMenus}>
                    {locale === 'en' ? 'Find a tool' : '搜索工具'}
                  </a></li>}
                  {items.map((item) => (
                    <li key={item}>
                      <a href={href(`${item}/`)} onClick={closeMenus} aria-current={page === item ? 'page' : undefined}>
                        {item === 'fretboard' ? copy.fretboardTitle : item === 'capo' ? copy.capo.name : copy.tools[item].name}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          {upcoming?.map((section, index) => (
            <div className="nav-section" key={section.name ?? group}>
              {section.name && <p className="nav-panel-label" id={`nav-${group}-${index}`}>{section.name}</p>}
              <ul className="nav-entries" aria-labelledby={section.name ? `nav-${group}-${index}` : undefined}>
                {section.items.map((item) => (
                  <li key={item} className="nav-unavailable">
                    <span>{item}</span>
                    <span className="development-status">{copy.nav.inDevelopment}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {group === 'more' && (
            <AccessibilityOptions
              copy={copy.accessibility}
              cueSrc={cueSrc}
              reducedMotion={reducedMotion}
              onReducedMotionChange={onReducedMotionChange}
            />
          )}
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
          {navGroups.map(groupMenu)}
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

function Home({ siteRoot, copy, href, locale }: LocalizedProps & Pick<SiteProps, 'siteRoot'> & { locale: Locale }) {
  return (
    <main id="main-content" className="site-width home-grid" tabIndex={-1}>
      <section id="tools" className="quick-tools" aria-labelledby="page-title" tabIndex={-1}>
        <h1 id="page-title">{copy.home.title}</h1>
        <HomeSearch locale={locale} href={href}>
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
        </HomeSearch>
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
        <a className="practice-launch" href={href('sequence/')}>
          {copy.home.openPractice} <Icon path={mdiArrowRight} size={0.95} aria-hidden="true" />
        </a>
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
      {page === 'home' && <Home siteRoot={siteRoot} copy={copy} href={href} locale={locale} />}
      {page === 'fretboard' && <Fretboard locale={locale} title={copy.fretboardTitle} siteRoot={siteRoot} />}
      {page === 'capo' && <CapoCalculator locale={locale} title={copy.capo.name} siteRoot={siteRoot} href={href} />}
      {page === 'tuner' && <Tuner locale={locale} title={copy.tools.tuner.name} siteRoot={siteRoot} />}
      {page === 'metronome' && <Metronome locale={locale} title={copy.tools.metronome.name} />}
      {page === 'chords' && <ChordLibrary locale={locale} title={copy.tools.chords.name} siteRoot={siteRoot} href={href} />}
      {page === 'scales' && <ScalePatterns locale={locale} title={copy.tools.scales.name} siteRoot={siteRoot} href={href} />}
      {page === 'sequence' && <ThreeNoteSequences locale={locale} title={copy.tools.sequence.name} siteRoot={siteRoot} />}
      {page === 'chord-practice' && <ChordPractice locale={locale} title={copy.tools['chord-practice'].name} siteRoot={siteRoot} href={href} />}
      {page === 'strum-practice' && <StrumPractice locale={locale} title={copy.tools['strum-practice'].name} siteRoot={siteRoot} />}
      {page === 'arpeggio-practice' && <ArpeggioPractice locale={locale} title={copy.tools['arpeggio-practice'].name} siteRoot={siteRoot} href={href} />}
      {page === 'fretboard-memory' && <FretboardMemory locale={locale} title={copy.tools['fretboard-memory'].name} siteRoot={siteRoot} />}
      {page === 'jam-track' && <JamTrack locale={locale} title={copy.tools['jam-track'].name} siteRoot={siteRoot} href={href} />}
      {page === 'technique-practice' && <TechniquePractice locale={locale} title={copy.tools['technique-practice'].name} siteRoot={siteRoot} />}
      {page === 'practice-routine' && <PracticeRoutine locale={locale} title={copy.tools['practice-routine'].name} site={copy} href={href} />}
      {page === 'note-reference' && <NoteReference locale={locale} title={copy.tools['note-reference'].name} siteRoot={siteRoot} />}
      {page === 'interval-finder' && <IntervalFinder locale={locale} title={copy.tools['interval-finder'].name} siteRoot={siteRoot} />}
      {page === 'chord-progression' && <ChordProgression locale={locale} title={copy.tools['chord-progression'].name} href={href} />}
      {page === 'glossary' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools.glossary.name}</h1></main>}>
        <Glossary locale={locale} title={copy.tools.glossary.name} siteRoot={siteRoot} href={href} />
      </Suspense>}
      {page === 'sight-reading' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools['sight-reading'].name}</h1></main>}>
        <SightReading locale={locale} title={copy.tools['sight-reading'].name} siteRoot={siteRoot} />
      </Suspense>}
      {page === 'rhythm-drill' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools['rhythm-drill'].name}</h1></main>}>
        <RhythmDrill locale={locale} title={copy.tools['rhythm-drill'].name} />
      </Suspense>}
      {page === 'interval-drill' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools['interval-drill'].name}</h1></main>}>
        <IntervalDrill locale={locale} title={copy.tools['interval-drill'].name} siteRoot={siteRoot} href={href} />
      </Suspense>}
      {page === 'chord-drill' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools['chord-drill'].name}</h1></main>}>
        <ChordDrill locale={locale} title={copy.tools['chord-drill'].name} siteRoot={siteRoot} href={href} />
      </Suspense>}
      {page === 'scale-drill' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools['scale-drill'].name}</h1></main>}>
        <ScaleDrill locale={locale} title={copy.tools['scale-drill'].name} siteRoot={siteRoot} href={href} />
      </Suspense>}
      {page === 'key-signature-drill' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools['key-signature-drill'].name}</h1></main>}>
        <KeySignatureDrill locale={locale} title={copy.tools['key-signature-drill'].name} href={href} />
      </Suspense>}
      {page === 'melody-dictation' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools['melody-dictation'].name}</h1></main>}>
        <MelodyDictation locale={locale} title={copy.tools['melody-dictation'].name} siteRoot={siteRoot} />
      </Suspense>}
      {page === 'mixed-quiz' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools['mixed-quiz'].name}</h1></main>}>
        <MixedQuiz locale={locale} title={copy.tools['mixed-quiz'].name} siteRoot={siteRoot} href={href} />
      </Suspense>}
      {page === 'playing-feedback' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools['playing-feedback'].name}</h1></main>}>
        <PlayingFeedback locale={locale} title={copy.tools['playing-feedback'].name} siteRoot={siteRoot} />
      </Suspense>}
      {page === 'score-player' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools['score-player'].name}</h1></main>}>
        <ScorePlayer locale={locale} title={copy.tools['score-player'].name} siteRoot={siteRoot} />
      </Suspense>}
      {page === 'chord-sheet' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools['chord-sheet'].name}</h1></main>}>
        <ChordSheet locale={locale} title={copy.tools['chord-sheet'].name} href={href} />
      </Suspense>}
      {page === 'tab-editor' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools['tab-editor'].name}</h1></main>}>
        <TabEditor locale={locale} title={copy.tools['tab-editor'].name} siteRoot={siteRoot} />
      </Suspense>}
      {page === 'instruments' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools.instruments.name}</h1></main>}>
        <VirtualInstruments locale={locale} title={copy.tools.instruments.name} siteRoot={siteRoot} />
      </Suspense>}
      {page === 'offline' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools.offline.name}</h1></main>}>
        <OfflineTools locale={locale} title={copy.tools.offline.name} siteRoot={siteRoot} href={href} />
      </Suspense>}
      {page === 'recording' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools.recording.name}</h1></main>}>
        <RecordingComparison locale={locale} title={copy.tools.recording.name} />
      </Suspense>}
      {page === 'slow-loop' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools['slow-loop'].name}</h1></main>}>
        <SlowLoop locale={locale} title={copy.tools['slow-loop'].name} />
      </Suspense>}
      {page === 'arrangement' && <Suspense fallback={<main className="site-width" id="main-content" tabIndex={-1}><h1>{copy.tools.arrangement.name}</h1></main>}>
        <ArrangementEditor locale={locale} title={copy.tools.arrangement.name} siteRoot={siteRoot} />
      </Suspense>}
      {page === 'circle-of-fifths' && <CircleOfFifths locale={locale} title={copy.tools['circle-of-fifths'].name} siteRoot={siteRoot} href={href} />}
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
