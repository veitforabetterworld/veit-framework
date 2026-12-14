import type { ReactNode } from 'react';

const VARIANT = {
  page: 'flex min-h-screen flex-col',
  // overflow-clip statt -hidden: lässt sich nicht per Skript scrollen. Sonst verschiebt scrollIntoView (Sprung zu
  // einem Abschnitt, `#members`) die ganze Hülle, und die Kopfzeile rutscht aus dem Bild.
  viewport: 'flex h-dvh max-h-dvh flex-col overflow-clip',
  center: 'grid min-h-dvh place-items-center p-4',
  /** Pinned to the window (`fixed inset-0`): the page itself never scrolls, also not behind mobile browser bars. */
  fixed: 'fixed inset-0 flex flex-col overflow-clip',
} as const;

export type AppShellVariant = keyof typeof VARIANT;

export function AppShell({
  variant,
  className = '',
  children,
}: {
  variant: AppShellVariant;
  className?: string;
  children: ReactNode;
}) {
  return <div className={`bg-background text-foreground ${VARIANT[variant]} ${className}`.trim()}>{children}</div>;
}
