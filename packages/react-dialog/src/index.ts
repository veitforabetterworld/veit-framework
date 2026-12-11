export {
  VEIT_DIALOG_DEFAULT_HISTORY_KEY,
  VEIT_DIALOG_Z_STACK_STEP,
  useVeitDialogDismiss,
  useVeitDialogDismissAfterSave,
  useVeitDialogRegisterUnsavedDirty,
  useVeitDialogRegisterUnsavedSave,
  VeitDialogCloseButton,
  VeitDialogFooter,
  VEIT_DIALOG_UNSAVED_CHANGES_DEFAULTS_EN,
  type VeitDialogFooterContext,
  type VeitDialogUnsavedChangesConfirm,
} from './VeitDialog.js';
export { VeitOverlayShell, type VeitOverlayShellProps } from './VeitOverlayShell.js';
export type { VeitDialogHistoryMode } from './dialogHistoryMode.js';
export {
  resolveVeitDialogHistoryMode,
  veitDialogHistoryFlags,
  VeitEntityDialog,
  VeitOverlayDialog,
  VeitSheetDialog,
  VeitPickerDialog,
  VeitEditDialog,
  VeitEntityEditDialog,
  VeitOverlayEditDialog,
  VeitActionDialog,
  VeitEntityActionDialog,
  VeitOverlayActionDialog,
  VeitSheetActionDialog,
  VeitWizardDialog,
  type VeitEntityDialogProps,
  type VeitOverlayDialogProps,
  type VeitSheetDialogProps,
  type VeitPickerDialogProps,
  type VeitEditDialogProps,
  type VeitEditDialogFooterProps,
  type VeitEntityEditDialogProps,
  type VeitOverlayEditDialogProps,
  type VeitActionDialogProps,
  type VeitActionDialogFooterProps,
  type VeitEntityActionDialogProps,
  type VeitOverlayActionDialogProps,
  type VeitSheetActionDialogProps,
  type VeitWizardDialogProps,
} from './VeitDialogPresets.js';
export {
  VeitDialogUnsavedConfirmProvider,
  createVeitDialogUnsavedConfirm,
  resolveVeitDialogUnsavedConfirm,
  useVeitDialogUnsavedConfirmFromProvider,
  useResolvedVeitDialogUnsavedConfirm,
  type VeitDialogUnsavedConfirmOverride,
  type VeitDialogUnsavedConfirmStrings,
} from './unsavedConfirmContext.js';
export {
  isDraftDirty,
  hasAnyFieldInput,
  useFormDirty,
  commitFormBaseline,
  useDialogFormBaseline,
  applyDialogSaveSuccess,
  bindDialogFormBaseline,
  type DialogFormBaselineBinding,
  type UseDialogFormBaselineOptions,
} from './dialogFormDirty.js';
export {
  VeitTabbedOverlayEditDialog,
  type VeitTabbedOverlayEditDialogProps,
  type VeitTabbedEditDialogTab,
  type VeitTabbedEditDialogTabsSlot,
  veitTabbedEditDialogTabId,
} from './VeitTabbedEditDialog.js';
export { VeitConfirmDialog, type VeitConfirmDialogProps } from './VeitConfirmDialog.js';
export { VeitPromptDialog, type VeitPromptDialogProps } from './VeitPromptDialog.js';
export {
  VeitOptionPickerDialog,
  type VeitOptionPickerDialogProps,
  type VeitOptionPickerItem,
} from './VeitOptionPickerDialog.js';
export type { VeitDeleteConfirmConfig } from './VeitDeleteConfirmConfig.js';
export {
  useManagedOverlayDialog,
  useManagedOverlayDialogBinding,
  type ManagedOverlayDialog,
  type ManagedOverlayDialogBinding,
} from './managedOverlayDialog.js';
export { useDebouncedValue } from './useDebouncedValue.js';
export {
  useVeitSearchPickerQuery,
  VEIT_SEARCH_DEBOUNCE_MS,
  type UseVeitSearchPickerQueryArgs,
  type UseVeitSearchPickerQueryResult,
} from './useVeitSearchPickerQuery.js';
export {
  VeitSearchPickerPanel,
  renderVeitPickerChoiceRow,
  veitSearchInputClass,
  type VeitSearchPickerPanelProps,
} from './VeitSearchPickerPanel.js';
export {
  VeitSearchPickerDialog,
  type VeitSearchPickerDialogProps,
} from './VeitSearchPickerDialog.js';
export {
  VeitLanguagePickerDialog,
  type VeitLanguagePickerDialogProps,
} from './VeitLanguagePickerDialog.js';

// Designvorlagen Phase 4: Dialog-Bausteine
export type { VeitDialogAnchor } from './VeitDialog.js';
export {
  resolveVeitAnchoredPosition,
  VEIT_ANCHORED_GAP_PX,
  VEIT_DIALOG_SHEET_BELOW_PX,
  type VeitAnchorRect,
} from './anchoredPosition.js';
export { useVeitDialogAsSheet } from './useVeitAnchoredAsSheet.js';
export { veitConfirmTextMatches, type VeitConfirmText } from './confirmText.js';
export {
  veitTabbedEditDialogTexts,
  type VeitTabbedEditDialogFooterExtras,
  type VeitTabbedEditDialogTexts,
} from './VeitTabbedEditDialog.js';

// Designvorlagen Phase 3: Browser-Zurück für Drill-in-Stapel (VeitDockPanel)
export { useVeitHistoryDepth } from './useVeitHistoryDepth.js';
