/**
 * Texte der Formular-Bausteine (`VeitStepper`, `VeitPasswordField`, `VeitButton`-Cooldown, `VeitDisclosure`).
 * Wie `veitHeaderTexts`: de/en im Paket, Hosts überschreiben einzelne Einträge über `texts`.
 */
export type VeitFormLocale = 'de' | 'en';

export type VeitStepperTexts = {
  /** aria-label der Schrittanzeige, wenn kein `ariaLabel` gesetzt ist. */
  steps: string;
  /** Kompakte Anzeige ab 5 Schritten: „2 von 5“. */
  progress: (current: number, total: number) => string;
  /** Screenreader-Zusatz für erledigte Schritte. */
  done: string;
};

export type VeitPasswordStrengthTexts = {
  /** „Passwortstärke“ vor dem Stufen-Wort. */
  strength: string;
  /** Wörter der Stufen 0–4 (0 = leer/zu kurz). */
  levels: readonly [string, string, string, string, string];
  minLength: (n: number) => string;
  /** Screenreader: Regel erfüllt / nicht erfüllt. */
  ruleMet: string;
  ruleOpen: string;
};

export type VeitCooldownTexts = {
  /** Standard-Beschriftung während der Wartezeit, z. B. „Erneut senden (0:42)“. */
  label: (children: string, remaining: string) => string;
};

export type VeitFormTexts = {
  stepper: VeitStepperTexts;
  password: VeitPasswordStrengthTexts;
  cooldown: VeitCooldownTexts;
};

export const veitFormTexts: Record<VeitFormLocale, VeitFormTexts> = {
  de: {
    stepper: {
      steps: 'Schritte',
      progress: (current, total) => `${current} von ${total}`,
      done: 'erledigt',
    },
    password: {
      strength: 'Passwortstärke',
      levels: ['Zu kurz', 'Schwach', 'Mittel', 'Stark', 'Sehr stark'],
      minLength: (n) => `Mindestens ${n} Zeichen`,
      ruleMet: 'erfüllt',
      ruleOpen: 'nicht erfüllt',
    },
    cooldown: {
      label: (children, remaining) => `${children} (${remaining})`,
    },
  },
  en: {
    stepper: {
      steps: 'Steps',
      progress: (current, total) => `${current} of ${total}`,
      done: 'done',
    },
    password: {
      strength: 'Password strength',
      levels: ['Too short', 'Weak', 'Fair', 'Strong', 'Very strong'],
      minLength: (n) => `At least ${n} characters`,
      ruleMet: 'met',
      ruleOpen: 'not met',
    },
    cooldown: {
      label: (children, remaining) => `${children} (${remaining})`,
    },
  },
};

/** `de-DE`, `en-GB` … auf die vorhandenen Texte abbilden; ohne Angabe die Sprache des Dokuments, unbekannt → Englisch. */
export function veitFormTextsFor(locale: string | undefined): VeitFormTexts {
  const resolved = locale ?? (typeof document !== 'undefined' ? document.documentElement.lang : '') ?? '';
  const short = (resolved || 'de').split('-')[0]?.toLowerCase();
  return short === 'de' ? veitFormTexts.de : veitFormTexts.en;
}
