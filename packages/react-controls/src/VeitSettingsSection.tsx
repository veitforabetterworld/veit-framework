import { TriangleAlert, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { VeitPanel, type VeitPanelTone } from './VeitPanel.js';

export const VEIT_SETTINGS_ACTIONS = 'settings-actions';
export const VEIT_SETTINGS_ACTIONS_ROW = 'settings-actions-row';
export const VEIT_SETTINGS_ACTIONS_STACK = 'settings-actions-stack';
export const VEIT_SETTINGS_ACTIONS_ITEM = 'settings-actions-item';

export type VeitSettingsSectionTone = VeitPanelTone;

export type VeitSettingsSectionProps = {
  id?: string;
  title?: ReactNode;
  icon?: LucideIcon;
  description?: ReactNode;
  actions?: ReactNode;
  /** Zahl neben dem Titel. */
  count?: number;
  /** Neben dem Titel, z. B. ein `VeitStatusBadge`. */
  badge?: ReactNode;
  /** `danger`: Gefahrenzone (Rand und Icon in `--destructive`, Fläche getönt, Warn-Icon ohne eigenes `icon`). */
  tone?: VeitSettingsSectionTone;
  /** @deprecated Alias für `tone` (eine Version lang). */
  variant?: VeitSettingsSectionTone;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
  'aria-labelledby'?: string;
};

/**
 * Abschnitt einer Einstellungsseite: Preset von `VeitPanel` (gleicher Kopf, gleiche Messung) mit Icon-Komponente
 * und Inhaltsbereich mit Abständen (`settings-section-body`).
 */
export function VeitSettingsSection({
  id,
  title,
  icon,
  description,
  actions,
  count,
  badge,
  tone,
  variant,
  className = '',
  bodyClassName = '',
  children,
  'aria-labelledby': labelledBy,
}: VeitSettingsSectionProps) {
  const resolvedTone = tone ?? variant ?? 'default';
  const Icon = icon ?? (resolvedTone === 'danger' ? TriangleAlert : undefined);

  return (
    <VeitPanel
      id={id}
      aria-labelledby={labelledBy}
      title={title}
      description={description}
      actions={actions}
      count={count}
      badge={badge}
      leading={Icon ? <Icon className="settings-section-icon" aria-hidden /> : undefined}
      tone={resolvedTone}
      className={className}
    >
      <div className={`settings-section-body ${bodyClassName}`.trim()}>{children}</div>
    </VeitPanel>
  );
}

export type VeitSettingsSubsectionProps = {
  title?: ReactNode;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
};

export function VeitSettingsSubsection({ title, hint, className = '', children }: VeitSettingsSubsectionProps) {
  return (
    <div className={`settings-subsection ${className}`.trim()}>
      {title != null ? (
        <div>
          <h3 className="label mb-0">{title}</h3>
          {hint ? <p className="mt-1 text-sm text-muted-foreground">{hint}</p> : null}
        </div>
      ) : null}
      {children}
    </div>
  );
}

export type VeitSettingsPageGroupProps = {
  id?: string;
  title: ReactNode;
  icon?: LucideIcon;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
};

/** Page-level grouping outside cards (e.g. admin dashboard tile groups). */
export function VeitSettingsPageGroup({
  id,
  title,
  icon: Icon,
  actions,
  className = '',
  children,
}: VeitSettingsPageGroupProps) {
  return (
    <section id={id} className={className}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 id={id ? `${id}-heading` : undefined} className="settings-page-group m-0">
          {Icon ? <Icon className="settings-section-icon" aria-hidden /> : null}
          {title}
        </h2>
        {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
      </div>
      {children}
    </section>
  );
}
