import { createContext, useContext, useLayoutEffect, type ReactNode } from 'react';

/**
 * Visual skin of a dashboard.
 * - `classic`: the original 2026 Obsidian Ruby look (default, unchanged for apps that do not opt in).
 * - `ember`: SomBill "Ember Glass" (2026-12 redesign). A layout opts in by wrapping itself in <SbSkinProvider skin="ember">.
 */
export type SbSkin = 'classic' | 'ember';

const SkinContext = createContext<SbSkin>('classic');

export function useSbSkin(): SbSkin {
  return useContext(SkinContext);
}

/** Provides the skin to every component below and mirrors it on <html data-sb-skin> so portals (modals, toasts) match. */
export function SbSkinProvider({ skin, children }: { skin: SbSkin; children: ReactNode }) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const previous = root.getAttribute('data-sb-skin');
    root.setAttribute('data-sb-skin', skin);
    return () => {
      if (previous) root.setAttribute('data-sb-skin', previous);
      else root.removeAttribute('data-sb-skin');
    };
  }, [skin]);
  return <SkinContext.Provider value={skin}>{children}</SkinContext.Provider>;
}
