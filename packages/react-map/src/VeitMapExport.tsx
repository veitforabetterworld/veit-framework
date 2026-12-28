import { exportDocument, exportFileName, VEIT_EXPORT_FORMATS, type VeitExportDocument, type VeitExportFormat, type VeitExportFormatInfo } from '@veit/map/export';
import { SPACE, useVeitToast, useVeitUiLocale, VeitButton } from '@veit/ui';
import { useState } from 'react';
import { View } from 'react-native';
import { mapOutput } from './output';
import { mapTexts } from './texts.js';

/** Fertige Datei, z. B. vom Server. */
export type VeitExportFile = { content: string; fileName: string };
type Built = VeitExportDocument | VeitExportFile;

/**
 * Kartendaten als KML, GPX oder GeoJSON: ein Knopf je Format. `build` läuft erst beim Tippen und darf nachladen;
 * `null` speichert nichts, dann hat `build` den Grund schon gezeigt.
 */
export function VeitMapExport({ build, disabled }: { build: (format: VeitExportFormat) => Built | null | Promise<Built | null>; disabled?: boolean }) {
  const toast = useVeitToast();
  const texts = mapTexts(useVeitUiLocale());
  const [busy, setBusy] = useState<string | null>(null);
  const run = async ({ format, mime }: VeitExportFormatInfo) => {
    setBusy(format);
    try {
      const built = await build(format);
      if (built && 'content' in built) await mapOutput.save(built.content, built.fileName, mime);
      else if (built) await mapOutput.save(exportDocument(built, format), exportFileName(built.name, format), mime);
    } catch {
      toast({ message: texts.exportFailed, tone: 'error' });
    } finally {
      setBusy(null);
    }
  };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: SPACE[2] }}>
      {VEIT_EXPORT_FORMATS.map((info) => (
        <VeitButton key={info.format} variant="secondary" title={info.label} disabled={disabled || busy !== null} busy={busy === info.format} onPress={() => void run(info)} />
      ))}
    </View>
  );
}
