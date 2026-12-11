import { useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { VeitOverlayEditDialog, type VeitEditDialogFooterProps } from './VeitDialogPresets.js';
import type { VeitDialogEditActionsFooterEditProps } from './VeitDialogEditActionsFooter.js';
import type { DialogFormBaselineBinding } from './dialogFormDirty.js';
import type { ManagedOverlayDialogBinding } from './managedOverlayDialog.js';

export type VeitTabbedEditDialogTab<TTab extends string = string> = {
  id: TTab;
  label: string;
  /** Fehler in diesem Reiter (z. B. Pflichtfeld leer): roter Punkt, Screenreader-Zusatz. */
  invalid?: boolean;
};

export type VeitTabbedEditDialogTexts = {
  /** Screenreader-Zusatz an Reitern mit `invalid`. */
  invalid: string;
};

export const veitTabbedEditDialogTexts: Record<'de' | 'en', VeitTabbedEditDialogTexts> = {
  de: { invalid: 'enthält Fehler' },
  en: { invalid: 'has errors' },
};

/** Weitere Props der Fußzeile (Löschen, Speichern ohne Änderung, Zusatzaktion links). */
export type VeitTabbedEditDialogFooterExtras = Partial<
  Pick<VeitDialogEditActionsFooterEditProps, 'deleteAction' | 'saveRequiresDirty' | 'saveDisabled' | 'leading'>
>;

/** Id eines Reiters zum Reiterinhalt `panelId` (gleiches Schema wie `veitTabId` in `@veit/react-controls`). */
export function veitTabbedEditDialogTabId(panelId: string, tab: string): string {
  return `${panelId}-tab-${tab}`;
}

/**
 * Was `renderTabs` bekommt: Reiter, Auswahl und die Id des Reiterinhalts. Die Reiter müssen die Ids
 * `veitTabbedEditDialogTabId(panelId, tab.id)` tragen (das Panel verweist mit `aria-labelledby` darauf).
 */
export type VeitTabbedEditDialogTabsSlot<TTab extends string = string> = {
  tabs: VeitTabbedEditDialogTab<TTab>[];
  activeTab: TTab;
  onTabChange: (tab: TTab) => void;
  ariaLabel?: string;
  panelId: string;
  locale?: string;
  texts: VeitTabbedEditDialogTexts;
};

export type VeitTabbedOverlayEditDialogProps<TTab extends string = string> = {
  binding: ManagedOverlayDialogBinding;
  title: string;
  closeAriaLabel: string;
  cancelLabel: string;
  saveLabel: string;
  onSave: () => void | Promise<void>;
  dirty: boolean;
  formBaseline: DialogFormBaselineBinding;
  saving?: boolean;
  busy?: boolean;
  localError?: string | null;
  tabs?: VeitTabbedEditDialogTab<TTab>[];
  tabsAriaLabel?: string;
  activeTab?: TTab;
  onTabChange?: (tab: TTab) => void;
  /** Löschen im Footer, `saveRequiresDirty={false}` für Anlegen-Dialoge usw. */
  footerProps?: VeitTabbedEditDialogFooterExtras;
  /** Standard `sm`; `lg` für große Formulare (Plenivo). */
  size?: 'sm' | 'lg';
  /** Standard `responsive` (Sheet auf dem Handy). */
  variant?: 'responsive' | 'centered';
  locale?: string;
  texts?: Partial<VeitTabbedEditDialogTexts>;
  /**
   * Andere Reiterleiste statt der eingebauten scrollbaren Zeile. Gedacht für `@veit/react-controls`, das hier die
   * gemessene `VeitTabBar` einsetzt (react-dialog kann sie nicht importieren, react-controls hängt von react-dialog
   * ab). Hosts nehmen `VeitTabbedOverlayEditDialog` aus `@veit/react-controls` statt den Slot selbst zu füllen.
   */
  renderTabs?: (slot: VeitTabbedEditDialogTabsSlot<TTab>) => ReactNode;
  children: ReactNode;
};

function textsFor(locale: string | undefined): VeitTabbedEditDialogTexts {
  const resolved = locale ?? (typeof document !== 'undefined' ? document.documentElement.lang : '');
  return (resolved || 'de').split('-')[0]?.toLowerCase() === 'de' ? veitTabbedEditDialogTexts.de : veitTabbedEditDialogTexts.en;
}

function EditDialogTabs<TTab extends string>({
  tabs,
  activeTab,
  onTabChange,
  ariaLabel,
  panelId,
  texts,
}: VeitTabbedEditDialogTabsSlot<TTab>) {
  const listRef = useRef<HTMLDivElement>(null);
  const focusTab = (index: number) => {
    const tab = tabs[(index + tabs.length) % tabs.length];
    if (!tab) return;
    onTabChange(tab.id);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-tab-id="${tab.id}"]`)?.focus();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((t) => t.id === activeTab);
    if (event.key === 'ArrowRight') focusTab(index + 1);
    else if (event.key === 'ArrowLeft') focusTab(index - 1);
    else if (event.key === 'Home') focusTab(0);
    else if (event.key === 'End') focusTab(tabs.length - 1);
    else return;
    event.preventDefault();
  };

  // Eingebaute Leiste ohne Messung: waagrecht scrollbar, ohne Umbruch. Gemessen (Überlauf „Mehr“) über
  // `VeitTabbedOverlayEditDialog` aus `@veit/react-controls` (setzt `renderTabs`).
  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={onKeyDown}
      className="veit-scroll -mb-2 flex gap-1 overflow-x-auto"
    >
      {tabs.map((tab) => {
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            id={veitTabbedEditDialogTabId(panelId, tab.id)}
            data-tab-id={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={panelId}
            tabIndex={active ? 0 : -1}
            className={`flex shrink-0 touch-manipulation items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
              active
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
            onClick={() => onTabChange(tab.id)}
          >
            {tab.label}
            {tab.invalid ? (
              <>
                <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-destructive" />
                <span className="sr-only">({texts.invalid})</span>
              </>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Overlay-Edit-Dialog mit optionalen Reitern und Fehlerbanner (z. B. Chatbot bearbeiten, Messstelle). Die Reiter
 * stehen fest unter dem Titel und scrollen nicht mit dem Formular.
 */
export function VeitTabbedOverlayEditDialog<TTab extends string = string>({
  binding,
  title,
  closeAriaLabel,
  cancelLabel,
  saveLabel,
  onSave,
  dirty,
  formBaseline,
  saving = false,
  busy = false,
  localError,
  tabs,
  tabsAriaLabel,
  activeTab,
  onTabChange,
  footerProps: footerExtras,
  size = 'sm',
  variant = 'responsive',
  locale,
  texts,
  renderTabs,
  children,
}: VeitTabbedOverlayEditDialogProps<TTab>) {
  const panelId = `${useId()}-panel`;
  const locked = saving || busy;
  const footerProps: VeitEditDialogFooterProps = {
    ...footerExtras,
    busy: locked,
    dirty,
    formBaseline,
    cancelLabel,
    saveLabel,
    // Promise weiterreichen: der Dialog schließt erst nach erfolgreichem Speichern, ein Fehler hält ihn offen.
    onSave: () => onSave(),
  };
  const hasTabs = tabs != null && tabs.length > 0 && activeTab != null && onTabChange != null;
  const t = { ...textsFor(locale), ...texts };
  const tabsSlot: VeitTabbedEditDialogTabsSlot<TTab> | null = hasTabs
    ? { tabs, activeTab, onTabChange, ariaLabel: tabsAriaLabel, panelId, locale, texts: t }
    : null;
  return (
    <VeitOverlayEditDialog
      binding={binding}
      title={title}
      titleClassName="heading-2 pr-2"
      closeAriaLabel={closeAriaLabel}
      variant={variant}
      size={size}
      backdropBlur={false}
      backdropClassName="bg-black/45"
      disabled={locked}
      blockBackdropClose={locked}
      footerProps={footerProps}
      subheader={
        tabsSlot ? (renderTabs ? renderTabs(tabsSlot) : <EditDialogTabs {...tabsSlot} />) : undefined
      }
    >
      <div className="space-y-4">
        {localError ? (
          <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {localError}
          </p>
        ) : null}
        <div
          id={panelId}
          role={hasTabs ? 'tabpanel' : undefined}
          aria-labelledby={hasTabs ? veitTabbedEditDialogTabId(panelId, activeTab) : undefined}
        >
          {children}
        </div>
      </div>
    </VeitOverlayEditDialog>
  );
}
