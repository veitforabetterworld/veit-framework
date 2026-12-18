export { AppShell, type AppShellVariant } from './AppShell.js';
export { VeitAppFooter, type VeitAppFooterProps } from './VeitAppFooter.js';
export {
  VeitHeaderBar,
  VeitHeaderBrand,
  VeitHeaderAction,
  useVeitHeaderBar,
  type VeitHeaderBarProps,
  type VeitHeaderBrandProps,
  type VeitHeaderActionProps,
} from './VeitHeaderBar.js';
export {
  VeitMenuBar,
  type VeitMenuBarProps,
  type VeitMenuItem,
  type VeitMenuNavigate,
} from './VeitMenuBar.js';
export { veitHeaderTexts, veitHeaderTextsFor, type VeitHeaderTexts, type VeitHeaderLocale } from './veitHeaderTexts.js';
export type { VeitHeaderBarAccount, VeitHeaderBarNotifications } from './VeitHeaderAccountMenu.js';
export {
  veitHeaderAccountSections,
  veitHeaderNotificationsLabel,
  veitHeaderAccountPresentation,
  type VeitHeaderAccountEntry,
  type VeitHeaderAccountGroup,
  type VeitHeaderAccountSection,
  type VeitHeaderAccountPresentation,
} from './veitHeaderAccount.js';
export { resolveVeitHeaderBarLevel, type VeitHeaderBarLevel, type VeitHeaderBarWidths } from './veitHeaderBarLayout.js';
/** Fundament: Passt-Messung für Leisten und Containerstufen für Flächen (docs/components/fundament.md). */
export {
  useVeitFit,
  useVeitIsomorphicLayoutEffect,
  type UseVeitFitOptions,
  type UseVeitFitResult,
} from './useVeitFit.js';
export {
  VEIT_FIT_SLACK_PX,
  veitFitNeed,
  veitFits,
  resolveVeitFitLevel,
  veitFitLevels,
  sameVeitFit,
  readInnerWidth,
  readRowGap,
  readContentWidth,
  readMinWidth,
  type VeitFitLevel,
  type VeitFitMeasurement,
} from './veitFit.js';
export { VeitMeasureHost } from './VeitMeasureHost.js';
export {
  VeitContainerStageProvider,
  useVeitContainerStage,
  useVeitContainerStageContext,
  useVeitInnerWidth,
} from './useVeitContainerStage.js';
export {
  VEIT_CONTAINER_STAGE_MEDIUM_PX,
  VEIT_CONTAINER_STAGE_WIDE_PX,
  VEIT_CONTAINER_STAGE_HYSTERESIS_PX,
  VEIT_CONTAINER_STAGE_INITIAL,
  VEIT_CONTAINER_STAGES,
  resolveVeitContainerStage,
  veitStageAtLeast,
  veitWidthAtLeast,
  type VeitContainerStage,
} from './veitContainerStage.js';
export { useVeitWidthAtLeast } from './useVeitWidthAtLeast.js';
export {
  VeitButton,
  veitButtonClass,
  type VeitButtonProps,
  type VeitButtonSize,
  type VeitButtonVariant,
} from './VeitButton.js';
export { VeitIconButton, type VeitIconButtonProps } from './VeitIconButton.js';
export {
  VeitAlert,
  veitAlertIcon,
  veitAlertRole,
  veitAlertToneClass,
  type VeitAlertProps,
  type VeitAlertVariant,
} from './VeitAlert.js';
export {
  VeitToastProvider,
  useVeitToast,
  useVeitToastOptional,
  type VeitToastAction,
  type VeitToastApi,
  type VeitToastKind,
  type VeitToastProviderProps,
  type VeitToastShowOptions,
  type VeitToastTexts,
} from './VeitToast.js';
export { VeitPage, type VeitPageProps, type VeitPageWidth } from './VeitPage.js';
export { VeitErrorBoundary, type VeitErrorBoundaryProps } from './VeitErrorBoundary.js';
export { VeitFullscreenView, type VeitFullscreenViewProps } from './VeitFullscreenView.js';
export { useVeitWakeLock, type UseVeitWakeLockResult } from './useVeitWakeLock.js';
export {
  veitFullscreenTexts,
  veitFullscreenTextsFor,
  veitWakeLockSupported,
  veitWakeLockWanted,
  type VeitFullscreenLocale,
  type VeitFullscreenTexts,
  type VeitWakeLockNavigator,
} from './veitWakeLock.js';
export {
  veitErrorBoundaryTexts,
  veitErrorBoundaryTextsFor,
  veitResetKeysChanged,
  type VeitErrorBoundaryLocale,
  type VeitErrorBoundaryTexts,
} from './veitErrorBoundaryTexts.js';
export {
  resolveVeitHeadLayout,
  resolveVeitBreadcrumbs,
  resolveVeitPageAsideBeside,
  veitPageAsideNeedPx,
  VEIT_HEAD_SHORT_ACTIONS_PX,
  VEIT_HEAD_SHORT_TEXT_MIN_PX,
  VEIT_PAGE_MAIN_MIN_REM,
  VEIT_PAGE_ASIDE_REM,
  VEIT_PAGE_COLUMN_GAP_REM,
  type VeitHeadLayout,
  type VeitBreadcrumb,
  type VeitPageAsideWidth,
} from './veitHeadLayout.js';
export { veitPageTexts, veitPageTextsFor, type VeitPageTexts, type VeitPageLocale } from './veitPageTexts.js';
export { VeitCombobox, type VeitComboboxProps } from './VeitCombobox.js';
export {
  VeitDescriptionList,
  VeitDescriptionRow,
  type VeitDescriptionListProps,
  type VeitDescriptionRowProps,
} from './VeitDescriptionList.js';
export { VeitLog, type VeitLogProps } from './VeitLog.js';
export { VeitPanel, type VeitPanelProps, type VeitPanelTone } from './VeitPanel.js';
/** Seitenlayouts: Liste + Detail und Abschnitte mit Navigation (docs/components/layout.md). */
export { VeitSplitView, type VeitSplitViewProps, type VeitSplitViewHeader } from './VeitSplitView.js';
export { useVeitToolShellDetailFocus } from './veitToolShellDetail.js';
export {
  VEIT_SPLIT_LIST_MIN_PX,
  VEIT_SPLIT_LIST_MAX_PX,
  VEIT_SPLIT_LIST_SHARE,
  VEIT_SPLIT_DETAIL_MIN_PX,
  VEIT_SPLIT_GAP_PX,
  VEIT_SPLIT_TWO_COLUMN_PX,
  VEIT_SPLIT_EDGE_SWIPE_PX,
  resolveVeitSplitViewLayout,
  veitSplitListWidth,
  veitSplitEdgeSwipe,
  type VeitSplitNarrowDetail,
  type VeitSplitViewLayout,
} from './veitSplitViewLogic.js';
export { VeitSectionLayout, type VeitSection, type VeitSectionLayoutProps } from './VeitSectionLayout.js';
export {
  VEIT_SECTION_MIN_SECTIONS,
  VEIT_SECTION_SPY_OFFSET_PX,
  orderVeitSections,
  resolveVeitSectionNav,
  resolveVeitSectionSpy,
  resolveVeitSectionStage,
  veitSectionGroups,
  veitSectionNeighbors,
  veitSectionFromHash,
  veitScrolledToEnd,
  type VeitSectionLike,
  type VeitSectionMode,
  type VeitSectionNarrow,
  type VeitSectionNav,
  type VeitSectionGroup,
} from './veitSectionLayoutLogic.js';
export { veitLayoutTexts, veitLayoutTextsFor, type VeitLayoutTexts, type VeitLayoutLocale } from './veitLayoutTexts.js';
export { VeitRange, type VeitRangeProps } from './VeitRange.js';
export { VeitScrollArea, type VeitScrollAreaProps } from './VeitScrollArea.js';
export { VeitSwitch, type VeitSwitchProps } from './VeitSwitch.js';
export { VeitColorInput, VEIT_COLOR_SWATCHES, normalizeHexColor, type VeitColorInputProps } from './VeitColorInput.js';
export {
  VeitTabBar,
  VeitTabPanel,
  type VeitTabBarItem,
  type VeitTabBarProps,
  type VeitTabBarVariant,
  type VeitTabBarSize,
  type VeitTabBarOverflowMode,
  type VeitTabBarSemantics,
  type VeitTabPanelProps,
} from './VeitTabBar.js';
export {
  resolveVeitSegmentedLayout,
  resolveVeitTabBarOverflow,
  veitTabBarNeighbors,
  veitTabBarKeyTarget,
  veitTabId,
  type VeitTabBarOverflowInput,
  type VeitSegmentedLayout,
} from './veitTabBarLayout.js';
export { VeitTabbedOverlayEditDialog, type VeitTabbedOverlayEditDialogProps } from './VeitTabbedOverlayEditDialog.js';
export { veitTabBarTexts, veitTabBarTextsFor, type VeitTabBarTexts, type VeitTabBarLocale } from './veitTabBarTexts.js';
export { VeitToolbar, type VeitToolbarItem, type VeitToolbarPosition, type VeitToolbarProps } from './VeitToolbar.js';
export {
  VEIT_TOOLBAR_VERTICAL_MIN_TOOLS,
  resolveVeitToolbarLayout,
  resolveVeitToolbarOverflow,
  veitToolbarGroupBreaks,
  veitToolbarKeyTarget,
  veitToolbarNaturalSize,
  veitToolbarParts,
  veitToolbarPriorityOrder,
  type VeitToolbarAxisSizes,
  type VeitToolbarLayout,
  type VeitToolbarLayoutInput,
  type VeitToolbarLayoutItem,
  type VeitToolbarOrientation,
} from './veitToolbarLayout.js';
export { veitToolbarTexts, veitToolbarTextsFor, type VeitToolbarLocale, type VeitToolbarTexts } from './veitToolbarTexts.js';
export {
  VeitBoardColumns,
  type VeitBoardColumn,
  type VeitBoardColumnsDnd,
  type VeitBoardColumnsProps,
} from './VeitBoardColumns.js';
export {
  veitBoardActiveIndex,
  veitBoardColumnCollapsed,
  veitBoardColumnsMode,
  veitBoardColumnsTexts,
  veitBoardColumnsTextsFor,
  type VeitBoardColumnsLocale,
  type VeitBoardColumnsMode,
  type VeitBoardColumnsTexts,
} from './veitBoardColumnsLogic.js';
export { VeitPageWidthProvider, useVeitPageWidth, VEIT_PAGE_WIDTH_CLASS } from './veitPageWidth.js';
export {
  VeitCountBadge,
  formatVeitCountBadge,
  type VeitCountBadgeProps,
} from './VeitCountBadge.js';
export { VeitSettingsToggleRow, type VeitSettingsToggleRowProps } from './VeitSettingsToggleRow.js';
export {
  VeitDataTable,
  type VeitDataTableColumn,
  type VeitDataTableFilterOption,
  type VeitDataTableLabels,
  type VeitDataTablePagination,
  type VeitDataTablePaginationLabels,
  type VeitDataTableProps,
  type VeitDataTableTexts,
} from './VeitDataTable.js';
export { veitDataTableTexts, veitDataTableTextsFor, type VeitDataTableLocale } from './veitDataTableTexts.js';
export {
  resolveVeitDataTableLevel,
  resolveVeitDataTableRoles,
  veitDataTableNeed,
  veitDataTableHasReduced,
  veitDataTableSelectionState,
  toggleVeitDataTableSelectAll,
  VEIT_DATA_TABLE_HYSTERESIS_PX,
  VEIT_DATA_TABLE_LEVELS,
  VEIT_DATA_TABLE_MEASURE_ROWS,
  type VeitDataTableColumnWidth,
  type VeitDataTableLevel,
  type VeitDataTableMeasurement,
  type VeitDataTablePriority,
  type VeitDataTableRole,
} from './veitDataTableLayout.js';
export { VeitFrameProvider, useVeitInFrame } from './veitFrame.js';
export { VeitDataTableHeaderCell, type VeitDataTableHeaderCellProps } from './VeitDataTableHeaderCell.js';
export { veitTableHeaderIconBtn, veitTableHeaderIconBtnActive } from './veitTableStyles.js';
export { VeitDeleteButton, type VeitDeleteButtonProps } from './VeitDeleteButton.js';
export { VeitDeleteIconButton, type VeitDeleteIconButtonProps } from './VeitDeleteIconButton.js';
export {
  VeitPasswordField,
  veitPasswordToggleButtonClass,
  type VeitPasswordFieldProps,
} from './VeitPasswordField.js';
export { VeitSecretField, type VeitSecretFieldProps } from './VeitSecretField.js';
export type { VeitDeleteConfirmConfig } from '@veit/react-dialog';
export { VeitSkipToMain } from './VeitSkipToMain.js';
export { VeitBackButton, type VeitBackButtonProps } from './VeitBackButton.js';
export {
  VeitPersonListRow,
  VeitPersonListRowProfile,
  type VeitPersonListRowProfileProps,
  VeitPersonAvatarThumb,
  type VeitPersonAvatarSize,
} from './VeitPersonListRow.js';
export { veitPersonAvatarInitial, veitPersonInitials } from './personDisplay.js';
export { VeitAvatar, type VeitAvatarProps, type VeitAvatarSize } from './VeitAvatar.js';
export {
  VeitInlineEditableList,
  veitInlineEditableListPrimaryInputId,
  veitInlineEditableListRowClass,
  veitInlineEditableListScrollClass,
  useVeitInlineEditableListPrimaryIdPrefix,
  VeitInlineListRowFrame,
  type VeitInlineListRowFrameProps,
  type VeitInlineEditableListCustomProps,
  type VeitInlineEditableListCustomRenderContext,
  type VeitInlineEditableListProps,
  type VeitInlineEditableListReorderConfig,
  type VeitInlineEditableListStrings,
  type VeitInlineEditableListSwatchToggleProps,
  type VeitInlineEditableListSwatchToggleStrings,
  type VeitInlineEditableListTextColorProps,
  type VeitInlineEditableListTextProps,
  type VeitInlineEditableListTextToggleProps,
} from './VeitInlineEditableList.js';
export {
  VeitHandwritingTextarea,
  VeitSmartHandwritingTextarea,
  createVeitHandwritingRecognizer,
  type VeitHandwritingRecognizeTransport,
  type VeitHandwritingRecognitionResult,
  type VeitHandwritingRecognizeRequest,
  type VeitHandwritingStroke,
  type VeitHandwritingPoint,
} from './VeitHandwritingInput.js';
export {
  VeitSettingsSection,
  VeitSettingsSubsection,
  VeitSettingsPageGroup,
  VEIT_SETTINGS_ACTIONS,
  VEIT_SETTINGS_ACTIONS_ROW,
  VEIT_SETTINGS_ACTIONS_STACK,
  VEIT_SETTINGS_ACTIONS_ITEM,
  type VeitSettingsSectionProps,
  type VeitSettingsSectionTone,
  type VeitSettingsSubsectionProps,
  type VeitSettingsPageGroupProps,
} from './VeitSettingsSection.js';
export {
  choiceButtonClass,
  ChoiceButtonGroup,
  ChoiceButton,
  pickerChoiceRowClass,
  PickerChoiceRow,
  wizardChoiceTileClassFor,
  WizardChoiceTile,
  SettingsActionRow,
  InboxListItem,
  type ChoiceButtonVariant,
  type PickerChoiceRowVariant,
} from './VeitChoicePrimitives.js';
export {
  VeitField,
  VeitInput,
  VeitTextarea,
  VeitDialogDetailField,
  VeitDialogFormField,
  VeitDialogDetailSection,
  VeitDialogDetailSectionTitle,
  VeitDialogToolbarButton,
  VeitDialogInsetScroll,
  VeitDialogSoftPanel,
  VeitDialogDashedCta,
  VeitDeleteIconButtonLabel,
  veitDialogFormStackClass,
  veitInputClass,
  veitTextareaClass,
  veitSelectClass,
  veitInputCompactClass,
  veitPickerTriggerClass,
  veitFieldLabelClass,
  VEIT_DELETE_ICON_BUTTON_CLASS,
  type VeitFieldProps,
  type VeitInputProps,
  type VeitTextareaProps,
  type VeitDialogDetailFieldProps,
  type VeitDialogDetailSectionProps,
  type VeitDialogDetailSectionTitleProps,
  type VeitDialogToolbarButtonProps,
  type VeitDialogInsetScrollProps,
  type VeitDialogSoftPanelProps,
  type VeitDialogDashedCtaProps,
} from './VeitFormPrimitives.js';
export { VeitSelect, type VeitSelectOption, type VeitSelectProps } from './VeitSelect.js';
export {
  VeitStatusBadge,
  type VeitStatusBadgeProps,
  type VeitStatusBadgeVariant,
} from './VeitStatusBadge.js';
export {
  VeitEmptyState,
  type VeitEmptyStateProps,
  type VeitEmptyStateTone,
  type VeitEmptyStateVariant,
} from './VeitEmptyState.js';
export {
  VeitSpinner,
  VeitSpinnerProvider,
  type VeitSpinnerMark,
  type VeitSpinnerProps,
  type VeitSpinnerSize,
} from './VeitSpinner.js';
export {
  VeitPageHeader,
  type VeitPageHeaderProps,
  type VeitPageHeaderSize,
} from './VeitPageHeader.js';
export {
  VeitLandingIconBadge,
  VeitLandingPhoto,
  VeitLandingPoints,
  VeitLandingSection,
  type VeitLandingPhotoProps,
  type VeitLandingPhotoSource,
  type VeitLandingPoint,
  type VeitLandingSectionProps,
} from './VeitLandingSection.js';
export { VeitLandingHero, type VeitLandingHeroProps } from './VeitLandingHero.js';
export {
  VeitLandingFeatureSection,
  VeitLandingSteps,
  type VeitLandingFeature,
  type VeitLandingFeatureSectionProps,
  type VeitLandingStepsProps,
} from './VeitLandingFeatureSection.js';
export {
  VeitLandingPhotoStories,
  type VeitLandingPhotoStoriesProps,
  type VeitLandingStory,
} from './VeitLandingPhotoStories.js';
export { VeitLandingCallToAction, type VeitLandingCallToActionProps } from './VeitLandingCallToAction.js';
export {
  veitLandingStoryPhotoPosition,
  veitLandingTextOrderClass,
  type VeitLandingPhotoPosition,
} from './veitLandingLogic.js';
export {
  VeitProgressBar,
  veitProgressBarTrackClass,
  veitProgressBarFillClass,
  type VeitProgressBarProps,
} from './VeitProgressBar.js';
export {
  VeitPanelCard,
  veitPanelCardTexts,
  veitPanelCardTextsFor,
  type VeitPanelCardProps,
  type VeitPanelCardMedia,
  type VeitPanelCardBand,
  type VeitPanelCardTexts,
} from './VeitPanelCard.js';
export { VeitGrid, VeitGridItem, useVeitGrid, type VeitGridProps, type VeitGridItemProps } from './VeitGrid.js';
export {
  VEIT_GRID_ITEM_KINDS,
  veitGridColumns,
  veitGridSpan,
  veitGridStage,
  readVeitGridMetrics,
  parseVeitCssLength,
  type VeitGridItemKind,
  type VeitGridSpan,
  type VeitGridMetrics,
} from './veitGridLogic.js';
export {
  VeitStatTile,
  type VeitStatTileProps,
  type VeitStatTileDelta,
  type VeitStatTileTone,
} from './VeitStatTile.js';
export {
  formatVeitStatValue,
  formatVeitCompactNumber,
  veitStatTileTexts,
  veitStatTileTextsFor,
  type VeitStatTileTexts,
  type VeitStatTileLocale,
} from './veitStatTileLogic.js';
export {
  VeitList,
  VeitListGroup,
  VeitListItem,
  VeitMetaParts,
  type VeitListItemProps,
  type VeitMetaPart,
} from './VeitListItem.js';
export {
  resolveVeitListItemTrailing,
  veitListItemBodyWidth,
  splitVeitCodeBreaks,
  VEIT_LIST_ITEM_MIN_BODY_PX,
  type VeitListItemTrailingPlacement,
  type VeitListItemWidths,
} from './veitListItemLayout.js';
export {
  VeitInlineActionMenuProvider,
  VeitInlineActionMenuOnly,
  VeitInlineActionInlineOnly,
  useVeitInlineActionMenu,
  type VeitInlineActionSurface,
} from './VeitInlineActionMenuContext.js';
/** Read side for actions inside `VeitHeaderBar` (`actions`/`pinned`): labels shown, icon-only or in the hamburger. */
export { VeitInlineActionLayoutProvider, useVeitInlineActionLayout } from './VeitInlineActionLayoutContext.js';
export { useVeitMediaQuery, useMediaQuery } from './useVeitMediaQuery.js';

