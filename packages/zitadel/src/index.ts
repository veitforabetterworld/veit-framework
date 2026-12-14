/**
 * Thin client for the ZITADEL APIs the central account (veit-konto, including its groups: organisations with metadata
 * and grants on a shared project), the account migration and hosts with organisations (plenivo) use. JSON over HTTP
 * (grpc-gateway), v2 wherever it exists, management v1 for projects, grants and organisation metadata. Every call
 * authenticates as a service user (personal access token from `STATE_DIR/keys`).
 *
 *   const z = createZitadelClient({ baseUrl: 'https://account.plenivo.de', token: () => readPat() });
 *   const { userId } = await z.users.addHuman({ username, profile, email: { email, isVerified: true }, hashedPassword: { hash } });
 *
 * Errors are ZitadelError with HTTP status, gRPC code and ZITADEL's message id (e.g. `COMMAND-3Mif9s`).
 */

export class ZitadelError extends Error {
  constructor(
    readonly status: number,
    readonly grpcCode: number | null,
    readonly zitadelId: string | null,
    message: string,
  ) {
    super(message);
    this.name = 'ZitadelError';
  }
  get notFound(): boolean {
    return this.status === 404 || this.grpcCode === 5;
  }
  get alreadyExists(): boolean {
    return this.status === 409 || this.grpcCode === 6;
  }
}

export type ZitadelClientOptions = {
  /** External URL of the instance, e.g. `https://account.plenivo.de` (the instance is found by host). */
  baseUrl: string;
  /** Token of the service user; a function so a rotated key file is read again. */
  token: string | (() => string | Promise<string>);
  /** Default organisation for management calls (`x-zitadel-orgid`). */
  orgId?: string;
  /**
   * Extra headers on every call. Behind a reverse proxy the API talks to ZITADEL on loopback and names the instance
   * and the public host itself: `{ 'x-zitadel-instance-host': 'account.plenivo.de', 'x-zitadel-public-host':
   * 'account.plenivo.de' }`. The public host is also the origin ZITADEL checks passkey (WebAuthn) responses against.
   */
  headers?: Record<string, string>;
  fetch?: typeof fetch;
};

export type Profile = { givenName: string; familyName: string; displayName?: string; preferredLanguage?: string };

export type AddHumanUser = {
  userId?: string;
  username?: string;
  organization?: { orgId: string };
  profile: Profile;
  email: { email: string; isVerified?: boolean; returnCode?: Record<string, never>; sendCode?: { urlTemplate?: string } };
  /** bcrypt etc. in Modular Crypt Format, checked and rehashed by ZITADEL on the first login. */
  hashedPassword?: { hash: string; changeRequired?: boolean };
  password?: { password: string; changeRequired?: boolean };
  /** Base32 TOTP secret, taken over as verified second factor. */
  totpSecret?: string;
  metadata?: Array<{ key: string; value: string }>;
};

export type SessionChecks = {
  user?: { loginName: string } | { userId: string };
  password?: { password: string };
  totp?: { code: string };
  otpEmail?: { code: string };
  webAuthN?: { credentialAssertionData: Record<string, unknown> };
};

export type SessionChallenges = {
  otpEmail?: { returnCode?: Record<string, never>; sendCode?: { urlTemplate?: string } };
  webAuthN?: { domain: string; userVerificationRequirement?: 'USER_VERIFICATION_REQUIREMENT_REQUIRED' | 'USER_VERIFICATION_REQUIREMENT_PREFERRED' };
};

export type SessionUserAgent = {
  fingerprintId?: string;
  ip?: string;
  description?: string;
  header?: Record<string, { values: string[] }>;
};

export type CreateSession = {
  checks: SessionChecks;
  challenges?: SessionChallenges;
  /** e.g. `'1209600s'` (14 days); without it the session does not expire by time. */
  lifetime?: string;
  userAgent?: SessionUserAgent;
  /** Values are base64 encoded by the client. */
  metadata?: Record<string, string>;
};

export type SessionResult = {
  sessionId: string;
  sessionToken: string;
  challenges?: { otpEmail?: string; webAuthN?: { publicKeyCredentialRequestOptions: Record<string, unknown> } };
};

