import { createContext, useContext, useEffect, useId, type ReactNode } from 'react';

/**
 * „Zurück zur Übersicht“ eines Abschnitts (`VeitSectionLayout narrow="hub"`, kompakt): Der erste `VeitPanel` mit
 * Titel im Abschnitt übernimmt den Knopf als `leading` vor seinem Titel, statt dass er eine eigene Zeile darüber
 * bekommt. `owner` merkt sich, wer ihn hat (der erste in Baumreihenfolge); übernimmt ihn keiner, zeigt das Layout die
 * eigene Zeile.
 */
export type VeitSectionBack = {
  button: ReactNode;
  owner: { current: string | null };
};

const VeitSectionBackContext = createContext<VeitSectionBack | null>(null);

export function VeitSectionBackProvider({ value, children }: { value: VeitSectionBack | null; children: ReactNode }) {
  return <VeitSectionBackContext.Provider value={value}>{children}</VeitSectionBackContext.Provider>;
}

/**
 * Für `VeitPanel` (mit Titel): der Zurück-Knopf, wenn dieser Panel ihn übernimmt, sonst `null`. Kinder des Panels
 * sollen ihn nicht noch einmal übernehmen: Der Panel reicht `null` weiter (`VeitSectionBackProvider value={null}`).
 */
export function useVeitSectionBack(active: boolean): ReactNode {
  const back = useContext(VeitSectionBackContext);
  const id = useId();
  if (back != null && active && back.owner.current == null) back.owner.current = id;
  const mine = back != null && active && back.owner.current === id;
  useEffect(() => {
    if (!mine || back == null) return;
    return () => {
      if (back.owner.current === id) back.owner.current = null;
    };
  }, [mine, back, id]);
  return mine ? back.button : null;
}

/** Liegt ein Zurück-Knopf an (für `VeitPanel`, um ihn für Kinder abzuschalten)? */
export function useVeitSectionBackPresent(): boolean {
  return useContext(VeitSectionBackContext) != null;
}
