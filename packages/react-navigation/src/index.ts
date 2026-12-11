export {
  clearExternalEntrySession,
  hasInAppHistoryBack,
  historyStateIndex,
  isExternalEntrySession,
  markExternalEntrySession,
  sameOriginReferrerAppPath,
  shouldNavigateBackViaFallback,
} from './navigationBack.js';
export { VeitExternalEntryBackSync } from './VeitExternalEntryBackSync.js';
export {
  VeitBackNavigationScope,
  useVeitBackNavigationScope,
  type VeitBackNavigationScopeProps,
  type VeitBackNavigationScopeValue,
} from './VeitBackNavigationScope.js';
export { VeitBackButton, type VeitBackButtonProps } from './VeitBackButton.js';
export { useVeitMenuNav, useVeitNavigate, isVeitMenuEntryActive, type VeitMenuNavEntry } from './useVeitMenuNav.js';
