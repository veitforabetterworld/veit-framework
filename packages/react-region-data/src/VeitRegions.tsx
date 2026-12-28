import { formatBinaryStorageBytes } from '@veit/intl';
import { useVeitPosition } from '@veit/react-map';
import { keepVeitStorage, useVeitInstall } from '@veit/react-web-push';
import type { RegionListItem, RegionNode, RegionStore } from '@veit/region-data';
import { SPACE, useVeitTexts, useVeitTheme, useVeitUiLocale, VeitAlert, VeitButton, VeitConfirm, VeitDisclosure, VeitEmptyState, VeitIcon, VeitIconButton, VeitList, VeitListItem, VeitLoading, VeitPanel, VeitProgress, VeitSearchField, VeitText } from '@veit/ui';
import { Check, Download, HardDriveDownload, LocateFixed, Pause, Play, RefreshCw, Trash2 } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { regionTexts } from './texts.js';
import { useRegions, useRegionMissing, type DeviceRegion } from './useRegions.js';

type Regions = ReturnType<typeof useRegions>;

/** Inhalt der Seite „Offlinekarten“: Regionen der Welt auf das Gerät laden, aktualisieren und löschen. */
export function VeitRegions({ store, offline }: { store: RegionStore; offline: boolean }) {
  const locale = useVeitUiLocale();
  const texts = regionTexts(locale);
  const { retry, search, noResults } = useVeitTexts();
  const regions = useRegions(store, { locale, offline });
  const { tree, found, device, updates, here, place } = regions;
  const install = useVeitInstall();
  const [safe, setSafe] = useState(true);
  const { locate, locating } = useVeitPosition();
  const load = async (items: readonly RegionListItem[]) => {
    // Fragt den Browser zuerst, damit er die Dateien nicht von sich aus löscht.
    setSafe(await keepVeitStorage());
    await regions.download(items);
  };
  const offer = (region: RegionListItem, path: readonly string[] = []) => <Offer key={region.id} region={region} path={path} state={regions.stateOf(region.id)} onLoad={load} />;

  return (
    <>
      <VeitText tone="muted">{texts.intro}</VeitText>
      {install ? (
        <VeitAlert tone="info" action={<VeitButton variant="secondary" title={install.label} onPress={install.install} />}>
          {texts.installFirst}
        </VeitAlert>
      ) : safe ? null : (
        <VeitAlert tone="warning">{texts.storage}</VeitAlert>
      )}
      {device.length > 0 ? (
        <VeitPanel title={texts.onDevice} description={formatBinaryStorageBytes(locale, regions.usedBytes)} action={updates.length > 1 ? <VeitButton variant="secondary" icon={RefreshCw} title={texts.updateAll} onPress={() => void load(updates)} /> : undefined}>
          <VeitList plain>{device.map((region) => <OnDevice key={region.id} store={store} region={region} onLoad={load} />)}</VeitList>
        </VeitPanel>
      ) : null}
      {tree === null ? (
        regions.error ? (
          <VeitEmptyState tone="error" title={texts.loadFailed} action={<VeitButton title={retry} onPress={() => void regions.reload()} />} />
        ) : offline ? null : (
          <VeitLoading />
        )
      ) : tree.length === 0 ? (
        <VeitEmptyState title={texts.preparing} />
      ) : (
        <VeitPanel title={texts.all} action={<VeitButton variant="secondary" icon={LocateFixed} title={texts.here} busy={locating} onPress={() => void locate().then((at) => at && regions.setPlace(at.lngLat))} />}>
          {here ? <VeitList>{[offer(here)]}</VeitList> : place ? <VeitAlert tone="info">{texts.hereNone}</VeitAlert> : null}
          <VeitSearchField label={search} value={regions.text} onChangeText={regions.setText} />
          {found === null ? <Branches nodes={tree} offer={offer} /> : found.length > 0 ? <VeitList plain>{found.map(({ region, path }) => offer(region, path))}</VeitList> : <VeitText tone="muted">{noResults}</VeitText>}
        </VeitPanel>
      )}
      <VeitText variant="small" tone="muted">
        {texts.source}
      </VeitText>
    </>
  );
}

