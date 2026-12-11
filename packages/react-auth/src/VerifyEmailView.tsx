import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { VeitAuthLayout, type VeitAuthFrame } from './VeitAuthLayout.js';

/**
 * Landing page of the verification link (?token=…): confirms once on mount and shows the outcome in the auth frame
 * (`VeitAuthLayout`). renderAction is shown below the message, e.g. a link to the login or the account page.
 */
export function VerifyEmailView({
  t,
  onVerify,
  frame,
  renderLogo,
  renderAction,
}: {
  t: (key: string) => string;
  onVerify: (token: string) => Promise<void>;
  /** Kopfzeile, Ziel, Rechtstexte und Sprache des Rahmens. */
  frame?: VeitAuthFrame;
  /** @deprecated `frame.brand`. */
  renderLogo?: () => React.ReactNode;
  renderAction?: (ok: boolean) => React.ReactNode;
}) {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get('token') ?? '').trim();
  const [state, setState] = useState<'pending' | 'ok' | 'invalid'>('pending');
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token) {
      setState('invalid');
      return;
    }
    onVerify(token)
      .then(() => setState('ok'))
      .catch(() => setState('invalid'));
  }, [token, onVerify]);

  return (
    <VeitAuthLayout
      {...frame}
      brand={frame?.brand ?? renderLogo?.()}
      title={t('auth.verify_title')}
      loading={state === 'pending' ? { label: t('common.loading') } : null}
      notice={state === 'ok' ? t('auth.verification_success') : null}
      error={state === 'invalid' ? t('auth.verification_invalid') : null}
    >
      {state !== 'pending' ? renderAction?.(state === 'ok') : null}
    </VeitAuthLayout>
  );
}
