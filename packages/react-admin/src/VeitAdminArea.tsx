import { useVeitAuth } from '@veit/react-auth/core';
import { useVeitUiLocale, VeitButton, VeitEmptyState, VeitPage, VeitTabs } from '@veit/ui';
import { Lock } from 'lucide-react-native';
import { View } from 'react-native';
import type { ReactNode } from 'react';
import { adminTexts } from './texts.js';

export type VeitAdminTab<T extends string> = {
  value: T;
  label: string;
  content: ReactNode;
  /** Der Inhalt füllt die Höhe und scrollt selbst (z. B. Karten). */
  fill?: boolean;
};

/**
 * Adminbereich jeder App: nur mit der Admin-Rolle aus dem zentralen Konto, sonst überall dieselbe Meldung. Den Reiter
 * hält die App (`value`, `onChange`), damit er in der Adresse steht.
 */
export function VeitAdminArea<T extends string>({ header, tabs, value, onChange, onHome }: { header?: ReactNode; tabs: readonly VeitAdminTab<T>[]; value: T; onChange: (value: T) => void; onHome: () => void }) {
  const { user } = useVeitAuth();
  const texts = adminTexts(useVeitUiLocale());
  if (!user?.is_admin) {
    return (
      <VeitPage header={header} width="form">
        <VeitEmptyState icon={Lock} title={texts.noAccess} description={texts.noAccessHint} action={<VeitButton title={texts.home} onPress={onHome} />} />
      </VeitPage>
    );
  }
  const tab = tabs.find((entry) => entry.value === value) ?? tabs[0];
  const bar = tabs.length > 1 && tab ? <VeitTabs label={texts.area} value={tab.value} options={tabs} onChange={onChange} /> : null;
  if (!tab?.fill) {
    return (
      <VeitPage header={header}>
        {bar}
        {tab?.content}
      </VeitPage>
    );
  }
  return (
    <View style={{ flex: 1 }}>
      {header}
      {bar}
      <View style={{ flex: 1, minHeight: 0 }}>{tab.content}</View>
    </View>
  );
}
