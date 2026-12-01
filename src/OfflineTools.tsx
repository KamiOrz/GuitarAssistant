import { mdiCheckCircleOutline, mdiCloudDownloadOutline, mdiContentSaveOutline, mdiRefresh, mdiWifiOff } from '@mdi/js';
import { Icon } from '@mdi/react';
import { useEffect, useRef, useState } from 'react';
import type { Locale } from './locale';

type Pack = { version: string; digest: string; bytes: number; count: number; ready: boolean };
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
type Phase = 'checking' | 'empty' | 'downloading' | 'ready' | 'update' | 'error' | 'unsupported' | 'removing';

const text = {
  en: {
    heading: 'Take the tools offline', detail: 'Download the site once, then open your tools without a connection.',
    checking: 'Checking offline pack…', empty: 'Offline pack not downloaded', downloading: 'Downloading the offline pack…',
    ready: 'Ready for offline use', update: 'Update downloaded', error: 'The offline pack could not be prepared.',
    unsupported: 'Offline downloads need a browser with service workers on HTTPS or localhost. For local development, open the production preview.',
    removing: 'Removing offline pack…', prepare: 'Download offline pack', updateCheck: 'Check for updates', apply: 'Apply update and reload', remove: 'Remove offline pack',
    current: 'Downloaded version', files: 'Static files', size: 'Download size', online: 'Online', offline: 'Offline',
    builtIn: 'Includes built-in audio, scores and practice material.',
    privacy: 'Your recordings, imported files and practice settings stay in their current tabs.',
    install: 'Install Guitar Assistant', installHint: 'If your browser supports it, use its menu to install or add to the Home Screen.',
    removeError: 'The browser could not clear the offline pack. Try again.',
    checked: 'You already have the latest version.',
    links: 'Open a tool', fretboard: 'Interactive fretboard', metronome: 'Metronome', sequence: 'Three-note sequences',
  },
  'zh-CN': {
    heading: '断网也能练琴', detail: '提前下载工具包，离线时可从首页或原地址打开工具。',
    checking: '正在检查离线包…', empty: '尚未下载离线包', downloading: '正在下载离线包…',
    ready: '离线包已就绪', update: '新版已下载', error: '离线包下载失败，可以重试。',
    unsupported: '请使用支持 Service Worker 的浏览器，并通过 HTTPS 或本机地址打开。本地开发时请打开生产预览。',
    removing: '正在清除离线包…', prepare: '下载离线包', updateCheck: '检查更新', apply: '应用更新并刷新', remove: '清除离线包',
    current: '已下载版本', files: '静态文件', size: '下载大小', online: '在线', offline: '离线',
    builtIn: '包含内置音色、曲谱和练习。',
    privacy: '录音、导入的文件及练习参数留在各自页面。',
    install: '安装吉他助手', installHint: '支持安装的浏览器可在菜单中选择安装或添加到主屏幕。',
    removeError: '浏览器未能清除离线包，可以重试。',
    checked: '当前已是最新版本。',
    links: '打开工具', fretboard: '互动指板', metronome: '节拍器', sequence: '三音模进',
  },
} as const;

function askWorker<T>(worker: ServiceWorker, type: 'STATUS' | 'REMOVE'): Promise<T> {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => {
      channel.port1.close();
      reject(new Error('Service worker did not respond'));
    }, 3500);
    channel.port1.onmessage = event => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(event.data);
    };
    worker.postMessage({ type }, [channel.port2]);
  });
}

