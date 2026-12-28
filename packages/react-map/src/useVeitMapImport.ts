import { readImportFile, VEIT_IMPORT_ACCEPT, VeitImportError, type VeitImportDocument } from '@veit/map/import';
import { useVeitToast, useVeitUiLocale } from '@veit/ui';
import { useState } from 'react';
import { mapOutput } from './output';
import { mapTexts } from './texts.js';

/**
 * Kartendaten aus KML, KMZ, GPX oder GeoJSON: `start` öffnet die Dateiauswahl (direkt aus einem Tippen rufen). `onRead`
 * bekommt den Inhalt, benannt nach der Datei, falls er selbst keinen Namen hat, und zeigt eigene Fehler selbst.
 */
export function useVeitMapImport(onRead: (document: VeitImportDocument) => Promise<void>): { start: () => Promise<void>; busy: boolean } {
  const toast = useVeitToast();
  const texts = mapTexts(useVeitUiLocale());
  const [busy, setBusy] = useState(false);
  const start = async () => {
    const file = await mapOutput.pick(VEIT_IMPORT_ACCEPT);
    if (!file) return;
    setBusy(true);
    try {
      const document = await readImportFile(file);
      await onRead({ ...document, name: document.name || file.name.replace(/\.[^.]+$/, '') });
    } catch (error) {
      if (!(error instanceof VeitImportError)) throw error;
      toast({ message: error.code === 'unsupported_format' ? texts.importUnknown : texts.importBroken, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  return { start, busy };
}
