export type Locale = 'en' | 'zh-CN';

export function localeFromUrl(url: URL): Locale {
  return url.searchParams.get('lang') === 'zh-CN' ? 'zh-CN' : 'en';
}

export function withLocale(url: URL, locale: Locale): URL {
  const localized = new URL(url);

  if (locale === 'zh-CN') {
    localized.searchParams.set('lang', locale);
  } else {
    localized.searchParams.delete('lang');
  }

  return localized;
}

export function localizedHref(
  currentUrl: URL,
  siteRoot: string,
  target: string,
  locale: Locale,
): string {
  const rootUrl = new URL(siteRoot, currentUrl);
  const localized = withLocale(new URL(target, rootUrl), locale);
  return localized.pathname + localized.search + localized.hash;
}