export type AuthRequest = {
  id: string;
  creationDate: string;
  clientId: string;
  scope: string[];
  redirectUri: string;
  prompt?: string[];
  uiLocales?: string[];
  loginHint?: string;
  maxAge?: string;
  hintUserId?: string;
};

type Json = Record<string, unknown>;

export function createZitadelClient(options: ZitadelClientOptions) {
  const base = options.baseUrl.replace(/\/$/, '');
  const doFetch = options.fetch ?? fetch;

  async function call<T = Json>(method: string, path: string, body?: unknown, extra: { orgId?: string } = {}): Promise<T> {
    const token = typeof options.token === 'function' ? await options.token() : options.token;
    const orgId = extra.orgId ?? options.orgId;
    const res = await doFetch(`${base}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(orgId ? { 'x-zitadel-orgid': orgId } : {}),
        ...options.headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    let json: Json = {};
    try {
      json = text ? (JSON.parse(text) as Json) : {};
    } catch {
      json = { message: text };
    }
    if (!res.ok) {
      const details = Array.isArray(json.details) ? (json.details as Json[]) : [];
      throw new ZitadelError(
        res.status,
        typeof json.code === 'number' ? json.code : null,
        typeof details[0]?.id === 'string' ? (details[0].id as string) : null,
        `${method} ${path}: ${String(json.message ?? res.statusText)}`,
      );
    }
    return json as T;
  }

  return {
    call,

    users: {
      addHuman: (user: AddHumanUser) => call<{ userId: string; emailCode?: string }>('POST', '/v2/users/human', user),
      get: (userId: string) => call<{ user: Json }>('GET', `/v2/users/${userId}`),
      /** Exact, case-insensitive e-mail search. */
      byEmail: async (email: string) => {
        const res = await call<{ result?: Json[] }>('POST', '/v2/users', {
          queries: [{ emailQuery: { emailAddress: email, method: 'TEXT_QUERY_METHOD_EQUALS_IGNORE_CASE' } }],
        });
        return res.result ?? [];
      },
      updateHuman: (userId: string, patch: { profile?: Partial<Profile>; email?: AddHumanUser['email'] }) =>
        call('PUT', `/v2/users/human/${userId}`, patch),
      setEmail: (userId: string, email: AddHumanUser['email']) => call<{ verificationCode?: string }>('POST', `/v2/users/${userId}/email`, email),
      resendEmailCode: (userId: string, returnCode = true) =>
        call<{ verificationCode?: string }>('POST', `/v2/users/${userId}/email/resend`, returnCode ? { returnCode: {} } : { sendCode: {} }),
      verifyEmail: (userId: string, verificationCode: string) => call('POST', `/v2/users/${userId}/email/verify`, { verificationCode }),
      /** Code for "forgot password"; returned to the caller, who sends the mail. */
      passwordResetCode: (userId: string) =>
        call<{ verificationCode?: string }>('POST', `/v2/users/${userId}/password_reset`, { returnCode: {} }),
      setPassword: (userId: string, newPassword: string, proof: { verificationCode: string } | { currentPassword: string }) =>
        call('POST', `/v2/users/${userId}/password`, { newPassword: { password: newPassword, changeRequired: false }, ...proof }),
      authMethods: async (userId: string) =>
        (await call<{ authMethodTypes?: string[] }>('GET', `/v2/users/${userId}/authentication_methods`)).authMethodTypes ?? [],
      registerTotp: (userId: string) => call<{ uri: string; secret: string }>('POST', `/v2/users/${userId}/totp`, {}),
      verifyTotp: (userId: string, code: string) => call('POST', `/v2/users/${userId}/totp/verify`, { code }),
      removeTotp: (userId: string) => call('DELETE', `/v2/users/${userId}/totp`),
      addOtpEmail: (userId: string) => call('POST', `/v2/users/${userId}/otp_email`, {}),
      removeOtpEmail: (userId: string) => call('DELETE', `/v2/users/${userId}/otp_email`),
      registerPasskey: (userId: string, domain: string) =>
        call<{ passkeyId: string; publicKeyCredentialCreationOptions: Json }>('POST', `/v2/users/${userId}/passkeys`, { domain }),
      verifyPasskey: (userId: string, passkeyId: string, publicKeyCredential: Json, passkeyName: string) =>
        call('POST', `/v2/users/${userId}/passkeys/${passkeyId}`, { publicKeyCredential, passkeyName }),
      listPasskeys: async (userId: string) => (await call<{ result?: Json[] }>('POST', `/v2/users/${userId}/passkeys/_search`, {})).result ?? [],
      removePasskey: (userId: string, passkeyId: string) => call('DELETE', `/v2/users/${userId}/passkeys/${passkeyId}`),
      setMetadata: (userId: string, key: string, value: string) =>
        call('POST', `/management/v1/users/${userId}/metadata/${encodeURIComponent(key)}`, { value: Buffer.from(value).toString('base64') }),
      /** Removes the profile picture (management API; uploading one needs a token of the user, `/assets/v1/users/me/avatar`). */
      removeAvatar: (orgId: string, userId: string) => call('DELETE', `/management/v1/users/${userId}/avatar`, undefined, { orgId }),
      deactivate: (userId: string) => call('POST', `/v2/users/${userId}/deactivate`, {}),
      remove: (userId: string) => call('DELETE', `/v2/users/${userId}`),
    },

    sessions: {
      create: (checks: SessionChecks, challenges?: SessionChallenges, lifetime?: string) =>
        call<SessionResult>('POST', '/v2/sessions', { checks, ...(challenges ? { challenges } : {}), ...(lifetime ? { lifetime } : {}) }),
      /** Like create, with user agent (shown in session lists) and metadata. */
      createWith: (session: CreateSession) =>
        call<SessionResult>('POST', '/v2/sessions', {
          ...session,
          ...(session.metadata
            ? { metadata: Object.fromEntries(Object.entries(session.metadata).map(([k, v]) => [k, Buffer.from(v).toString('base64')])) }
            : {}),
        }),
      update: (sessionId: string, sessionToken: string, checks: SessionChecks, challenges?: SessionChallenges) =>
        call<SessionResult>('PATCH', `/v2/sessions/${sessionId}`, { sessionToken, checks, ...(challenges ? { challenges } : {}) }),
      get: (sessionId: string, sessionToken?: string) =>
        call<{ session: Json }>('GET', `/v2/sessions/${sessionId}${sessionToken ? `?sessionToken=${encodeURIComponent(sessionToken)}` : ''}`),
      remove: (sessionId: string, sessionToken?: string) => call('DELETE', `/v2/sessions/${sessionId}`, sessionToken ? { sessionToken } : {}),
      /** Sessions of a user (e.g. "signed in on these devices"). */
      ofUser: async (userId: string) =>
        (await call<{ sessions?: Json[] }>('POST', '/v2/sessions/search', { queries: [{ userIdQuery: { id: userId } }] })).sessions ?? [],
    },

    oidc: {
      /** The auth request the login UI got as `?authRequest=` (the service user needs IAM_LOGIN_CLIENT). */
      authRequest: async (id: string) => (await call<{ authRequest: AuthRequest }>('GET', `/v2/oidc/auth_requests/${id}`)).authRequest,
      /** Ends the auth request with a checked session; the browser goes on to `callbackUrl`. */
      finish: (id: string, session: { sessionId: string; sessionToken: string }) =>
        call<{ callbackUrl: string }>('POST', `/v2/oidc/auth_requests/${id}`, { session }),
      /** Ends it with an error (e.g. `ERROR_REASON_LOGIN_REQUIRED` for `prompt=none` without a session). */
      fail: (id: string, error: string, errorDescription?: string) =>
        call<{ callbackUrl: string }>('POST', `/v2/oidc/auth_requests/${id}`, { error: { error, errorDescription } }),
    },

    orgs: {
      add: (name: string) => call<{ organizationId: string }>('POST', '/v2/organizations', { name }),
      byName: async (name: string) =>
        (
          await call<{ result?: Array<{ id: string; name: string }> }>('POST', '/v2/organizations/_search', {
            queries: [{ nameQuery: { name, method: 'TEXT_QUERY_METHOD_EQUALS' } }],
          })
        ).result ?? [],
      /** The organisation `orgId` (management API, `orgs/me` in its context); null if it does not exist. */
      get: async (orgId: string) => {
        try {
          return (await call<{ org?: ZitadelOrg }>('GET', '/management/v1/orgs/me', undefined, { orgId })).org ?? null;
        } catch (error) {
          if (error instanceof ZitadelError && error.notFound) return null;
          throw error;
        }
      },
      /** New name (names are unique in the instance: `alreadyExists` on a clash). "Nothing changed" is not an error. */
      rename: async (orgId: string, name: string) => {
        try {
          await call('PUT', '/management/v1/orgs/me', { name }, { orgId });
        } catch (error) {
          if (error instanceof ZitadelError && error.grpcCode === 9 && !error.alreadyExists) return;
          throw error;
        }
      },
      /** Removes the organisation with its user grants and project grants; a missing one is not an error. */
      remove: async (orgId: string) => {
        try {
          await call('DELETE', '/management/v1/orgs/me', undefined, { orgId });
        } catch (error) {
          if (!(error instanceof ZitadelError && error.notFound)) throw error;
        }
      },
      /** Metadata of the organisation, values decoded (UTF-8). */
      metadata: async (orgId: string): Promise<Record<string, string>> => {
        const res = await call<{ result?: Array<{ key: string; value?: string }> }>(
          'POST',
          '/management/v1/metadata/_search',
          { query: { limit: 1000 } },
          { orgId },
        );
        return Object.fromEntries((res.result ?? []).map((m) => [m.key, m.value ? fromBase64(m.value) : '']));
      },
      setMetadata: (orgId: string, key: string, value: string) =>
        call('POST', `/management/v1/metadata/${encodeURIComponent(key)}`, { value: toBase64(value) }, { orgId }),
      /** Removes one metadata entry; a missing one is not an error. */
      removeMetadata: async (orgId: string, key: string) => {
        try {
          await call('DELETE', `/management/v1/metadata/${encodeURIComponent(key)}`, undefined, { orgId });
        } catch (error) {
          if (!(error instanceof ZitadelError && error.notFound)) throw error;
        }
      },
    },

    projects: {
      add: (orgId: string, name: string) =>
        call<{ id: string }>('POST', '/management/v1/projects', { name, projectRoleAssertion: true, projectRoleCheck: false }, { orgId }),
      byName: async (orgId: string, name: string) =>
        (
          await call<{ result?: Array<{ id: string; name: string }> }>(
            'POST',
            '/management/v1/projects/_search',
            { queries: [{ nameQuery: { name, method: 'TEXT_QUERY_METHOD_EQUALS' } }] },
            { orgId },
          )
        ).result ?? [],
      roles: async (orgId: string, projectId: string) =>
        (await call<{ result?: Array<{ key: string; displayName?: string }> }>('POST', `/management/v1/projects/${projectId}/roles/_search`, {}, { orgId }))
          .result ?? [],
      addRoles: (orgId: string, projectId: string, roles: Array<{ key: string; displayName: string }>) =>
        call('POST', `/management/v1/projects/${projectId}/roles/_bulk`, { roles: roles.map((r) => ({ key: r.key, displayName: r.displayName })) }, { orgId }),
      addOidcApp: (orgId: string, projectId: string, app: Json) =>
        call<{ appId: string; clientId: string; clientSecret?: string }>('POST', `/management/v1/projects/${projectId}/apps/oidc`, app, { orgId }),
      apps: async (orgId: string, projectId: string) =>
        (
          await call<{ result?: Array<{ id: string; name: string; oidcConfig?: { clientId: string } & Json } & Json> }>(
            'POST',
            `/management/v1/projects/${projectId}/apps/_search`,
            {},
            { orgId },
          )
        ).result ?? [],
      updateOidcConfig: (orgId: string, projectId: string, appId: string, config: Json) =>
        call('PUT', `/management/v1/projects/${projectId}/apps/${appId}/oidc_config`, config, { orgId }),
      /** New client secret of an OIDC app (the old one stops working). */
      regenerateOidcSecret: (orgId: string, projectId: string, appId: string) =>
        call<{ clientSecret: string }>('POST', `/management/v1/projects/${projectId}/apps/${appId}/oidc_config/_generate_client_secret`, {}, { orgId }),
      grantToOrg: (orgId: string, projectId: string, grantedOrgId: string, roleKeys: string[]) =>
        call<{ grantId: string }>('POST', `/management/v1/projects/${projectId}/grants`, { grantedOrgId, roleKeys }, { orgId }),
      /** Project grants of a project owned by `orgId` (one per granted organisation). */
      grants: async (orgId: string, projectId: string) =>
        (
          await call<{ result?: ZitadelProjectGrant[] }>('POST', `/management/v1/projects/${projectId}/grants/_search`, { query: { limit: 1000 } }, { orgId })
        ).result ?? [],
      updateGrant: (orgId: string, projectId: string, grantId: string, roleKeys: string[]) =>
        call('PUT', `/management/v1/projects/${projectId}/grants/${grantId}`, { roleKeys }, { orgId }),
    },

    grants: {
      /** Roles of a person in a project, in `orgId` (own org, or a granted org via projectGrantId). */
      add: (orgId: string, userId: string, projectId: string, roleKeys: string[], projectGrantId?: string) =>
        call<{ userGrantId: string }>(
          'POST',
          `/management/v1/users/${userId}/grants`,
          { projectId, roleKeys, ...(projectGrantId ? { projectGrantId } : {}) },
          { orgId },
        ),
      ofUser: async (orgId: string, userId: string) =>
        (await call<{ result?: Json[] }>('POST', '/management/v1/users/grants/_search', { queries: [{ userIdQuery: { userId } }] }, { orgId })).result ?? [],
      update: (orgId: string, userId: string, grantId: string, roleKeys: string[]) =>
        call('PUT', `/management/v1/users/${userId}/grants/${grantId}`, { roleKeys }, { orgId }),
      remove: (orgId: string, userId: string, grantId: string) => call('DELETE', `/management/v1/users/${userId}/grants/${grantId}`, undefined, { orgId }),
      /**
       * User grants on a project owned by `ownerOrgId`, optionally only of one person. Without `grantedOrgId` in every
       * organisation the project is granted to (`withGranted`), with it only in that organisation. Reads all pages.
       */
      ofProject: async (ownerOrgId: string, projectId: string, filter: { userId?: string; grantedOrgId?: string } = {}) => {
        const limit = 1000;
        const all: ZitadelUserGrant[] = [];
        for (let offset = 0; ; offset += limit) {
          const res = await call<{ result?: ZitadelUserGrant[] }>(
            'POST',
            '/management/v1/users/grants/_search',
            {
              query: { offset: String(offset), limit },
              queries: [
                { projectIdQuery: { projectId } },
                ...(filter.grantedOrgId ? [] : [{ withGrantedQuery: { withGranted: true } }]),
                ...(filter.userId ? [{ userIdQuery: { userId: filter.userId } }] : []),
              ],
            },
            { orgId: filter.grantedOrgId ?? ownerOrgId },
          );
          const page = res.result ?? [];
          all.push(...page);
          if (page.length < limit) return all;
        }
      },
    },
  };
}

const toBase64 = (value: string) => Buffer.from(value, 'utf8').toString('base64');
const fromBase64 = (value: string) => Buffer.from(value, 'base64').toString('utf8');

/** An organisation as the management API returns it. */
export type ZitadelOrg = { id: string; name: string; state?: string; details?: { creationDate?: string; changeDate?: string } };

/** A project grant (project shared with another organisation). */
export type ZitadelProjectGrant = {
  grantId: string;
  grantedOrgId: string;
  grantedOrgName?: string;
  grantedRoleKeys?: string[];
  projectId?: string;
  state?: string;
  details?: { creationDate?: string; changeDate?: string };
};

/** A user grant (roles of a person in a project, in one organisation) with the person's display data. */
export type ZitadelUserGrant = {
  id: string;
  userId: string;
  roleKeys?: string[];
  projectId?: string;
  projectGrantId?: string;
  /** Organisation the grant belongs to (for a granted project: the granted organisation). */
  orgId?: string;
  orgName?: string;
  email?: string;
  displayName?: string;
  firstName?: string;
  lastName?: string;
  preferredLoginName?: string;
  state?: string;
  details?: { creationDate?: string; changeDate?: string };
};

export type ZitadelClient = ReturnType<typeof createZitadelClient>;
