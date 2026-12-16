import { createContext, type ReactNode } from 'react';
import deBundled from '../../locales/de.json';
import { fetchJson } from '../api';

const LocaleContext = createContext<Record<string, string> | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  void fetchJson<Record<string, string>>(`/locales/${'de'}`);
  return <LocaleContext.Provider value={deBundled}>{children}</LocaleContext.Provider>;
}
