import { exportDocument, exportFileName, VEIT_EXPORT_FORMATS, type VeitExportDocument, type VeitExportFormatInfo } from '@veit/map/export';
import { SPACE, useVeitToast, useVeitUiLocale, VeitButton } from '@veit/ui';
import { useState } from 'react';
import { View } from 'react-native';
import { mapOutput } from './output';
import { mapTexts } from './texts.js';

/** Kartendaten als KML, GPX oder GeoJSON: ein Knopf je Format. `build` läuft erst beim Tippen und darf nachladen. */
export function VeitMapExport({ build, disabled }: { build: () => VeitExportDocument | Promise<VeitExportDocument>; disabled?: boolean }) {
  const toast = useVeitToast();
  const texts = mapTexts(useVeitUiLocale());
  const [busy, setBusy] = useState<string | null>(null);
  const run = async ({ format, mime }: VeitExportFormatInfo) => {
    setBusy(format);
    try {
      const document = await build();
      await mapOutput.save(exportDocument(document, format), exportFileName(document.name, format), mime);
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
