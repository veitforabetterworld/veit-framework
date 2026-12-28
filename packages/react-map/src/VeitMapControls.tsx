import { BUILTIN_BASEMAPS, getMapConfig, type BasemapDefinition } from '@veit/map';
import { useVeitTheme, useVeitUiLocale, VeitList, VeitListItem, VeitPopup, VeitToolbar, type VeitIconType, type VeitTool } from '@veit/ui';
import { LocateFixed, Map as MapIcon, Minus, Navigation2, Plus } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Image, Platform, View } from 'react-native';
import { basemapText } from './basemapTexts.js';
import type { VeitMapController } from './controller.js';
import { mapTexts } from './texts.js';
import { useMovingMap } from './useMapController.js';
import type { VeitMapLocation } from './useVeitMapLocation.js';

export type VeitMapControlsProps = {
  map: VeitMapController;
  /** Knopf „Mein Standort“, aus `useVeitMapLocation`. */
  location?: Pick<VeitMapLocation, 'locate' | 'locating'>;
  /** Knopf für den Kartenhintergrund. Merken ist Sache der App. */
  basemap?: { value: string; onChange: (id: string) => void; basemaps?: readonly BasemapDefinition[] };
  /** Weitere Knöpfe über den eingebauten. */
  tools?: readonly VeitTool[];
};

/** Kartenknöpfe untereinander, z. B. in `topEnd` von `VeitWorkspace`. Wird es eng, rücken Zoom und Weiteres in „Mehr“. */
export function VeitMapControls({ map, location, basemap, tools = [] }: VeitMapControlsProps) {
  const texts = mapTexts(useVeitUiLocale());
  const [choosing, setChoosing] = useState(false);
  const compass = useMemo(() => compassIcon(map), [map]);
  const all: VeitTool[] = [
    ...tools,
    ...(basemap ? [{ id: 'basemap', group: 'map', label: texts.basemap, icon: MapIcon, onPress: () => setChoosing(true), priority: 3 }] : []),
    { id: 'north', group: 'view', label: texts.north, icon: compass, onPress: () => map.move({ bearing: 0, pitch: 0 }), priority: 2 },
    ...(location ? [{ id: 'locate', group: 'view', label: texts.locate, icon: LocateFixed, onPress: () => void location.locate(), busy: location.locating, priority: 4 }] : []),
    { id: 'in', group: 'zoom', label: texts.zoomIn, icon: Plus, onPress: () => map.zoomBy(1), priority: 1 },
    { id: 'out', group: 'zoom', label: texts.zoomOut, icon: Minus, onPress: () => map.zoomBy(-1), priority: 1 },
  ];
  return (
    <>
      <VeitToolbar label={texts.controls} tools={all} vertical />
      {basemap ? (
        <VeitPopup open={choosing} onClose={() => setChoosing(false)} title={texts.basemap}>
          <VeitBasemapList
            {...basemap}
            map={map}
            onChange={(id) => {
              basemap.onChange(id);
              setChoosing(false);
            }}
          />
        </VeitPopup>
      ) : null}
    </>
  );
}

/** Nadel, die immer nach Norden zeigt. */
function compassIcon(map: VeitMapController): VeitIconType {
  return function Compass(props) {
    const turn = useMovingMap(map, (view) => Math.round(view?.bearing ?? 0));
    return (
      <View style={{ transform: [{ rotate: `${-turn}deg` }] }}>
        <Navigation2 {...props} />
      </View>
    );
  } as VeitIconType;
}

/** Hintergründe mit Vorschaubild; die Flurkarte zeigt die des Bundeslands in der Kartenmitte. */
export function VeitBasemapList({ map, value, onChange, basemaps = BUILTIN_BASEMAPS }: { map: VeitMapController; value: string; onChange: (id: string) => void; basemaps?: readonly BasemapDefinition[] }) {
  const locale = useVeitUiLocale();
  const { colors, radius } = useVeitTheme();
  const center = map.view()?.center;
  const { appUrl } = getMapConfig();
  // Im Browser steht die Herkunft von selbst dabei.
  const headers = appUrl && Platform.OS !== 'web' ? { Referer: appUrl } : undefined;
  return (
    <VeitList>
      {basemaps.map((basemap) => {
        const uri = (center && basemap.previewAt?.(center)) ?? basemap.preview;
        const { label, description } = basemapText(basemap, locale);
        return (
          <VeitListItem
            key={basemap.id}
            title={label}
            description={description}
            selected={basemap.id === value}
            onPress={() => onChange(basemap.id)}
            leading={<View style={{ width: 72, height: 54, borderRadius: radius, overflow: 'hidden', backgroundColor: colors.muted }}>{uri ? <Image source={{ uri, headers }} style={{ width: 72, height: 54 }} resizeMode="cover" /> : null}</View>}
          />
        );
      })}
    </VeitList>
  );
}
