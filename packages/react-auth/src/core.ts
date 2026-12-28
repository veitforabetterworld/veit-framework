/** Ohne Oberfläche, für andere Pakete und Tests. */
export { createVeitAuth, useOptionalVeitAuth, useVeitAuth, type VeitAuth, type VeitAuthOptions, type VeitUser } from './VeitAuth.js';
export { veitImageSource, veitSessionInit, type VeitSessionInit } from './apiBase.js';
export { veitAuthErrorText, veitAuthMessages, veitAuthText } from './messages.js';
export { isVeitNetworkError, VeitApiError, veitFetchJson, VEIT_NETWORK_ERROR_STATUS, type VeitApiErrorExtra, type VeitFetchJsonInit } from './rest.js';
export type { VeitNativeSignIn, VeitSignInResult } from './session.types.js';
