/**
 * Reine Logik der Formular-Bausteine (ohne React), getestet in `veitFormLogic.test.ts`.
 * Feste Werte hier sind Framework-Standard (Grundregel 6) und nicht per Prop änderbar.
 */
import { veitFits } from './veitFit.js';
import type { VeitPasswordStrengthTexts } from './veitFormTexts.js';

// ── VeitStepper ─────────────────────────────────────────────────────────────

/** `beside`: Zahl und Wort nebeneinander; `below`: Wort unter der Zahl; `compact`: nur „2 von 5 · Wort“. */
export type VeitStepperMode = 'beside' | 'below' | 'compact';

/** Ab so vielen Schritten zeigt der Stepper nur noch die kompakte Zeile. */
export const VEIT_STEPPER_COMPACT_FROM = 5;

/**
 * Darstellung des Steppers. `fitsBeside` kommt aus der Passt-Messung (`veitStepperFitsBeside`): ab 5 Schritten
 * kompakt, sonst Zahl und Wort nebeneinander, wenn alle Schritte so in die Zeile passen, sonst Wort unter der Zahl.
 */
export function resolveVeitStepperMode(count: number, fitsBeside = false): VeitStepperMode {
  if (count >= VEIT_STEPPER_COMPACT_FROM) return 'compact';
  return fitsBeside ? 'beside' : 'below';
}

/**
 * Passen alle Schritte mit Zahl und Wort nebeneinander in die Zeile? `need` ist die Breite der Messkopie (alle
 * Schritte gleich breit wie der breiteste, mit Abständen), `available` die Innenbreite der Schrittanzeige.
 */
export function veitStepperFitsBeside(need: number, available: number): boolean {
  return need > 0 && veitFits([need], 0, available);
}

export type VeitStepperNeighbours<T extends string = string> = {
  index: number;
  prev: T | null;
  next: T | null;
};

/** Position und Nachbarn des aktuellen Schritts (für Zurück/Weiter und später das Wischen). */
export function veitStepperNeighbours<T extends string>(ids: readonly T[], value: T): VeitStepperNeighbours<T> {
  const index = ids.indexOf(value);
  if (index < 0) return { index, prev: null, next: null };
  return {
    index,
    prev: index > 0 ? (ids[index - 1] ?? null) : null,
    next: index < ids.length - 1 ? (ids[index + 1] ?? null) : null,
  };
}

// ── VeitNumberField ─────────────────────────────────────────────────────────

