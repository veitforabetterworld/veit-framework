import type { ReactNode } from 'react';
import {
  VeitDialog,
  VeitDialogFooter,
  useVeitDialogDismiss,
  type VeitDialogProps,
} from './VeitDialog.js';
import {
  VeitDialogEditActionsFooter,
  type VeitDialogEditActionsFooterDismissOnlyProps,
  type VeitDialogEditActionsFooterEditProps,
  type VeitDialogEditActionsFooterProps,
} from './VeitDialogEditActionsFooter.js';
import type { DialogFormBaselineBinding } from './dialogFormDirty.js';
import { useLayoutEffect } from 'react';
import { veitDialogHistoryFlags, type VeitDialogHistoryMode } from './dialogHistoryMode.js';
import {
  useResolvedVeitDialogUnsavedConfirm,
  type VeitDialogUnsavedConfirmOverride,
} from './unsavedConfirmContext.js';
import {
  overlayBindingToDialogProps,
  type ManagedOverlayDialogBinding,
} from './managedOverlayDialog.js';

export type { ManagedOverlayDialogBinding, ManagedOverlayDialog } from './managedOverlayDialog.js';
export {
  useManagedOverlayDialog,
  useManagedOverlayDialogBinding,
} from './managedOverlayDialog.js';

type OverlayBindingProps = {
  /** Pflicht für Overlay-Presets — via {@link useManagedOverlayDialog} oder {@link useManagedOverlayDialogBinding}. */
  binding: ManagedOverlayDialogBinding;
};

type VeitOverlayPresetBase = Omit<VeitDialogPresetBase, 'open' | 'onClose'>;

export function EntityDialogDismissBridge({
  dismissRef,
}: {
  dismissRef: { current: (() => void) | null };
}) {
  const dismiss = useVeitDialogDismiss();
  useLayoutEffect(() => {
    dismissRef.current = dismiss;
    return () => {
      dismissRef.current = null;
    };
  }, [dismiss, dismissRef]);
  return null;
}

type VeitDialogPresetBase = Omit<
  VeitDialogProps,
  'historyCoalesce' | 'historyNested' | 'historyMode' | 'presentation' | 'footer'
>;

function presetDialogProps(
  mode: VeitDialogHistoryMode,
  props: VeitDialogPresetBase & { bottomDockRoot?: HTMLElement | null },
): VeitDialogProps {
  const flags = veitDialogHistoryFlags(mode);
  /** Bottom-Dock (z. B. Kartentool): Darstellung unten, History-Modus bleibt (entity = coalesce). */
  const presentation = props.bottomDockRoot != null ? 'bottom' : flags.presentation;
  return {
    ...props,
    historyMode: mode,
    presentation,
    bottomDockRoot: props.bottomDockRoot,
  };
}

export type VeitOverlayDialogProps = VeitOverlayPresetBase & OverlayBindingProps & {
  unsavedChangesConfirm?: VeitDialogUnsavedConfirmOverride;
};

/** Verschachtelter Dialog ohne eigene URL — ein Browser-Zurück schließt nur diesen Dialog. */
export function VeitOverlayDialog({ binding, unsavedChangesConfirm: unsavedOverride, ...props }: VeitOverlayDialogProps) {
  const unsavedChangesConfirm = useResolvedVeitDialogUnsavedConfirm(unsavedOverride, 'edit');
  return (
    <VeitDialog
      {...presetDialogProps('overlay', { ...overlayBindingToDialogProps(binding), ...props })}
      unsavedChangesConfirm={unsavedChangesConfirm}
    />
  );
}

export type VeitEntityDialogProps = VeitDialogPresetBase & {
  /** Ref für programmatisches Schließen nach Speichern/Löschen (via `@veit/react-dialog-router`). */
  dismissRef?: { current: (() => void) | null };
  /** Standard: `entity` (Deep-Link). Für Create-Flows ohne URL z. B. `overlay`. */
  historyMode?: 'entity' | 'overlay';
  unsavedChangesConfirm?: VeitDialogUnsavedConfirmOverride;
};