/** Kontinente und Länder zum Aufklappen, darin die ladbaren Regionen. */
function Branches({ nodes, offer }: { nodes: readonly RegionNode[]; offer: (region: RegionListItem) => ReactNode }) {
  const ready = nodes.filter(({ build }) => build);
  return (
    <View style={{ gap: SPACE[1] }}>
      {ready.length > 0 ? <VeitList plain>{ready.map((region) => offer(region))}</VeitList> : null}
      {nodes
        .filter(({ build }) => !build)
        .map(({ id, name, children }) => (
          <VeitDisclosure key={id} title={name}>
            <View style={{ paddingLeft: SPACE[4] }}>
              <Branches nodes={children} offer={offer} />
            </View>
          </VeitDisclosure>
        ))}
    </View>
  );
}

function Offer({ region, path, state, onLoad }: { region: RegionListItem; path: readonly string[]; state: ReturnType<Regions['stateOf']>; onLoad: (items: RegionListItem[]) => Promise<void> }) {
  const locale = useVeitUiLocale();
  const texts = regionTexts(locale);
  const { colors } = useVeitTheme();
  const { name, build } = region;
  return (
    <VeitListItem
      title={name}
      description={[...path.slice(-1), formatBinaryStorageBytes(locale, build!.bytes)].join(' · ')}
      trailing={
        state === 'missing' ? (
          <VeitIconButton icon={Download} label={`${texts.download}: ${name}`} onPress={() => void onLoad([region])} />
        ) : state === 'ready' ? (
          <View role="img" aria-label={texts.onDevice}>
            <VeitIcon icon={Check} color={colors.success} />
          </View>
        ) : undefined
      }
    />
  );
}

function OnDevice({ store, region, onLoad }: { store: RegionStore; region: DeviceRegion; onLoad: (items: RegionListItem[]) => Promise<void> }) {
  const locale = useVeitUiLocale();
  const texts = regionTexts(locale);
  const ui = useVeitTexts();
  const [asking, setAsking] = useState(false);
  const { id, name, bytes, load, update } = region;
  const percent = load && new Intl.NumberFormat(locale, { style: 'percent' }).format(load.share);
  const status = [formatBinaryStorageBytes(locale, bytes), percent, load?.wait && texts[load.wait]].filter(Boolean).join(' · ');
  // Von selbst weiter geht es nur nach einer Unterbrechung der Verbindung.
  const running = load && (load.wait === null || load.wait === 'offline');
  return (
    <View>
      <VeitListItem
        title={name}
        description={status}
        trailing={
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {running ? <VeitIconButton icon={Pause} label={`${texts.pause}: ${name}`} onPress={() => void store.pause(id)} /> : null}
            {load && !running ? <VeitButton variant="secondary" icon={Play} title={load.wait === 'metered' ? texts.loadNow : texts.resume} onPress={() => void store.resume(id, { metered: load.wait === 'metered' })} /> : null}
            {update ? <VeitButton variant="secondary" icon={RefreshCw} title={texts.update} onPress={() => void onLoad([update])} /> : null}
            <VeitIconButton icon={Trash2} label={`${ui.delete}: ${name}`} onPress={() => setAsking(true)} />
          </View>
        }
      />
      {load ? (
        <View style={{ paddingHorizontal: SPACE[3], paddingBottom: SPACE[2] }}>
          <VeitProgress value={load.share} label={name} />
        </View>
      ) : null}
      <VeitConfirm open={asking} onClose={() => setAsking(false)} title={texts.remove} message={`${name}: ${texts.removeHint}`} confirmLabel={ui.delete} destructive onConfirm={() => store.remove(id)} />
    </View>
  );
}

/** Auf der Karte: führt zu den Offlinekarten, wenn ohne Internet hier keine geladen ist. */
export function VeitRegionMissing({ store, offline, view, onOpen }: { store: RegionStore; offline: boolean; view: Parameters<typeof useRegionMissing>[2]; onOpen: () => void }) {
  const texts = regionTexts(useVeitUiLocale());
  return useRegionMissing(store, offline, view) ? <VeitButton variant="secondary" icon={HardDriveDownload} title={texts.missing} onPress={onOpen} /> : null;
}
