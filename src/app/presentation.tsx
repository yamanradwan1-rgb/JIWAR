import { createContext, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';

export type PresentationViewport = '390' | '360' | '393';

type PresentationState = {
  inspection: boolean;
  setInspection: (enabled: boolean) => void;
  viewport: PresentationViewport;
  setViewport: (viewport: PresentationViewport) => void;
};

const PresentationContext = createContext<PresentationState | null>(null);

/** Presentation preferences only: no route mutations, business state or persistence. */
export function PresentationProvider({ children }: { children: ReactNode }) {
  const [inspection, setInspection] = useState(false);
  const [viewport, setViewport] = useState<PresentationViewport>('390');
  const value = useMemo(() => ({ inspection, setInspection, viewport, setViewport }), [inspection, viewport]);
  return <PresentationContext.Provider value={value}>{children}</PresentationContext.Provider>;
}

export function usePresentation() {
  const context = useContext(PresentationContext);
  if (!context) throw new Error('usePresentation must be used within PresentationProvider');
  return context;
}