/** Deep-Link-Entity-Dialog — History-Marker auf dem URL-Eintrag (Coalesce). */
export function VeitEntityDialog({
  dismissRef,
  children,
  historyMode = 'entity',
  unsavedChangesConfirm: unsavedOverride,
  ...props
}: VeitEntityDialogProps) {
  const unsavedChangesConfirm = useResolvedVeitDialogUnsavedConfirm(unsavedOverride, 'edit');
  return (
    <VeitDialog {...presetDialogProps(historyMode, { ...props, children })} unsavedChangesConfirm={unsavedChangesConfirm}>
      {dismissRef != null ? <EntityDialogDismissBridge dismissRef={dismissRef} /> : null}
      {children}
    </VeitDialog>
  );
}

export type VeitSheetDialogProps = VeitDialogPresetBase & {
  bottomDockRoot?: HTMLElement | null;
  dismissRef?: { current: (() => void) | null };
  unsavedChangesConfirm?: VeitDialogUnsavedConfirmOverride;
};

/** Bottom-Sheet ohne Backdrop (z. B. Kartentool). */
export function VeitSheetDialog({
  dismissRef,
  children,
  unsavedChangesConfirm: unsavedOverride,
  ...props
}: VeitSheetDialogProps) {
  const unsavedChangesConfirm = useResolvedVeitDialogUnsavedConfirm(unsavedOverride, 'edit');
  return (
    <VeitDialog {...presetDialogProps('sheet', { ...props, children })} unsavedChangesConfirm={unsavedChangesConfirm}>
      {dismissRef != null ? <EntityDialogDismissBridge dismissRef={dismissRef} /> : null}
      {children}
    </VeitDialog>
  );
}

export type VeitPickerDialogProps = VeitOverlayPresetBase & OverlayBindingProps & {
  /** Standard: centered, sm */
  variant?: 'responsive' | 'centered';
  size?: 'sm' | 'lg';
  /** Optional: Standard-Fußzeile (z. B. Bestätigen oder Schließen). */
  footerProps?: VeitActionDialogFooterProps;
  unsavedChangesConfirm?: VeitDialogUnsavedConfirmOverride;
};

/** Auswahl-/Picker-Dialog über einem Entity (Overlay-History). */
export function VeitPickerDialog({
  binding,
  variant = 'centered',
  size = 'sm',
  footerProps,
  unsavedChangesConfirm: unsavedOverride,
  ...props
}: VeitPickerDialogProps) {
  const unsavedChangesConfirm = useResolvedVeitDialogUnsavedConfirm(unsavedOverride, 'edit');
  return (
    <VeitDialog
      {...presetDialogProps('overlay', { ...overlayBindingToDialogProps(binding), variant, size, ...props })}
      unsavedChangesConfirm={unsavedChangesConfirm}
      footer={
        footerProps != null
          ? ({ dismiss }) => (
              <VeitDialogEditActionsFooter
                {...(footerProps as VeitDialogEditActionsFooterProps)}
                dismiss={dismiss}
              />
            )
          : undefined
      }
    />
  );
}

/** Fußzeilen-Props für Edit-Dialoge — `dismiss` wird intern injiziert; `dirty` + `formBaseline` sind Pflicht (außer dismissOnly). */
export type VeitEditDialogFooterProps =
  | Omit<VeitDialogEditActionsFooterDismissOnlyProps, 'dismiss'>
  | (Omit<VeitDialogEditActionsFooterEditProps, 'dismiss' | 'dirty' | 'formBaseline'> & {
      dirty: boolean;
      formBaseline: DialogFormBaselineBinding;
    });