/** Liest eine Zahl mit Komma oder Punkt; leer, „-“ oder Unsinn → `null` (Eingabe läuft noch). */
export function parseVeitNumber(raw: string): number | null {
  const text = raw.trim().replace(/\s/g, '').replace(',', '.');
  if (text === '' || !/^[-+]?(\d+\.?\d*|\.\d+)$/.test(text)) return null;
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** Dezimaltrennzeichen der Sprache (`de` → „,“, `en` → „.“). */
export function veitDecimalSeparator(locale: string): string {
  try {
    const part = new Intl.NumberFormat(locale).formatToParts(1.5).find((p) => p.type === 'decimal');
    return part?.value ?? '.';
  } catch {
    return '.';
  }
}

/** Zahl für das Eingabefeld: höchstens `digits` Nachkommastellen, ohne Tausendertrennung, Komma je Sprache. */
export function formatVeitNumber(value: number, locale: string, digits = 2): string {
  const rounded = Number(value.toFixed(Math.max(0, Math.min(10, digits))));
  const text = String(Object.is(rounded, -0) ? 0 : rounded);
  const separator = veitDecimalSeparator(locale);
  return separator === '.' ? text : text.replace('.', separator);
}

/** `layout="auto"`: ab dieser Containerbreite (px) Label · Regler · Zahl in einer Zeile. Fest (Grundregel 6). */
export const VEIT_NUMBER_FIELD_INLINE_FROM_PX = 420;

/** Tatsächliches Layout; `inlineFits` = Container mindestens `VEIT_NUMBER_FIELD_INLINE_FROM_PX` breit. */
export function resolveVeitNumberFieldLayout(
  layout: 'stacked' | 'inline' | 'auto',
  inlineFits: boolean,
): 'stacked' | 'inline' {
  if (layout === 'auto') return inlineFits ? 'inline' : 'stacked';
  return layout;
}

export function clampVeitNumber(value: number, min: number, max: number, integer = false): number {
  const next = integer ? Math.round(value) : value;
  return Math.min(max, Math.max(min, next));
}

// ── VeitDisclosureGroup ─────────────────────────────────────────────────────

/** `expandWide`: ab dieser Containerbreite (px) alle Abschnitte offen im Raster. Fest (Grundregel 6). */
export const VEIT_DISCLOSURE_WIDE_FROM_PX = 900;

// ── VeitCodeInput ───────────────────────────────────────────────────────────

/** Zeichensatz eines Codes: nur Ziffern oder Ziffern und Buchstaben (A–Z, als Großbuchstaben). */
export type VeitCodeCharset = 'numeric' | 'alphanumeric';

/**
 * Nur erlaubte Zeichen, höchstens `length` Stellen (auch beim Einfügen von „123 456“ oder „123-456“). `alphanumeric`
 * nimmt Ziffern und Buchstaben A–Z und schreibt sie groß („ab-12c“ → „AB12C“).
 */
export function sanitizeVeitCode(raw: string, length: number, charset: VeitCodeCharset = 'numeric'): string {
  const cleaned = charset === 'alphanumeric' ? raw.toUpperCase().replace(/[^0-9A-Z]/g, '') : raw.replace(/\D/g, '');
  return cleaned.slice(0, Math.max(0, length));
}

/** Kästchen, nach denen ein Trennstrich steht (`groupAfter=3`, Länge 6 → `[2]`). */
export function veitCodeSeparatorsAfter(length: number, groupAfter?: number): number[] {
  if (groupAfter == null || groupAfter <= 0 || groupAfter >= length) return [];
  const out: number[] = [];
  for (let i = groupAfter; i < length; i += groupAfter) out.push(i - 1);
  return out;
}

// ── VeitButton cooldown ─────────────────────────────────────────────────────

/** Restzeit als „0:42“ bzw. „1:05“. */
export function formatVeitCooldown(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

// ── VeitPasswordField ───────────────────────────────────────────────────────

export type VeitPasswordRule = { label: string; ok: boolean };

/** Stärke für `VeitPasswordField strength`: `score` 0–4 füllt die vier Segmente. */
export type VeitPasswordStrength = {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  rules: readonly VeitPasswordRule[];
};

/**
 * Regeln, die der Browser vorab prüfen kann. `minLength` ist `PASSWORD_MIN_LENGTH` aus `@veit/password-policy/types`
 * (über `@veit/react-auth`), damit Client und Server dieselbe Länge verlangen.
 */
export type VeitPasswordPolicy = { minLength: number };

/** Grobe Stärke ohne Wörterbuch: Länge und Zeichenarten. Die echte Prüfung (zxcvbn, Datenlecks) macht der Server. */
export function veitPasswordScore(password: string, minLength: number): VeitPasswordStrength['score'] {
  if (password.length === 0 || password.length < minLength) return 0;
  const kinds = [/[a-zäöüß]/, /[A-ZÄÖÜ]/, /\d/, /[^\p{L}\d]/u].filter((re) => re.test(password)).length;
  let score = kinds - 1;
  if (password.length >= minLength + 4) score += 1;
  if (password.length >= minLength * 2) score += 1;
  return Math.min(4, Math.max(1, score)) as VeitPasswordStrength['score'];
}

export function veitPasswordStrengthFor(
  password: string,
  policy: VeitPasswordPolicy,
  texts: VeitPasswordStrengthTexts,
): VeitPasswordStrength {
  const score = veitPasswordScore(password, policy.minLength);
  return {
    score,
    label: texts.levels[score],
    rules: [{ label: texts.minLength(policy.minLength), ok: password.length >= policy.minLength }],
  };
}

export function veitPasswordRulesMet(strength: Pick<VeitPasswordStrength, 'rules'>): boolean {
  return strength.rules.every((rule) => rule.ok);
}
