import { useNavigation } from '@react-navigation/native';
import { VeitHeader } from '@veit/ui';
import { useLayoutEffect, type ComponentProps } from 'react';
import { useVeitPage } from './navigation.js';

/** Kopfzeile einer Seite: Zurück überall außer auf der Startseite oder mit eigener Marke (`brand`), der Titel steht auch im Reiter des Browsers. */
export function VeitPageHeader({ onBack, ...header }: ComponentProps<typeof VeitHeader>) {
  const navigation = useNavigation();
  const { back, isHome } = useVeitPage();
  useLayoutEffect(() => navigation.setOptions({ title: header.title }), [navigation, header.title]);
  return <VeitHeader {...header} onBack={onBack ?? (isHome || header.brand ? undefined : () => void back())} />;
}
