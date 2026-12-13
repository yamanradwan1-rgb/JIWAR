import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft, Building2, ChevronDown, Globe2, Menu, Moon, PanelLeft, PlayCircle, Sun } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useLocale, useUI } from '@/app/providers';
import { profileList } from '@/fixtures/shared';
import { copy, personas, presentationLabels, presentationRoutes, presentationDestination } from '@/i18n/shared';
import type { LocalizedText, Persona } from '@/types';
import { cx } from '@/lib/format';
import { Button, Drawer, PageHeader } from './ui';

export type NavItem = { to: string; label: LocalizedText; icon?: LucideIcon; end?: boolean; group?: LocalizedText };
type BrandVariant = 'primary' | 'reversed' | 'mono-light' | 'mono-slate';
type BrandLockup = 'locale' | 'horizontal' | 'stacked' | 'mark';
/** Tight outlined artwork with external clear space. Never mirror the identity in RTL. */
export function BrandMark({ compact = false, className, variant = 'mono-light', lockup = 'locale', responsive = false }: {
  compact?: boolean; className?: string; variant?: BrandVariant; lockup?: BrandLockup; responsive?: boolean;
}) {
  const { locale } = useLocale();
  const { theme } = useUI();
  const kind = compact ? 'mark' : lockup;
  const actualVariant = theme === 'dark' && (variant === 'mono-light' || variant === 'primary') ? (variant === 'primary' ? 'reversed' : 'mono-slate') : variant;
  const mono = actualVariant === 'reversed' || actualVariant === 'mono-slate' ? 'mono-slate' : 'mono-light';
  const family = kind === 'mark' ? 'threshold' : kind === 'locale' ? `compact-${locale}` : kind;
  const path = `/brand/${family}-${kind === 'mark' ? mono : actualVariant}.svg`;
  const label = kind === 'horizontal' || kind === 'stacked' ? 'JIWAR | جِوار' : locale === 'ar' ? 'جِوار' : 'JIWAR';
  return <span dir="ltr" className={cx('ji-brand', `ji-brand--${kind}`, `ji-brand--${locale}`, responsive && 'ji-brand--responsive', compact && 'ji-brand--compact', className)}>
    <picture>
      {responsive && kind !== 'mark' && <source media="(max-width: 540px)" srcSet={`/brand/threshold-${mono}.svg`} />}
      <img src={path} alt={label} draggable={false} />
    </picture>
  </span>;
}

export function ThemeSwitcher({ className }: { className?: string }) {
  const { theme, setTheme, locale } = useUI();
  const dark = theme === 'dark';
  const label = dark ? (locale === 'ar' ? 'التبديل إلى المظهر الفاتح' : 'Switch to light theme') : (locale === 'ar' ? 'التبديل إلى المظهر الداكن' : 'Switch to dark theme');
  return <button type="button" className={cx('ji-control', 'ji-theme', className)} data-testid="theme-switcher" aria-label={label} title={label} aria-pressed={dark} onClick={() => setTheme(dark ? 'light' : 'dark')}>{dark ? <Sun size={19} aria-hidden="true"/> : <Moon size={19} aria-hidden="true"/>}</button>;
}

export function LanguageSwitcher({ className }: { className?: string }) {
  const { locale, setLocale } = useLocale();
  return <button type="button" data-testid="language-switcher" className={cx('ji-control', 'ji-language', className)}
    onClick={() => setLocale(locale === 'en' ? 'ar' : 'en')} aria-label={locale === 'en' ? 'Switch to Arabic' : 'Switch to English'}>
    <Globe2 size={17} aria-hidden="true"/><span lang={locale === 'en' ? 'ar' : 'en'}>{locale === 'en' ? 'العربية' : 'EN'}</span>
  </button>;
}
export function LegalFooterLinks() {
  const { locale } = useLocale();
  return <nav className="ji-legal-links" aria-label={locale === 'ar' ? 'المعلومات القانونية' : 'Legal information'} data-testid="legal-footer-links">
    <Link to="/legal">{locale === 'ar' ? 'معلومات العرض' : 'Presentation information'}</Link>
    <Link to="/asset-credits">{locale === 'ar' ? 'حقوق الأصول' : 'Asset credits'}</Link>
  </nav>;
}
export function EntitySwitcher({ className }: { className?: string }) {
  const { locale, profileId, setProfileId } = useUI();
  return <label className={cx('ji-control', 'ji-select-control', 'ji-entity', className)}>
    <Building2 size={16} aria-hidden="true" />
    <select aria-label={copy.profile[locale]} data-testid="profile-switcher" value={profileId} onChange={e => {
      if (e.target.value === 'dead-sea' || e.target.value === 'maison-noura') setProfileId(e.target.value);
    }}>
      {profileList.map(p => <option key={p.id} value={p.id}>{p.shortName[locale]}</option>)}
    </select><ChevronDown size={15} aria-hidden="true" />
  </label>;
}
export function PersonaSwitcher({ className }: { className?: string }) {
  const { locale } = useLocale();
  const location = useLocation();
  const navigate = useNavigate();
  const persona = location.pathname === '/' ? '' : presentationDestination(location.pathname) ?? '';
  return <label className={cx('ji-control', 'ji-select-control', 'ji-persona', className)}>
    <PanelLeft size={16} aria-hidden="true"/>
    <select aria-label={copy.experience[locale]} data-testid="persona-switcher" value={persona} onChange={event => {
      const chosen = event.target.value;
      const destination = presentationRoutes.find(route => route.id === chosen);
      navigate(destination?.to ?? '/');
    }}>
      <option value="">{copy.showcase[locale]}</option>
      {presentationRoutes.map(route => <option key={route.id} value={route.id}>{presentationLabels[route.id][locale]}</option>)}
    </select><ChevronDown size={15} aria-hidden="true"/>
  </label>;
}

