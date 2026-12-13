import { createContext, useContext, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { ComponentType, Dispatch, ReactNode, SetStateAction } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { useLocale, useUI } from './providers';

const deviceQuery = '(min-width: 1024px) and (min-height: 690px) and (pointer: fine)';

function subscribeEligibility(listener: () => void) {
  const media = window.matchMedia(deviceQuery);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}
const getEligibility = () => window.matchMedia(deviceQuery).matches;

/** An explicit opt-in, never a different guest route or a new application. */
export function guestPresentationHref(path: string): string {
  const [route, hash] = path.split('#', 2);
  const [pathname, search] = route.split('?', 2);
  if (pathname !== '/guest' && !pathname.startsWith('/guest/')) return path;
  const params = new URLSearchParams(search);
  params.set('view', 'device');
  return pathname + '?' + params.toString() + (hash === undefined ? '' : '#' + hash);
}

type Presentation = {
  requested: boolean;
  framed: boolean;
  eligible: boolean;
  contextRevision: string;
  openDevice: () => void;
  exitDevice: () => void;
};
const PresentationContext = createContext<Presentation | null>(null);

type DraftEntry = { scope: string; value: unknown };
type DraftHistory = {
  key: string;
  pathname: string;
  context: string;
  revision: string;
  entries: Map<string, DraftEntry>;
};
type DraftContextValue = {
  entry: DraftEntry | undefined;
  update: (scope: string, initial: unknown, value: SetStateAction<unknown>) => void;
};
const DraftContext = createContext<DraftContextValue | null>(null);

export function useGuestPresentation(): Presentation {
  const context = useContext(PresentationContext);
  if (!context) throw new Error('GuestPresentationBoundary is required');
  return context;
}

/** Presentation-only drafts survive a host remount or Back/Forward, not a new stay or reload. */
export function useGuestFormDraft<T>(scope: string, initial: T): [T, Dispatch<SetStateAction<T>>] {
  const context = useContext(DraftContext);
  if (!context) throw new Error('GuestPresentationBoundary is required');
  const current = context.entry?.scope === scope ? context.entry.value as T : initial;
  const setDraft: Dispatch<SetStateAction<T>> = value => {
    context.update(scope, initial, value as SetStateAction<unknown>);
  };
  return [current, setDraft];
}

export function GuestPresentationBoundary({ children, Canvas }: {
  children: ReactNode;
  Canvas: ComponentType<{ children: ReactNode }>;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const navigationType = useNavigationType();
  const { profile, profileId } = useUI();
  const eligible = useSyncExternalStore(subscribeEligibility, getEligibility, () => false);
  const params = new URLSearchParams(location.search);
  const requested = params.get('view') === 'device';
  const framed = eligible && requested;

  // The top-level document is the scroll container in standalone mode and
  // surrounds the phone in device mode. Release this scope on any non-guest route.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.add('ji-guest-scroll');
    return () => root.classList.remove('ji-guest-scroll');
  }, []);

  const room = params.get('room') || '';
  const stay = params.get('stay') || '';
  const contextKey = JSON.stringify([
    profileId,
    profile.rooms.includes(room) ? room : profile.room,
    ['active', 'inactive', 'expired', 'error'].includes(stay) ? stay : 'active',
  ]);
  const [history, setHistory] = useState<DraftHistory>(() => ({
    key: location.key, pathname: location.pathname, context: contextKey, revision: crypto.randomUUID(), entries: new Map(),
  }));
  // A replace on the same screen (mode or preview-state toggle) inherits that
  // history entry's draft. A new push starts from its explicit location.state;
  // Back/Forward revisits the original in-memory entry. A new stay/profile
  // invalidates all cached drafts, and leaving /guest unmounts this boundary.
  let activeHistory = history;
  if (history.context !== contextKey || history.key !== location.key || history.pathname !== location.pathname) {
    const entries = history.context === contextKey ? new Map(history.entries) : new Map<string, DraftEntry>();
    if (history.context === contextKey && navigationType === 'REPLACE' && history.pathname === location.pathname) {
      const previous = entries.get(history.key);
      if (previous) entries.set(location.key, previous);
      if (history.key !== location.key) entries.delete(history.key);
    }
    activeHistory = { key: location.key, pathname: location.pathname, context: contextKey, revision: history.context === contextKey ? history.revision : crypto.randomUUID(), entries };
    setHistory(activeHistory);
  }
  function update(scope: string, initial: unknown, value: SetStateAction<unknown>) {
    setHistory(previous => {
      const entry = previous.entries.get(previous.key);
      const oldValue = entry?.scope === scope ? entry.value : initial;
      const nextValue = typeof value === 'function' ? (value as (old: unknown) => unknown)(oldValue) : value;
      const entries = new Map(previous.entries);
      entries.delete(previous.key);
      entries.set(previous.key, { scope, value: nextValue });
      // Bounded, nonpersistent UI history; this is not a record or domain store.
      if (entries.size > 24) entries.delete(entries.keys().next().value!);
      return { ...previous, entries };
    });
  }
  function changeMode(device: boolean) {
    if (device && !eligible) return;
    const next = new URLSearchParams(location.search);
    if (device) next.set('view', 'device');
    else next.delete('view');
    const search = next.toString();
    navigate({ pathname: location.pathname, search: search ? '?' + search : '', hash: location.hash }, {
      replace: true, state: location.state,
    });
  }
  const presentation: Presentation = {
    requested, framed, eligible, contextRevision: activeHistory.revision, openDevice: () => changeMode(true), exitDevice: () => changeMode(false),
  };
  return <PresentationContext.Provider value={presentation}>
    <DraftContext.Provider value={{ entry: activeHistory.entries.get(location.key), update }}>
      {framed ? <Canvas>{children}</Canvas> : children}
    </DraftContext.Provider>
  </PresentationContext.Provider>;
}