/** Fußzeilen-Props für Action-Dialoge (One-Shot) — `dirty` optional. */
export type VeitActionDialogFooterProps =
  | Omit<VeitDialogEditActionsFooterDismissOnlyProps, 'dismiss'>
  | Omit<VeitDialogEditActionsFooterEditProps, 'dismiss'>;

type VeitEditActionDialogBase = VeitDialogPresetBase & {
  historyMode?: 'entity' | 'overlay' | 'sheet';
  /** Ref für programmatisches Schließen nach Speichern/Löschen. */
  dismissRef?: { current: (() => void) | null };
  bottomDockRoot?: HTMLElement | null;
  unsavedChangesConfirm?: VeitDialogUnsavedConfirmOverride;
};

export type VeitEditDialogProps = VeitEditActionDialogBase & {
  footerProps: VeitEditDialogFooterProps;
};

/** Entity-, Overlay- oder Sheet-Dialog mit Standard-Fußzeile (Speichern/Abbrechen/Löschen). */
export function VeitEditDialog({
  historyMode = 'overlay',
  dismissRef,
  bottomDockRoot,
  footerProps,
  unsavedChangesConfirm: unsavedOverride,
  children,
  ...props
}: VeitEditDialogProps) {
  const unsavedChangesConfirm = useResolvedVeitDialogUnsavedConfirm(unsavedOverride, 'edit');
  return (
    <VeitDialog
      {...presetDialogProps(historyMode, { ...props, children, bottomDockRoot })}
      unsavedChangesConfirm={unsavedChangesConfirm}
      footer={({ dismiss }) => (
        <VeitDialogEditActionsFooter
          {...(footerProps as VeitDialogEditActionsFooterProps)}
          dismiss={dismiss}
        />
      )}
    >
      {dismissRef != null ? <EntityDialogDismissBridge dismissRef={dismissRef} /> : null}
      {children}
    </VeitDialog>
  );
}

export type VeitActionDialogProps = VeitEditActionDialogBase & {
  footerProps: VeitActionDialogFooterProps;
};

/** One-Shot-Dialog (Import, Senden, Generieren) — kein Pflicht-`dirty`, standardmäßig ohne unsavedConfirm. */
export function VeitActionDialog({
  historyMode = 'overlay',
  dismissRef,
  bottomDockRoot,
  footerProps,
  unsavedChangesConfirm: unsavedOverride,
  children,
  ...props
}: VeitActionDialogProps) {
  const unsavedChangesConfirm = useResolvedVeitDialogUnsavedConfirm(unsavedOverride, 'action');
  return (
    <VeitDialog
      {...presetDialogProps(historyMode, { ...props, children, bottomDockRoot })}
      unsavedChangesConfirm={unsavedChangesConfirm}
      footer={({ dismiss }) => (
        <VeitDialogEditActionsFooter
          {...(footerProps as VeitDialogEditActionsFooterProps)}
          dismiss={dismiss}
        />
      )}
    >
      {dismissRef != null ? <EntityDialogDismissBridge dismissRef={dismissRef} /> : null}
      {children}
    </VeitDialog>
  );
}

export type VeitWizardDialogProps = VeitOverlayPresetBase & OverlayBindingProps & {
  /** Optionaler Zurück-Schritt (links neben Schließen). */
  onBack?: () => void;
  backLabel?: string;
  closeLabel: string;
  busy?: boolean;
  /** Zusätzliche Footer-Aktionen rechts (z. B. Bestätigen). */
  trailing?: ReactNode;
  unsavedChangesConfirm?: VeitDialogUnsavedConfirmOverride;
  /**
   * Schrittanzeige im Kopf, fest unter dem Titel: `<VeitStepper steps value />` aus `@veit/react-controls`
   * (react-dialog hängt nicht von react-controls ab, daher als Element). Den Inhalt der Schritte in
   * `VeitStepperSwipeArea` legen, dann kommt das Wischen zwischen den Schritten mit `useVeitSwipe`.
   */
  stepper?: ReactNode;
};