export default function OfflineTools({ locale, title, siteRoot, href }: {
  locale: Locale; title: string; siteRoot: string; href: (target: string) => string;
}) {
  const copy = text[locale];
  const [phase, setPhase] = useState<Phase>('checking');
  const [pack, setPack] = useState<Pack | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [notice, setNotice] = useState<'removeError' | 'checked' | null>(null);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [checking, setChecking] = useState(false);
  const registration = useRef<ServiceWorkerRegistration | null>(null);
  const unsubscribe = useRef<(() => void) | undefined>(undefined);
  const active = useRef(true);
  const applying = useRef(false);
  const applyTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const scope = new URL(siteRoot, window.location.href);

  function observe(reg: ServiceWorkerRegistration) {
    if (reg === registration.current) return;
    unsubscribe.current?.();
    registration.current = reg;
    const observed = new Set<ServiceWorker>();
    let invocation = 0;

    async function refresh() {
      if (!active.current || registration.current !== reg) return;
      const token = ++invocation;
      if (reg.installing && !observed.has(reg.installing)) {
        observed.add(reg.installing);
        reg.installing.addEventListener('statechange', refresh);
      }
      const current = reg.active;
      if (current) {
        try {
          const status = await askWorker<Pack>(current, 'STATUS');
          if (token !== invocation || !active.current || registration.current !== reg) return;
          setPack(status.ready ? status : null);
          setPhase(reg.waiting ? 'update' : reg.installing ? 'downloading' : status.ready ? 'ready' : 'empty');
        } catch {
          if (token === invocation && active.current && registration.current === reg) setPhase('error');
        }
      } else {
        setPhase(reg.waiting || reg.installing ? 'downloading' : 'error');
      }
    }
    reg.addEventListener('updatefound', refresh);
    navigator.serviceWorker.addEventListener('controllerchange', refresh);
    unsubscribe.current = () => {
      reg.removeEventListener('updatefound', refresh);
      navigator.serviceWorker.removeEventListener('controllerchange', refresh);
      for (const worker of observed) worker.removeEventListener('statechange', refresh);
    };
    void refresh();
  }

  useEffect(() => {
    active.current = true;
    const worker = navigator.serviceWorker;
    function connection() { setOnline(navigator.onLine); }
    function installer(event: Event) { event.preventDefault(); setPrompt(event as InstallPrompt); }
    function installed() { setPrompt(null); }
    function changed() {
      if (applying.current) {
        clearTimeout(applyTimer.current);
        window.location.reload();
      }
    }
    window.addEventListener('online', connection);
    window.addEventListener('offline', connection);
    window.addEventListener('beforeinstallprompt', installer);
    window.addEventListener('appinstalled', installed);
    if (!worker || !import.meta.env.PROD) setPhase('unsupported');
    else {
      worker.addEventListener('controllerchange', changed);
      void worker.getRegistration(scope).then(reg => {
        if (!active.current || registration.current) return;
        if (reg?.scope === scope.href) observe(reg);
        else setPhase('empty');
      }).catch(() => { if (active.current) setPhase('error'); });
    }
    return () => {
      active.current = false;
      clearTimeout(applyTimer.current);
      unsubscribe.current?.();
      registration.current = null;
      window.removeEventListener('online', connection);
      window.removeEventListener('offline', connection);
      window.removeEventListener('beforeinstallprompt', installer);
      window.removeEventListener('appinstalled', installed);
      worker?.removeEventListener('controllerchange', changed);
    };
    // Registration scope remains fixed for the currently mounted page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [siteRoot]);

  async function download() {
    setPhase('downloading');
    setNotice(null);
    try {
      const reg = await navigator.serviceWorker.register(new URL('offline-worker.js', scope), { scope: scope.href, updateViaCache: 'none' });
      if (active.current) {
        if (reg === registration.current) await reg.update();
        else observe(reg);
      }
    } catch { if (active.current) setPhase('error'); }
  }

  async function checkUpdate() {
    const reg = registration.current;
    if (!reg) return;
    setNotice(null);
    setChecking(true);
    try {
      await reg.update();
      if (!reg.waiting && !reg.installing) setNotice('checked');
    } catch { if (active.current) setPhase('error'); }
    finally { if (active.current) setChecking(false); }
  }

  function apply() {
    const waiting = registration.current?.waiting;
    if (!waiting || applying.current) return;
    applying.current = true;
    waiting.postMessage({ type: 'APPLY' });
    applyTimer.current = setTimeout(() => { applying.current = false; setPhase('error'); }, 6500);
  }

  async function remove() {
    const reg = registration.current;
    if (!reg?.active) return;
    setPhase('removing');
    setNotice(null);
    try {
      if (reg.installing || reg.waiting) throw new Error('Update in progress');
      await askWorker(reg.active, 'REMOVE');
      unsubscribe.current?.();
      registration.current = null;
      setPack(null);
      setPhase('empty');
    } catch { setPhase('ready'); setNotice('removeError'); }
  }

  return <main id="main-content" className="site-width offline-tools" tabIndex={-1}>
    <header className="note-head"><h1>{title}</h1><p>{copy.detail}</p></header>
    <div className="offline-layout">
      <section className="note-panel offline-card">
        <div className="offline-head">
          <div className="offline-symbol"><Icon path={pack ? mdiCheckCircleOutline : mdiCloudDownloadOutline} size={1.55} /></div>
          <h2>{copy.heading}</h2>
          <span className="offline-network" data-online={online}>{!online && <Icon path={mdiWifiOff} size={0.73} />}{online ? copy.online : copy.offline}</span>
        </div>
        <p className="offline-status" role="status">{copy[phase]}</p>
        {(phase === 'downloading' || phase === 'removing') && <progress className="offline-progress" aria-label={copy[phase]} />}
        <p className="offline-hint">{copy.builtIn} {copy.privacy}</p>
        {pack && <dl className="offline-meta">
          <div><dt>{copy.current}</dt><dd>{pack.version}</dd></div>
          <div><dt>{copy.files}</dt><dd>{pack.count}</dd></div>
          <div><dt>{copy.size}</dt><dd>{(pack.bytes / 1024 ** 2).toFixed(1)} MB</dd></div>
        </dl>}
        <div className="offline-actions">
          {(phase === 'empty' || (phase === 'error' && !pack)) && <button className="offline-primary" type="button" disabled={!online} onClick={() => void download()}>
            <Icon path={mdiCloudDownloadOutline} size={.83} />{copy.prepare}
          </button>}
          {(phase === 'ready' || (phase === 'error' && pack)) && <>
            <button type="button" disabled={!online || checking} onClick={() => void checkUpdate()}><Icon path={mdiRefresh} size={.8} />{copy.updateCheck}</button>
            <button type="button" disabled={!online || checking} onClick={() => void remove()}>{copy.remove}</button>
          </>}
          {phase === 'update' && <button className="offline-primary" type="button" onClick={apply}>{copy.apply}</button>}
          {prompt && <button type="button" onClick={async () => {
            await prompt.prompt();
            await prompt.userChoice;
            setPrompt(null);
          }}><Icon path={mdiContentSaveOutline} size={.8} />{copy.install}</button>}
        </div>
        {notice && <p className="offline-hint" role="status">{copy[notice]}</p>}
        {pack && !prompt && <p className="offline-hint">{copy.installHint}</p>}
      </section>
      <section className="note-panel offline-links">
        <h2>{copy.links}</h2>
        {(['fretboard', 'metronome', 'sequence'] as const).map(page => <a href={href(`${page}/`)} key={page}>{copy[page]} <span aria-hidden="true">↗</span></a>)}
      </section>
    </div>
  </main>;
}