// Designvorlagen Phase 4: Formular-Bausteine
export {
  VeitStepper,
  VeitStepperSwipeArea,
  useVeitStepperNav,
  type VeitStepperNav,
  type VeitStepperProps,
  type VeitStepperStep,
  type VeitStepperSwipeAreaProps,
} from './VeitStepper.js';
export { VeitNumberField, type VeitNumberFieldChange, type VeitNumberFieldProps } from './VeitNumberField.js';
export {
  VeitDisclosure,
  VeitDisclosureGroup,
  type VeitDisclosureGroupProps,
  type VeitDisclosureProps,
} from './VeitDisclosure.js';
export { VeitCheckbox, type VeitCheckboxProps } from './VeitCheckbox.js';
export { VeitSelectionBar, type VeitSelectionBarProps } from './VeitSelectionBar.js';
export {
  veitSelectionCountLabel,
  veitSelectionTexts,
  veitSelectionTextsFor,
  type VeitSelectionTexts,
} from './veitSelectionTexts.js';
export { VeitActionGrid, type VeitActionGridItem, type VeitActionGridProps } from './VeitActionGrid.js';
export { VeitCodeInput, type VeitCodeInputProps } from './VeitCodeInput.js';
export { VeitPasswordStrengthMeter } from './VeitPasswordField.js';
export type { WizardChoiceTileLayout } from './VeitChoicePrimitives.js';
export {
  VEIT_STEPPER_COMPACT_FROM,
  clampVeitNumber,
  formatVeitCooldown,
  formatVeitNumber,
  parseVeitNumber,
  resolveVeitStepperMode,
  resolveVeitNumberFieldLayout,
  VEIT_NUMBER_FIELD_INLINE_FROM_PX,
  VEIT_DISCLOSURE_WIDE_FROM_PX,
  veitStepperFitsBeside,
  sanitizeVeitCode,
  veitCodeSeparatorsAfter,
  veitDecimalSeparator,
  veitPasswordRulesMet,
  veitPasswordScore,
  veitPasswordStrengthFor,
  veitStepperNeighbours,
  type VeitCodeCharset,
  type VeitPasswordPolicy,
  type VeitPasswordRule,
  type VeitPasswordStrength,
  type VeitStepperMode,
  type VeitStepperNeighbours,
} from './veitFormLogic.js';
export {
  veitFormTexts,
  veitFormTextsFor,
  type VeitCooldownTexts,
  type VeitFormLocale,
  type VeitFormTexts,
  type VeitPasswordStrengthTexts,
  type VeitStepperTexts,
} from './veitFormTexts.js';
/** Inhalt (Phase 5): Endlos-Liste, Sterne, Codeblock. Siehe docs/components/inhalt.md. */
export { VeitLoadMore, type VeitLoadMoreProps } from './VeitLoadMore.js';
export {
  useVeitInfiniteScroll,
  type UseVeitInfiniteScrollOptions,
  type UseVeitInfiniteScrollResult,
} from './useVeitInfiniteScroll.js';
export { veitLoadMoreTexts, type VeitLoadMoreTexts } from './veitInfiniteScroll.js';
export { VeitRating, VeitRatingInput, type VeitRatingProps, type VeitRatingInputProps } from './VeitRating.js';
export { veitRatingTexts, type VeitRatingTexts } from './veitRatingLogic.js';
export { VeitCodeBlock, type VeitCodeBlockProps } from './VeitCodeBlock.js';
export { veitCodeBlockTexts, type VeitCodeBlockTexts } from './veitCodeBlockLogic.js';
/** Diagramm und Zeit (Phase 5): Legende, Diagramm-Rahmen, Zeitregler. Siehe docs/components/diagramm-zeit.md. */
export {
  VeitLegend,
  VeitLegendItems,
  VeitLegendSwatchMark,
  type VeitLegendItem,
  type VeitLegendProps,
  type VeitLegendRamp,
  type VeitLegendSwatch,
} from './VeitLegend.js';
export {
  VeitChartFrame,
  type VeitChartFrameProps,
  type VeitChartPeriod,
  type VeitChartRenderContext,
} from './VeitChartFrame.js';
export {
  VEIT_CHART_ASPECT,
  VEIT_CHART_MIN_HEIGHT_PX,
  resolveVeitChartLayout,
  veitChartAspectFor,
  veitChartHeight,
  veitChartIsPortrait,
  veitChartTexts,
  veitChartTextsFor,
  veitChartTicks,
  type VeitChartAspect,
  type VeitChartLayout,
  type VeitChartTexts,
} from './veitChart.js';
export { VeitTimeScrubber, type VeitTimeScrubberFormat, type VeitTimeScrubberProps } from './VeitTimeScrubber.js';
export {
  VEIT_TIME_SCRUBBER_END_HOLD_MS,
  VEIT_TIME_SCRUBBER_FRAME_MS,
  clampVeitScrubberIndex,
  veitScrubberHoldMs,
  veitScrubberIndexAt,
  veitScrubberKey,
  veitScrubberLiveIndex,
  veitScrubberNextIndex,
  veitScrubberPercent,
  veitTimeScrubberTexts,
  veitTimeScrubberTextsFor,
  type VeitScrubberKeyAction,
  type VeitTimeFrame,
  type VeitTimeScrubberTexts,
} from './veitTimeScrubberLogic.js';
/** Leisten (Phase 2): Suchfeld, Filterleiste, Aktionsleiste. Siehe docs/components/leisten.md. */
export { VeitSearchInput, type VeitSearchInputProps, type VeitSearchInputTexts } from './VeitSearchInput.js';
export {
  VeitFilterBar,
  VeitPeriodSwipeArea,
  type VeitFilterBarActiveFilter,
  type VeitFilterBarPeriod,
  type VeitFilterBarProps,
  type VeitFilterBarSearch,
  type VeitFilterBarSort,
  type VeitPeriodSwipeAreaProps,
} from './VeitFilterBar.js';
export { useVeitFilterBarChips } from './veitFilterBarChips.js';
export {
  VEIT_ACTION_BAR_HEIGHT_VAR,
  VeitDialogStickyActions,
  VeitPageActionBar,
  type VeitDialogStickyActionsProps,
  type VeitPageActionBarBack,
  type VeitPageActionBarProps,
} from './VeitPageActionBar.js';
export {
  VEIT_FILTER_BAR_LEVELS,
  VEIT_FILTER_BAR_PARTS,
  resolveVeitFilterBarLevel,
  resolveVeitPageActionBarLayout,
  veitFilterBarButtonLabel,
  veitFilterBarHasSheet,
  veitFilterBarTexts,
  veitFilterBarTextsFor,
  veitPageActionBarTexts,
  veitPageActionBarTextsFor,
  veitSearchInputClass,
  type VeitFilterBarLevel,
  type VeitFilterBarPart,
  type VeitFilterBarTexts,
  type VeitPageActionBarLayout,
  type VeitPageActionBarPart,
  type VeitPageActionBarTexts,
} from './veitFilterBarLayout.js';
export {
  VeitPageAsideProvider,
  VeitPageMainProvider,
  useVeitPageAsideBeside,
  useVeitPageMain,
  type VeitPageMain,
} from './veitPageAside.js';

