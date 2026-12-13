import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import type { Locale, LocalizedText, Profile, ProfileId } from '@/types';
import { getProfile } from '@/fixtures/shared';

export type Theme = 'light' | 'dark';
const themeKey = 'jiwar.theme';
function initialTheme(): Theme {
  try { return localStorage.getItem(themeKey) === 'dark' ? 'dark' : 'light'; }
  catch { return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'; }
}

// Only a reload of the current demo entry may restore this preference.
// A fresh visit still starts in English; no stay or form data is stored here.
const localeMarker = 'jiwarDemoLocale';
function initialLocale(): Locale {
  try {
    if (history.state?.[localeMarker] !== 'ar') return 'en';
    const [entry] = window.performance?.getEntriesByType?.('navigation') ?? [];
    // A browser can expose the document activation without a timing entry.
    const { navigation } = window as Window & { navigation?: { activation: NavigationActivation | null } };
    const type = entry && 'type' in entry ? entry.type : navigation?.activation?.navigationType;
    if (type === 'reload') return 'ar';
  } catch { /* A restricted browser can still switch languages in memory. */ }
  return 'en';
}

function rememberEntryLocale(rememberArabic: boolean) {
  try {
    const current: unknown = history.state;
    if (!current || typeof current !== 'object' || Array.isArray(current)) return;
    const next: Record<string, unknown> = { ...current };
    if (rememberArabic) {
      if (next[localeMarker] === 'ar') return;
      next[localeMarker] = 'ar';
    } else {
      if (!(localeMarker in next)) return;
      delete next[localeMarker];
    }
    // Keep the router's entry key, index, user state and URL intact.
    history.replaceState(next, '');
  } catch { /* Restoring a display preference is optional. */ }
}

type UIContextValue = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  profileId: ProfileId;
  setProfileId: (id: ProfileId) => void;
  profile: Profile;
};
const UIContext = createContext<UIContextValue | null>(null);

export function UIProvider({ children }: { children: ReactNode }) {
  const [theme, updateTheme] = useState<Theme>(initialTheme);
  const setTheme = useCallback((next: Theme) => {
    updateTheme(next);
    try { localStorage.setItem(themeKey, next); } catch { /* Storage may be blocked. */ }
  }, []);
  const [locale, setLocale] = useState<Locale>(initialLocale);
  const { key: entryKey } = useLocation();
  const [profileId, setProfileId] = useState<ProfileId>('dead-sea');
  useLayoutEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  }, [locale]);
  useLayoutEffect(() => {
    // A non-default demo property does not survive a full reload.
    rememberEntryLocale(locale === 'ar' && profileId === 'dead-sea');
  }, [entryKey, locale, profileId]);
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#101B25' : '#F5F4F0');
    document.querySelector('link[data-jiwar-favicon]')?.setAttribute('href', theme === 'dark' ? '/brand/favicon-dark.svg' : '/brand/favicon.svg');
  }, [theme]);
  const value = useMemo(() => ({ locale, setLocale, theme, setTheme, profileId, setProfileId, profile: getProfile(profileId) }), [locale, profileId, theme, setTheme]);
  return <UIContext.Provider value={value}>{children}</UIContext.Provider>;
}

export function useUI(): UIContextValue {
  const value = useContext(UIContext);
  if (!value) throw new Error('UIProvider is required');
  return value;
}

export function useLocale() {
  const { locale, setLocale } = useUI();
  return {
    locale,
    setLocale,
    dir: locale === 'ar' ? 'rtl' as const : 'ltr' as const,
    t: (text: LocalizedText) => text[locale],
  };
}

export const AppProviders = UIProvider;