/** A single set of direct links, disclosed through a button on narrow displays. */
export function PresentationNav({ className }: { className?: string }) {
  const { t } = useLocale();
  const location = useLocation();
  const active = presentationDestination(location.pathname);
  const listId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => { setExpanded(false); }, [location.key]);
  return <nav className={cx('ji-presentation-nav', className)} data-testid="presentation-nav" aria-label={t(copy.presentationNavigation)}
    onKeyDown={event => {
      if (event.key === 'Escape' && expanded) { event.preventDefault(); event.stopPropagation(); setExpanded(false); trigger.current?.focus(); }
    }} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setExpanded(false);
    }}>
    <button ref={trigger} type="button" className="ji-presentation-overflow ji-control" data-testid="presentation-nav-overflow"
      aria-expanded={expanded} aria-controls={listId} aria-label={active ? `${t(presentationLabels[active])} · ${t(copy.presentationNavigation)}` : t(copy.presentationNavigation)} onClick={() => setExpanded(value => !value)}>
      <span>{active ? t(presentationLabels[active]) : t(copy.experience)}</span><ChevronDown size={15} aria-hidden="true" />
    </button>
    <ul id={listId} className={cx('ji-presentation-links', expanded && 'ji-presentation-links--expanded')}>
      {presentationRoutes.map(route => <li key={route.id}>
        <Link to={route.to} data-testid={'presentation-nav-' + route.id} aria-current={active === route.id ? 'page' : undefined} onClick={() => setExpanded(false)}>{t(presentationLabels[route.id])}</Link>
      </li>)}
    </ul>
  </nav>;
}

function Navigation({ nav, onNavigate }: { nav: readonly NavItem[]; onNavigate?: () => void }) {
  const { t, locale } = useLocale();
  return <nav aria-label={locale === 'ar' ? 'التنقل الرئيسي' : 'Primary navigation'} className="ji-nav">
    {nav.map((item, index) => {
      const Icon = item.icon;
      const group = item.group && (index === 0 || nav[index - 1].group?.en !== item.group.en);
      return <div key={item.to}>{group && item.group && <div className="ji-nav-group">{t(item.group)}</div>}
        <NavLink to={item.to} end={item.end ?? false} className={({isActive}) => cx('ji-nav-link', isActive && 'ji-nav-link--active')} onClick={onNavigate}>
          {Icon && <Icon size={19} aria-hidden="true" />}<span>{t(item.label)}</span>
        </NavLink>
      </div>;
    })}
  </nav>;
}

export type AppShellProps = {
  persona: Persona;
  nav: readonly NavItem[];
  children: ReactNode;
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
};
export function AppShell({ persona, nav, children, title, subtitle, actions, className }: AppShellProps) {
  const { locale, t } = useLocale();
  const { profile } = useUI();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  useEffect(() => { setMobileOpen(false); }, [location.pathname]);
  const sidebar = (mobile = false) => <>
    <Link className="ji-side-brand" to="/" onClick={() => setMobileOpen(false)}><BrandMark variant="reversed" lockup="horizontal"/><span className="ji-side-brand-sub">{t(personas[persona])}</span></Link>
    <div className="ji-property"><div className="ji-property-icon"><Building2 size={20} aria-hidden="true" /></div><div><strong>{t(profile.shortName)}</strong><span>{t(profile.location)}</span></div></div>
    <Navigation nav={nav} onNavigate={mobile ? () => setMobileOpen(false) : undefined} />
    <div className="ji-sidebar-bottom">
      <Link to="/demo" className="ji-nav-link" onClick={() => setMobileOpen(false)}><PlayCircle size={19} aria-hidden="true" />{t(copy.demo)}</Link>
      <Link to="/" className="ji-nav-link" onClick={() => setMobileOpen(false)}><ArrowLeft className="ji-directional" size={19} aria-hidden="true" />{t(copy.showcase)}</Link>
    </div>
  </>;
  return <div className={cx('ji-shell', 'ji-shell--' + persona, className)}>
    <a href="#main-content" className="ji-skip">{locale === 'ar' ? 'انتقل إلى المحتوى' : 'Skip to content'}</a>
    <aside className="ji-sidebar">{sidebar()}</aside>
    <Drawer open={mobileOpen} onClose={() => setMobileOpen(false)} title={t(personas[persona])} className="ji-mobile-nav">{sidebar(true)}</Drawer>
    <div className="ji-shell-body">
      <header className="ji-topbar">
        <PresentationNav />
        <div className="ji-topbar-start">
          <Button variant="ghost" className="ji-mobile-menu ji-icon-button" onClick={() => setMobileOpen(true)} aria-label={t(copy.menu)} aria-expanded={mobileOpen}><Menu size={23} aria-hidden="true" /></Button>
          <span className="ji-topbar-title">{t(personas[persona])}</span>
          <span data-demo-launcher-slot />
        </div>
        <div className="ji-topbar-controls"><ThemeSwitcher /><LanguageSwitcher /></div>
      </header>
      <main className="ji-main" id="main-content">
        {title && <PageHeader title={title} subtitle={subtitle} actions={actions} />}
        {children}
      </main>
      <footer className="ji-shell-footer"><LegalFooterLinks /></footer>
    </div>
  </div>;
}
