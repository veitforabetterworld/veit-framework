import type { ComponentType } from 'react';
import { createRoot } from 'react-dom/client';

/** Letzte Zeile von `src/main.tsx`, dem Einstieg von Webseite und App. */
export function startVeitApp(App: ComponentType): void {
  createRoot(document.getElementById('root')!).render(<App />);
}