type Mirror = { clone: HTMLElement; signature: string };

function mirrorStyles(target: Document) {
  const mirrored = new Map<Element, Mirror>();
  function sync() {
    // The frame has no application boot script, external URL, or message
    // bridge. Vite's dev style tags and production stylesheet links suffice.
    const sources = Array.from(document.head.querySelectorAll<HTMLStyleElement | HTMLLinkElement>('style, link[rel="stylesheet"]'))
      .filter(node => node.tagName === 'STYLE' || new URL((node as HTMLLinkElement).href).origin === window.location.origin);
    const wanted = new Set<Element>(sources);
    for (const [source, mirror] of mirrored) {
      if (!wanted.has(source)) {
        mirror.clone.remove();
        mirrored.delete(source);
      }
    }
    let cursor = target.head.querySelector('base')?.nextSibling ?? null;
    for (const source of sources) {
      const signature = source.outerHTML;
      let mirror = mirrored.get(source);
      if (!mirror || mirror.signature !== signature) {
        const clone = target.importNode(source, true);
        if (source.tagName === 'LINK') (clone as HTMLLinkElement).href = (source as HTMLLinkElement).href;
        if (mirror) {
          if (cursor === mirror.clone) cursor = mirror.clone.nextSibling;
          mirror.clone.remove();
        }
        mirror = { clone, signature };
        mirrored.set(source, mirror);
      }
      if (mirror.clone !== cursor) target.head.insertBefore(mirror.clone, cursor);
      cursor = mirror.clone.nextSibling;
    }
  }
  sync();
  const observer = new MutationObserver(sync);
  observer.observe(document.head, { childList: true, subtree: true, attributes: true, characterData: true });
  // Do not remove styles or the portal host during StrictMode effect replay.
  return () => {
    observer.disconnect();
    for (const { clone } of mirrored.values()) clone.remove();
  };
}

// Native showModal() makes its own document inert, but in an embedded
// document the browser can continue sequential focus into the parent.
// Wrap only the edges of an actual modal's Tab sequence in this viewport.
function containFrameModalTab(target: Document) {
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
    const active = target.activeElement;
    const dialog = active?.closest<HTMLDialogElement>('dialog:modal');
    if (!dialog) return;
    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(
      'a[href], button, input, select, textarea, [tabindex], [contenteditable="true"]',
    )).filter(element => element.tabIndex >= 0 && !element.matches(':disabled') &&
      !element.closest('[inert], [hidden]') && element.getClientRects().length > 0 &&
      target.defaultView?.getComputedStyle(element).visibility === 'visible');
    // Native tab order puts positive tabindex values before ordinary DOM order.
    focusable.sort((a, b) => (a.tabIndex || Number.MAX_SAFE_INTEGER) - (b.tabIndex || Number.MAX_SAFE_INTEGER));
    const first = focusable[0], last = focusable.at(-1);
    if (!first || !last) {
      event.preventDefault();
      return;
    }
    if (event.shiftKey ? active === first || active === dialog : active === last || active === dialog) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };
  target.addEventListener('keydown', onKey, true);
  return () => target.removeEventListener('keydown', onKey, true);
}

/** A genuine CSS viewport, but the same React tree, router and UI provider. */
export function GuestViewport({ width, height, children }: { width: number; height: number; children: ReactNode }) {
  const { locale } = useLocale();
  const { theme } = useUI();
  const frame = useRef<HTMLIFrameElement>(null);
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const title = locale === 'ar' ? 'معاينة تفاعلية لتجربة النزيل على الهاتف' : 'Interactive guest experience on a phone';
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const prepare = () => {
      const doc = element.contentDocument;
      // Ignore the temporary initial about:blank document. A constant srcdoc
      // supplies a standards-mode viewport and never loads another SPA.
      if (!doc || doc.URL !== 'about:srcdoc' || !doc.body || !doc.head) return;
      if (!doc.head.querySelector('base')) {
        const base = doc.createElement('base');
        base.href = window.location.origin + '/';
        doc.head.prepend(base);
      }
      let mount = doc.getElementById('root') as HTMLDivElement | null;
      if (!mount) {
        mount = doc.createElement('div');
        mount.id = 'root';
        doc.body.append(mount);
      }
      setHost(mount);
    };
    // Catch both a document loaded before React's effect and a later load.
    element.addEventListener('load', prepare);
    prepare();
    return () => element.removeEventListener('load', prepare);
  }, []);
  useLayoutEffect(() => {
    if (!host) return;
    const releaseStyles = mirrorStyles(host.ownerDocument);
    const releaseModalTab = containFrameModalTab(host.ownerDocument);
    return () => { releaseModalTab(); releaseStyles(); };
  }, [host]);
  useLayoutEffect(() => {
    if (!host) return;
    const doc = host.ownerDocument;
    doc.documentElement.lang = locale;
    doc.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    doc.documentElement.dataset.theme = theme;
    doc.title = title;
  }, [host, locale, title, theme]);
  return <>
    <iframe ref={frame} srcDoc={'<!doctype html><html class="ji-guest-scroll"><head></head><body></body></html>'} title={title} data-testid="guest-device-frame" width={width} height={height} />
    {host && createPortal(children, host)}
  </>;
}
