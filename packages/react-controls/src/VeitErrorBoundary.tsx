import { RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';

import { VeitEmptyState, type VeitEmptyStateVariant } from './VeitEmptyState.js';
import { veitErrorBoundaryTextsFor, veitResetKeysChanged, type VeitErrorBoundaryTexts } from './veitErrorBoundaryTexts.js';

export type VeitErrorBoundaryProps = {
  children?: ReactNode;
  /** Nach einem Absturz, z. B. zum Melden an ein Fehlerprotokoll. */
  onError?: (error: unknown, info: ErrorInfo) => void;
  /** Bei „Erneut versuchen“ vor dem Neuaufbau, z. B. um Daten neu zu laden. */
  onRetry?: () => void;
  /** Ändert sich einer dieser Werte (z. B. Route, gewählter Eintrag), baut die Grenze den Inhalt von selbst neu auf. */
  resetKeys?: readonly unknown[];
  /** Wo der Fehlerzustand steht: frei (`plain`, Standard), gerahmt oder knapp in einem Panel/Widget (`embedded`). */
  variant?: VeitEmptyStateVariant;
  locale?: string;
  texts?: Partial<VeitErrorBoundaryTexts>;
  className?: string;
};

type State = { error: unknown; failed: boolean };

/**
 * Fehlergrenze: Stürzt der Inhalt beim Rendern ab, zeigt sie statt der ganzen App nur an dieser Stelle einen
 * Leerzustand mit `tone="error"` und „Erneut versuchen“ (baut den Inhalt neu auf). `VeitToolShell variant="widget"`
 * setzt sie um seinen Inhalt, damit ein Widget die Startseite nicht mitreißt.
 */
export class VeitErrorBoundary extends Component<VeitErrorBoundaryProps, State> {
  state: State = { error: null, failed: false };

  static getDerivedStateFromError(error: unknown): State {
    return { error, failed: true };
  }

  componentDidCatch(error: unknown, info: ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  componentDidUpdate(prev: VeitErrorBoundaryProps): void {
    if (this.state.failed && veitResetKeysChanged(prev.resetKeys, this.props.resetKeys)) this.reset();
  }

  private reset = () => {
    this.setState({ error: null, failed: false });
  };

  private retry = () => {
    this.props.onRetry?.();
    this.reset();
  };

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const { variant = 'plain', locale, texts, className = '' } = this.props;
    const t = { ...veitErrorBoundaryTextsFor(locale), ...texts };
    return (
      <div className={`flex min-h-0 min-w-0 flex-1 flex-col justify-center overflow-auto ${className}`.trim()}>
        <VeitEmptyState
          tone="error"
          variant={variant}
          title={t.title}
          description={t.description}
          actions={
            <button type="button" className="btn-secondary pointer-coarse:min-h-11" onClick={this.retry}>
              <RotateCcw className="size-4" aria-hidden />
              {t.retry}
            </button>
          }
        />
      </div>
    );
  }
}
