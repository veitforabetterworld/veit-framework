import { registerRootComponent } from 'expo';
import type { ComponentType } from 'react';

/** Letzte Zeile von `src/main.tsx`, dem Einstieg von Webseite und App. */
export function startVeitApp(App: ComponentType): void {
  registerRootComponent(App as ComponentType<Record<string, unknown>>);
}
