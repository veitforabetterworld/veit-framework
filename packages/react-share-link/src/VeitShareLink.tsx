import { SPACE, useVeitUiLocale, VeitButton, VeitCopyField } from '@veit/ui';
import { QrCode } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { encode } from 'uqr';

const TEXTS = { de: { show: 'QR-Code anzeigen', hide: 'QR-Code verbergen' }, en: { show: 'Show QR code', hide: 'Hide QR code' } };

/** Link zum Kopieren und Teilen, auf Wunsch als QR-Code. */
export function VeitShareLink({ label, url, hint }: { label: string; url: string; hint?: string }) {
  const texts = TEXTS[useVeitUiLocale().toLowerCase().startsWith('de') ? 'de' : 'en'];
  const [qr, setQr] = useState(false);
  return (
    <View style={{ gap: SPACE[3] }}>
      <VeitCopyField label={label} value={url} hint={hint} share />
      <VeitButton variant="secondary" icon={QrCode} title={qr ? texts.hide : texts.show} expanded={qr} onPress={() => setQr(!qr)} />
      {qr ? (
        // Immer dunkel auf weiß mit Rand, sonst erkennen ihn viele Kameras nicht.
        <View accessibilityRole="image" accessibilityLabel={`QR: ${label}`} style={{ alignSelf: 'center', padding: SPACE[4], backgroundColor: '#ffffff', borderRadius: 8 }}>
          <QrPath value={url} />
        </View>
      ) : null}
    </View>
  );
}

function QrPath({ value }: { value: string }) {
  const { data, size } = encode(value, { border: 0 });
  const d = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ''))).join('');
  return (
    <Svg width={200} height={200} viewBox={`0 0 ${size} ${size}`}>
      <Path d={d} fill="#000000" />
    </Svg>
  );
}
