import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  VeitSettingsGroups,
  veitSettingsGroupsTexts,
  veitSmtpSettingsGroup,
  veitSmtpSettingsTexts,
  type VeitAppSettingsClient,
  type VeitSettingsGroup,
  type VeitSettingsValues,
  type VeitSmtpSettingKeys,
  type VeitSmtpSettingsTexts,
} from '@veit/react-app-settings';
import { VeitAlert, VeitPage } from '@veit/react-controls';
import { resolveVeitAdminTexts, veitAdminLocale, type VeitAdminTexts } from './texts.js';

/** Fehler mit der Antwort des Mailservers (`detail` von `VeitApiError`), damit ein falsches Passwort auffällt. */
export function veitTestMailErrorText(errorText: (error: unknown) => string): (error: unknown) => string {
  return (error) => {
    const detail = error && typeof error === 'object' && 'detail' in error ? (error as { detail?: unknown }).detail : undefined;
    return typeof detail === 'string' && detail ? `${errorText(error)} (${detail})` : errorText(error);
  };
}

export type VeitAdminSettingsPageProps = {
  /** `createRestAppSettingsClient(`${API_BASE}/admin/settings`, veitFetchJson)` oder ein eigener (z. B. oRPC). */
  client: VeitAppSettingsClient;
  locale: string;
  errorText: (error: unknown) => string;
  /** Text zu einem Fehlercode am Feld (`fields` der Antwort). */
  fieldErrorText?: (code: string) => string | undefined;
  /** Gruppen der App vor dem Mailversand. */
  groups?: readonly VeitSettingsGroup[];
  /**
   * Der Mailversand mit Test-Mail; `false` ohne Mailversand. Die Test-Mail ist `onTestMail`, sonst `client.testMail`
   * (`POST …/settings/test-mail`). `keys` z. B. `VEIT_PLENIVO_SMTP_SETTING_KEYS`, `texts` überschreibt einzelne Texte.
   */
  smtp?: false | { onTestMail?: () => Promise<unknown>; keys?: Partial<VeitSmtpSettingKeys>; texts?: Partial<VeitSmtpSettingsTexts> };
  /** Hinweise über der Liste, z. B. dass SMTP aus der Umgebung kommt. */
  notice?: ReactNode;
  /** Unter der Liste, z. B. Stand des Deploys. */
  children?: ReactNode;
  title?: string;
  description?: ReactNode;
  texts?: Partial<VeitAdminTexts>;
  className?: string;
};

/**
 * Einstellungen des Adminbereichs (`@veit/app-settings`): die Gruppen der App und der Mailversand mit Test-Mail in
 * einer Liste, Bearbeiten im Popup, Geheimnisse maskiert und anzeigbar.
 */
export function VeitAdminSettingsPage({
  client,
  locale,
  errorText,
  fieldErrorText,
  groups,
  smtp = {},
  notice,
  children,
  title,
  description,
  texts,
  className,
}: VeitAdminSettingsPageProps) {
  const lang = veitAdminLocale(locale);
  const adminTexts = resolveVeitAdminTexts(locale, texts);
  const [values, setValues] = useState<VeitSettingsValues | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    client.list().then(setValues, (e: unknown) => setError(errorText(e)));
  }, [client, errorText]);

  const allGroups = useMemo<VeitSettingsGroup[]>(() => {
    const list = [...(groups ?? [])];
    if (smtp !== false) {
      list.push(
        veitSmtpSettingsGroup(
          { ...veitSmtpSettingsTexts[lang], ...smtp.texts },
          { keys: smtp.keys, onTestMail: smtp.onTestMail ?? client.testMail, errorText: veitTestMailErrorText(errorText) },
        ),
      );
    }
    return list;
  }, [client.testMail, errorText, groups, lang, smtp]);

  const onSave = useCallback(async (patch: Record<string, string | null>) => setValues(await client.save(patch)), [client]);

  return (
    <VeitPage width="narrow" className={className}>
      {error && <VeitAlert>{error}</VeitAlert>}
      {notice}
      {!(error && values === null) && (
        <VeitSettingsGroups
          title={title ?? adminTexts.settingsTitle}
          description={description}
          groups={allGroups}
          values={values}
          texts={veitSettingsGroupsTexts[lang]}
          errorText={errorText}
          fieldErrorText={fieldErrorText}
          onSave={onSave}
          onReveal={client.reveal}
        />
      )}
      {children}
    </VeitPage>
  );
}
