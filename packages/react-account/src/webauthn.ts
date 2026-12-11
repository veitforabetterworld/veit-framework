import { veitBase64UrlToBytes, veitBytesToBase64Url } from './accountLogic.js';

/**
 * Passkeys in the browser (moved here from the central account): the server (ZITADEL) sends WebAuthn options as JSON
 * with base64url values (`{ publicKey: … }`) and expects the credential back as JSON in the same form.
 */

type Json = Record<string, unknown>;

/** `cancelled`: the person closed the system dialog; `failed`: anything else (no authenticator, error). */
export class VeitPasskeyError extends Error {
  constructor(readonly code: 'cancelled' | 'failed', options?: { cause?: unknown }) {
    super(code === 'cancelled' ? 'passkey.cancelled' : 'passkey.failed', options);
    this.name = 'VeitPasskeyError';
  }
}

const publicKeyOf = (options: Json) => (options.publicKey ?? options) as Json;

const bytes = (value: unknown) => veitBase64UrlToBytes(String(value)) as unknown as BufferSource;

const credentialList = (list: unknown) =>
  Array.isArray(list)
    ? (list as Json[]).map((c) => ({ ...c, id: bytes(c.id) }) as PublicKeyCredentialDescriptor)
    : undefined;

function fail(error: unknown): never {
  const cancelled = error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'AbortError');
  throw new VeitPasskeyError(cancelled ? 'cancelled' : 'failed', { cause: error });
}

/** Sign in: assertion for the challenge in `options`. */
export async function veitPasskeyAssertion(options: Json): Promise<Json> {
  const pk = publicKeyOf(options);
  let credential: PublicKeyCredential;
  try {
    credential = (await navigator.credentials.get({
      publicKey: {
        ...(pk as object),
        challenge: bytes(pk.challenge),
        allowCredentials: credentialList(pk.allowCredentials),
      } as PublicKeyCredentialRequestOptions,
    })) as PublicKeyCredential;
  } catch (error) {
    fail(error);
  }
  const response = credential.response as AuthenticatorAssertionResponse;
  return {
    id: credential.id,
    rawId: veitBytesToBase64Url(credential.rawId),
    type: credential.type,
    response: {
      authenticatorData: veitBytesToBase64Url(response.authenticatorData),
      clientDataJSON: veitBytesToBase64Url(response.clientDataJSON),
      signature: veitBytesToBase64Url(response.signature),
      userHandle: veitBytesToBase64Url(response.userHandle),
    },
  };
}

/** Register: new passkey for the creation options of the server. */
export async function veitPasskeyCreation(options: Json): Promise<Json> {
  const pk = publicKeyOf(options);
  const user = pk.user as Json;
  let credential: PublicKeyCredential;
  try {
    credential = (await navigator.credentials.create({
      publicKey: {
        ...(pk as object),
        challenge: bytes(pk.challenge),
        user: { ...user, id: bytes(user.id) },
        excludeCredentials: credentialList(pk.excludeCredentials),
      } as PublicKeyCredentialCreationOptions,
    })) as PublicKeyCredential;
  } catch (error) {
    fail(error);
  }
  const response = credential.response as AuthenticatorAttestationResponse;
  return {
    id: credential.id,
    rawId: veitBytesToBase64Url(credential.rawId),
    type: credential.type,
    response: {
      attestationObject: veitBytesToBase64Url(response.attestationObject),
      clientDataJSON: veitBytesToBase64Url(response.clientDataJSON),
    },
  };
}
