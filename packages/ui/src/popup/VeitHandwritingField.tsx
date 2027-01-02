import { PenLine, Undo2 } from 'lucide-react-native';
import { useRef, useState, type ComponentRef } from 'react';
import { View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { VeitButton, VeitIconButton } from '../controls/VeitButton.js';
import { VeitField, type VeitFieldProps } from '../controls/VeitField.js';
import { useCanvasInput, type CanvasInput } from '../core/canvasInput';
import { svgImage } from '../core/svgImage';
import { SPACE } from '../core/theme.js';
import { useVeitTexts, useVeitTheme } from '../core/VeitUiProvider.js';
import { useVeitMeasure } from '../core/VeitStage.js';
import type { VeitPoint } from '../logic/canvasGestures.js';
import { appendText, strokePath } from '../logic/strokes.js';
import { VeitPopup } from './VeitPopup.js';

type Props = Omit<VeitFieldProps, 'multiline' | 'trailing' | 'value' | 'onChangeText'> & {
  value: string;
  onChangeText: (value: string) => void;
  /** Liest ein Bild der Handschrift (PNG als Data-URL); wirft bei einem Fehler. Ohne: gewöhnliches mehrzeiliges Feld. */
  onRecognize?: (imageDataUrl: string) => Promise<string>;
};

/** Mehrzeiliges Feld, in das sich auch mit Stift oder Finger schreiben lässt. */
export function VeitHandwritingField({ onRecognize, value, onChangeText, disabled, ...field }: Props) {
  const texts = useVeitTexts();
  const [open, setOpen] = useState(false);
  return (
    <>
      <VeitField {...field} multiline disabled={disabled} value={value} onChangeText={onChangeText} trailing={onRecognize ? <VeitIconButton icon={PenLine} label={texts.handwriting} disabled={disabled} onPress={() => setOpen(true)} /> : null} />
      {onRecognize && open ? <Pad title={texts.handwriting} onClose={() => setOpen(false)} onImage={async (image) => onChangeText(appendText(value, await onRecognize(image)))} /> : null}
    </>
  );
}

const HEIGHT = 260;

function Pad({ title, onClose, onImage }: { title: string; onClose: () => void; onImage: (image: string) => Promise<void> }) {
  const texts = useVeitTexts();
  const { radius, colors } = useVeitTheme();
  const [box, onLayout] = useVeitMeasure();
  const svg = useRef<Svg>(null);
  const [strokes, setStrokes] = useState<readonly (readonly VeitPoint[])[]>([]);
  return (
    <VeitPopup open onClose={onClose} title={title} size="lg" dirty={strokes.length > 0} save={{ label: texts.apply, disabled: strokes.length === 0, onSave: async () => onImage(await svgImage(svg.current!, Math.round(box?.width ?? 0), HEIGHT)) }}>
      <View onLayout={onLayout} style={{ height: HEIGHT, borderRadius: radius, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }}>
        <Surface onStrokes={setStrokes}>
          {/* Immer schwarz auf weiß: so liest die Erkennung am besten. */}
          <Svg ref={svg} width="100%" height={HEIGHT}>
            <Rect width="100%" height="100%" fill="#ffffff" />
            {strokes.map((stroke, index) => (
              <Path key={index} d={strokePath(stroke)} stroke="#111827" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
            ))}
          </Svg>
        </Surface>
      </View>
      <View style={{ flexDirection: 'row', gap: SPACE[2] }}>
        <VeitButton variant="ghost" icon={Undo2} title={texts.undoStroke} disabled={strokes.length === 0} onPress={() => setStrokes(strokes.slice(0, -1))} />
        <VeitButton variant="ghost" title={texts.clear} disabled={strokes.length === 0} onPress={() => setStrokes([])} />
      </View>
    </VeitPopup>
  );
}

function Surface({ onStrokes, children }: { onStrokes: (update: (strokes: readonly (readonly VeitPoint[])[]) => readonly (readonly VeitPoint[])[]) => void; children: React.ReactNode }) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const writing = useRef<number | null>(null);
  const extend = (id: number, point: VeitPoint) => {
    if (writing.current === id) onStrokes((strokes) => [...strokes.slice(0, -1), [...strokes[strokes.length - 1]!, point]]);
  };
  const input = useRef<CanvasInput>({
    down: (id, _kind, point) => {
      if (writing.current !== null) return;
      writing.current = id;
      onStrokes((strokes) => [...strokes, [point]]);
    },
    move: extend,
    up: () => (writing.current = null),
    cancel: () => (writing.current = null),
    hover: () => undefined,
    context: () => undefined,
    wheel: () => undefined,
    key: () => false,
  });
  return (
    <View ref={ref} {...useCanvasInput(ref, input)} style={{ flex: 1 }}>
      <View pointerEvents="none">{children}</View>
    </View>
  );
}