/** Flächen (Phase 3): Dock-Panel, Bühne, Arbeitsbereich. Siehe docs/components/flaechen.md. */
export {
  VeitDockPanel,
  type VeitDockPanelProps,
  type VeitDockStackEntry,
} from './VeitDockPanel.js';
export { VeitDockInsetProvider, useVeitDockInset } from './VeitDockInset.js';
export {
  VEIT_DOCK_DRAG_SLOP_PX,
  VEIT_DOCK_FLING_PX_PER_MS,
  VEIT_DOCK_HALF_RATIO,
  VEIT_DOCK_INSET_NONE,
  VEIT_DOCK_MEDIUM_PX,
  VEIT_DOCK_PEEK_MAX_PX,
  VEIT_DOCK_PEEK_MIN_PX,
  VEIT_DOCK_RAIL_PX,
  VEIT_DOCK_SNAP_INITIAL,
  VEIT_DOCK_SNAP_MS,
  VEIT_DOCK_SNAPS,
  VEIT_DOCK_WIDE_PX,
  clampVeitDockHeight,
  mergeVeitDockInsets,
  resolveVeitDockRelease,
  sameVeitDockInset,
  veitDockInsetFor,
  veitDockSnapCycle,
  veitDockSnapForKey,
  veitDockSnapHeights,
  veitDockSnapStep,
  veitDockTexts,
  veitDockTextsFor,
  type VeitDockInset,
  type VeitDockPlacement,
  type VeitDockSide,
  type VeitDockSnap,
  type VeitDockSnapHeights,
  type VeitDockTexts,
} from './veitDock.js';
export {
  VeitStage,
  VeitStageButton,
  VeitStageGroup,
  VeitStagePanel,
  type VeitStageButtonProps,
  type VeitStageProps,
  type VeitStageSlotContent,
} from './VeitStage.js';
export {
  VEIT_STAGE_SLOTS,
  resolveVeitStageCollapsed,
  veitStageTexts,
  veitStageTextsFor,
  type VeitStageRowPart,
  type VeitStageSlot,
  type VeitStageTexts,
} from './veitStageLogic.js';
export {
  VeitWorkspace,
  useVeitWorkspaceStageState,
  type VeitWorkspacePanel,
  type VeitWorkspaceProps,
  type VeitWorkspaceStage,
} from './VeitWorkspace.js';
export {
  VEIT_WORKSPACE_SPLIT_INITIAL,
  VEIT_WORKSPACE_SPLIT_MAX,
  VEIT_WORKSPACE_SPLIT_MIN,
  clampVeitWorkspaceSplit,
  parseVeitWorkspaceSplit,
  resolveVeitWorkspaceLayout,
  veitWorkspaceStorageKey,
  veitWorkspaceTexts,
  veitWorkspaceTextsFor,
  type VeitWorkspaceDock,
  type VeitWorkspaceFooterIn,
  type VeitWorkspaceLayout,
  type VeitWorkspaceLayoutInput,
  type VeitWorkspacePanelCompact,
  type VeitWorkspaceRegion,
  type VeitWorkspaceStageCompact,
  type VeitWorkspaceSurfaceMode,
  type VeitWorkspaceTexts,
} from './veitWorkspaceLogic.js';
export {
  VeitToolShell,
  useVeitToolShellNested,
  type VeitToolShellAction,
  type VeitToolShellProps,
  type VeitToolShellViews,
} from './VeitToolShell.js';
export {
  VEIT_TOOL_SHELL_GUTTER,
  resolveVeitToolShellNesting,
  resolveVeitToolShellRow,
  veitToolShellFabClearance,
  veitToolShellParts,
  veitToolShellPrimaryPlacement,
  veitToolShellTexts,
  veitToolShellTextsFor,
  veitToolShellWorkspace,
  type VeitToolShellContent,
  type VeitToolShellParts,
  type VeitToolShellRowWidths,
  type VeitToolShellTexts,
  type VeitToolShellVariant,
  type VeitToolShellWidgetSize,
} from './veitToolShellLogic.js';
export {
  VEIT_FILTER_BAR_CHIPS_ROW_MIN_PX,
  VEIT_PAGE_ACTION_BAR_NOTICE_MIN_PX,
  veitBoardColumnHead,
  veitChartExpandPlacement,
  veitEmptyStateSmall,
  veitFilterBarChipsInRow,
  veitFilterBarCountPlacement,
  veitHeadDescriptionClamp,
  veitPageActionBarNoticeInRow,
  veitPageHeaderDisplay,
  veitPageGap,
  veitSplitDetailFrame,
  veitStatTilePadding,
  veitToolShellBars,
} from './veitCompact.js';
export { useVeitKnownStage } from './useVeitKnownStage.js';
