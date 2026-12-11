import type { ReactNode } from 'react';

export type VeitAppFooterProps = {
  children: ReactNode;
  className?: string;
};

export function VeitAppFooter({ children, className = '' }: VeitAppFooterProps) {
  return (
    <footer className={`border-t border-border bg-card px-6 py-4 text-sm text-muted-foreground ${className}`.trim()}>
      {children}
    </footer>
  );
}
