export type {
  AccountClient,
  AccountPasskey,
  AccountMfaMethod,
  AccountMfaStatus,
  AccountProfilePatch,
  AccountSession,
  AccountSessionBadge,
} from './types.js';
export {
  VeitAccountSection,
  VeitAccountProfileFields,
  VeitAccountEmailField,
  VeitAccountDeletionSection,
  veitAccountChangePassword,
  type VeitAccountDeletionSectionProps,
} from './sections.js';
export {
  VeitAccountPasswordSection,
  type VeitAccountPasswordSectionProps,
  type VeitAccountPasswordRowProps,
  type VeitAccountPasswordFormProps,
} from './password.js';
export {
  VeitAccountMfaSection,
  type VeitAccountMfaSectionProps,
  type VeitAccountMfaListProps,
  type VeitAccountMfaLegacyProps,
  type VeitAccountMfaMethodItem,
  type VeitAccountMfaSetup,
} from './mfa.js';
export { VeitAccountPasskeysSection, type VeitAccountPasskeysSectionProps } from './passkeys.js';
export { veitPasskeyAssertion, veitPasskeyCreation, VeitPasskeyError } from './webauthn.js';
export {
  VEIT_ACCOUNT_SECTION_IDS,
  VEIT_ACCOUNT_SECTION_ORDER,
  VEIT_ACCOUNT_DEFAULT_ORDER,
  veitAccountDeepLink,
  sortVeitAccountSections,
  veitAccountSessionLine,
  veitAccountMfaFromStatus,
  veitBase64UrlToBytes,
  veitBytesToBase64Url,
  type VeitAccountSectionKey,
} from './accountLogic.js';
export {
  VeitTotpSetupPanel,
  VeitEmailMfaSetupPanel,
  VeitMfaSetupStartActions,
  type VeitTotpSetupPanelProps,
  type VeitEmailMfaSetupPanelProps,
  type VeitMfaSetupStartActionsProps,
} from './mfaSetup.js';
export {
  VeitAccountSettings,
  veitAccountSectionNode,
  type VeitAccountSettingsUser,
  type VeitAccountExtraSection,
} from './VeitAccountSettings.js';
export { VeitSsoAccountSettings, type VeitSsoAccountUser } from './VeitSsoAccountSettings.js';
export {
  VeitAccountSessionsSection,
  VeitSessionClientIcon,
  type VeitAccountSessionsSectionProps,
  type VeitSessionClientIconProps,
} from './sessions.js';
/** UA parsing shared with '@veit/auth-server' (lives in '@veit/intl'), for host device lists. */
export {
  browserKindName,
  clientKindFromUserAgent,
  describeUserAgent,
  osKindName,
  parseUserAgent,
  sessionClientFromUserAgent,
  type VeitBrowserKind,
  type VeitClientKind,
  type VeitClientKindOptions,
  type VeitOsKind,
  type VeitSessionClient,
  type VeitUserAgentInfo,
} from '@veit/intl';
export { VEIT_BROWSER_BRAND_ICONS, type VeitBrowserBrandIcon } from './browserBrandIcons.js';
export {
  veitAccountTexts,
  veitAccountTextsFor,
  veitAccountFormat,
  type VeitAccountTexts,
  type VeitAccountBaseTexts,
  type VeitAccountSectionTexts,
} from './texts.js';
export { createRestAccountClient, type VeitRestAccountClient } from './rest.js';
