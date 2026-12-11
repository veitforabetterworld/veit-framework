import {
  VeitTabbedOverlayEditDialog as VeitTabbedOverlayEditDialogBase,
  type VeitTabbedEditDialogTabsSlot,
  type VeitTabbedOverlayEditDialogProps as VeitTabbedOverlayEditDialogBaseProps,
} from '@veit/react-dialog';

import { VeitTabBar } from './VeitTabBar.js';

export type VeitTabbedOverlayEditDialogProps<TTab extends string = string> = Omit<
  VeitTabbedOverlayEditDialogBaseProps<TTab>,
  'renderTabs'
>;

/**
 * Gemessene Reiter für den Bearbeiten-Dialog: `VeitTabBar` (eine Zeile, Überlauf in „Mehr“, auf kompaktem Container
 * als Sheet) statt der scrollbaren Zeile aus `@veit/react-dialog`. Reiter mit Fehler tragen einen roten Punkt und den
 * Screenreader-Zusatz `texts.invalid`.
 */
function MeasuredDialogTabs<TTab extends string>({
  tabs,
  activeTab,
  onTabChange,
  ariaLabel,
  panelId,
  locale,
  texts,
}: VeitTabbedEditDialogTabsSlot<TTab>) {
  return (
    <VeitTabBar
      value={activeTab}
      onChange={onTabChange}
      ariaLabel={ariaLabel}
      panelId={panelId}
      locale={locale}
      // Die Linie der Leiste liegt auf der Trennlinie unter dem Kopf (Abstand `py-2` plus 1 px Rand).
      className="-mb-2.25"
      items={tabs.map((tab) => ({
        id: tab.id,
        label: tab.label,
        badge: tab.invalid ? (
          <>
            <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-destructive" />
            <span className="sr-only">({texts.invalid})</span>
          </>
        ) : undefined,
      }))}
    />
  );
}

/**
 * `VeitTabbedOverlayEditDialog` aus `@veit/react-dialog` mit gemessenen Reitern (`VeitTabBar`). Gleiche Props wie dort;
 * Hosts nehmen diesen Export. Der Dialog selbst bleibt in react-dialog und bekommt die Leiste über `renderTabs`, weil
 * react-dialog react-controls nicht importieren kann (react-controls hängt von react-dialog ab).
 */
export function VeitTabbedOverlayEditDialog<TTab extends string = string>(props: VeitTabbedOverlayEditDialogProps<TTab>) {
  return (
    <VeitTabbedOverlayEditDialogBase<TTab>
      {...props}
      renderTabs={(slot) => <MeasuredDialogTabs<TTab> {...slot} />}
    />
  );
}