/** Mehrstufiger Overlay-Wizard (z. B. Verknüpfung hinzufügen). */
export function VeitWizardDialog({
  binding,
  onBack,
  backLabel,
  closeLabel,
  busy = false,
  trailing,
  disabled,
  blockBackdropClose,
  unsavedChangesConfirm: unsavedOverride,
  stepper,
  subheader,
  ...props
}: VeitWizardDialogProps) {
  const unsavedChangesConfirm = useResolvedVeitDialogUnsavedConfirm(unsavedOverride, 'edit');
  const isBusy = busy || !!disabled;
  const { open, onClose } = overlayBindingToDialogProps(binding);
  return (
    <VeitDialog
      {...presetDialogProps('overlay', {
        ...props,
        open,
        onClose,
        subheader: stepper ?? subheader,
        disabled: isBusy,
        blockBackdropClose: blockBackdropClose ?? isBusy,
      })}
      unsavedChangesConfirm={unsavedChangesConfirm}
      footer={({ dismiss }) => (
        <VeitDialogFooter className="flex flex-wrap gap-2">
          {onBack != null && backLabel != null ? (
            <button type="button" className="btn btn-secondary" disabled={isBusy} onClick={onBack}>
              {backLabel}
            </button>
          ) : null}
          <button type="button" className="btn btn-secondary" disabled={isBusy} onClick={() => dismiss()}>
            {closeLabel}
          </button>
          {trailing}
        </VeitDialogFooter>
      )}
    />
  );
}

export { veitDialogHistoryFlags } from './dialogHistoryMode.js';
export type { VeitDialogHistoryMode } from './dialogHistoryMode.js';
export { resolveVeitDialogHistoryMode } from './dialogHistoryMode.js';

export type VeitEntityEditDialogProps = Omit<VeitEditDialogProps, 'historyMode' | 'dismissRef'> & {
  /** Pflicht bei Deep-Link-Bearbeitung — typisch via `useEntityDialogKit` (`@veit/react-dialog-router`). */
  dismissRef: NonNullable<VeitEditDialogProps['dismissRef']>;
  /**
   * Optional: Panel am Kartenrahmen andocken (`presentation="bottom"`) bei unverändertem Entity-History (coalesce).
   * Für reine Bottom-Sheets ohne Deep-Link: {@link VeitSheetActionDialog}.
   */
  bottomDockRoot?: HTMLElement | null;
};
export function VeitEntityEditDialog(props: VeitEntityEditDialogProps) {
  return <VeitEditDialog {...props} historyMode="entity" />;
}

export type VeitOverlayEditDialogProps = Omit<VeitEditDialogProps, 'historyMode' | 'open' | 'onClose'> &
  OverlayBindingProps;
export function VeitOverlayEditDialog({ binding, ...props }: VeitOverlayEditDialogProps) {
  return (
    <VeitEditDialog {...props} {...overlayBindingToDialogProps(binding)} historyMode="overlay" />
  );
}

export type VeitEntityActionDialogProps = Omit<VeitActionDialogProps, 'historyMode'>;
export function VeitEntityActionDialog(props: VeitEntityActionDialogProps) {
  return <VeitActionDialog {...props} historyMode="entity" />;
}

export type VeitOverlayActionDialogProps = Omit<VeitActionDialogProps, 'historyMode' | 'open' | 'onClose'> &
  OverlayBindingProps;
export function VeitOverlayActionDialog({ binding, ...props }: VeitOverlayActionDialogProps) {
  return (
    <VeitActionDialog {...props} {...overlayBindingToDialogProps(binding)} historyMode="overlay" />
  );
}

export type VeitSheetActionDialogProps = Omit<VeitActionDialogProps, 'historyMode'>;
export function VeitSheetActionDialog(props: VeitSheetActionDialogProps) {
  return <VeitActionDialog {...props} historyMode="sheet" />;
}
