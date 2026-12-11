import type { ReactNode } from 'react';

/**
 * Unsichtbare Messfläche außerhalb des Layouts für die Messkopien von `useVeitFit`. Inhalt steht in voller Breite
 * (Kinder mit `w-max`), ist für Screenreader und Tastatur unsichtbar (`aria-hidden`, `inert`).
 */
export function VeitMeasureHost({ children }: { children: ReactNode }) {
  return (
    <div className="pointer-events-none invisible fixed top-0 left-0 -z-10 size-0 overflow-hidden" aria-hidden inert>
      {children}
    </div>
  );
}
