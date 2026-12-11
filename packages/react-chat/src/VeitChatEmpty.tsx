import type { ReactNode } from 'react';

export type VeitChatEmptyProps = {
  title: string;
  description?: string;
  /** Bild oder Icon über dem Titel (z. B. Logo des Chatbots). */
  icon?: ReactNode;
  className?: string;
};

/**
 * Leerzustand im `VeitChatTranscript` (`empty`): Bild, Titel und Erklärung mittig, ohne Rahmen und ohne Vorschläge
 * (Nutzerentscheidung). Wird als Status angesagt.
 */
export function VeitChatEmpty({ title, description, icon, className = '' }: VeitChatEmptyProps) {
  return (
    <div role="status" className={`flex max-w-sm flex-col items-center gap-2 px-4 py-8 text-center ${className}`.trim()}>
      {icon ? (
        <div className="mb-1 text-muted-foreground" aria-hidden>
          {icon}
        </div>
      ) : null}
      <p className="m-0 text-base font-semibold text-foreground">{title}</p>
      {description ? <p className="m-0 text-sm text-muted-foreground">{description}</p> : null}
    </div>
  );
}
