import { useVeitTexts, useVeitUiLocale, VeitButton, VeitEmptyState, VeitPage } from '@veit/ui';
import { veitErrorText } from '@veit/react-i18n';
import { Component, type ReactNode } from 'react';

function Broken({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const texts = useVeitTexts();
  const locale = useVeitUiLocale();
  return (
    <VeitPage width="form">
      <VeitEmptyState tone="error" title={veitErrorText(error instanceof TypeError ? null : error, { locale })} action={<VeitButton title={texts.retry} onPress={onRetry} />} />
    </VeitPage>
  );
}

/** Ein Fehler beim Zeichnen betrifft nur seine Seite; ohne ihn bliebe der Browser weiß und die App stürzte ab. */
export class PageBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  override state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error ?? new Error() };
  }

  override render() {
    if (this.state.error === null) return this.props.children;
    return <Broken error={this.state.error} onRetry={() => this.setState({ error: null })} />;
  }
}
