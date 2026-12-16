import type { ReactNode } from 'react';

import { useVeitChatTexts } from './VeitChat.js';
import { veitChatPositionShows, veitChatTimeLabel, type VeitChatPosition, type VeitChatTime } from './veitChatLogic.js';
import type { VeitChatTexts } from './veitChatTexts.js';

/**
 * - `user`: eigene Nachricht, rechts als Blase in der Primärfarbe.
 * - `other`: Nachricht einer anderen Person (Plenivo-Nachrichten, Kommentare), links als ruhige Blase mit Name/Avatar.
 * - `assistant`: Antwort eines Assistenten, links als Text ohne Blase (liest sich wie ein Absatz).
 */
export type VeitChatRole = 'user' | 'other' | 'assistant';

export type VeitChatMessageProps = {
  role: VeitChatRole;
  /** Inhalt; reiner Text behält Zeilenumbrüche. */
  children: ReactNode;
  /** Name über der Nachricht (bei `other`, am Anfang einer Gruppe). */
  author?: ReactNode;
  /** Bild/Initialen, unten neben der Nachricht (am Ende einer Gruppe; Platz bleibt in der Gruppe frei). */
  avatar?: ReactNode;
  /** Zeitpunkt; heute nur Uhrzeit, sonst mit Datum. */
  time?: VeitChatTime;
  /** Knöpfe unter der Nachricht (z. B. Vorlesen als `VeitIconButton size="sm" variant="ghost"`). */
  actions?: ReactNode;
  /** Stelle in einer Gruppe (`veitChatGroupPositions`); Standard `single`. */
  position?: VeitChatPosition;
  locale?: string;
  texts?: Partial<VeitChatTexts>;
  className?: string;
};

const SPACING: Record<VeitChatPosition, string> = {
  single: 'mt-4 first:mt-0',
  first: 'mt-4 first:mt-0',
  middle: 'mt-0.5',
  last: 'mt-0.5',
};

/** Ecken der Blase: zur Seite des Absenders hin innerhalb einer Gruppe weniger rund. */
const BUBBLE_CORNERS: Record<'start' | 'end', Record<VeitChatPosition, string>> = {
  end: {
    single: 'rounded-2xl rounded-br-sm',
    first: 'rounded-2xl rounded-br-sm',
    middle: 'rounded-2xl rounded-r-sm',
    last: 'rounded-2xl rounded-tr-sm',
  },
  start: {
    single: 'rounded-2xl rounded-bl-sm',
    first: 'rounded-2xl rounded-bl-sm',
    middle: 'rounded-2xl rounded-l-sm',
    last: 'rounded-2xl rounded-tl-sm',
  },
};

/**
 * Eine Nachricht im `VeitChatTranscript`. Breite höchstens 80 % des Verlaufs bzw. 36 rem (`max-w-chat-bubble`).
 * Zeit und Aktionen stehen unter der Nachricht; Aktionen mit Maus beim Darüberfahren oder Fokus, auf Touch immer
 * sichtbar.
 */
export function VeitChatMessage({
  role,
  children,
  author,
  avatar,
  time,
  actions,
  position = 'single',
  locale,
  texts,
  className = '',
}: VeitChatMessageProps) {
  const { locale: resolvedLocale, texts: t } = useVeitChatTexts(locale, texts);
  const shows = veitChatPositionShows(position);
  const timeLabel = veitChatTimeLabel(time, resolvedLocale);
  const end = role === 'user';
  const plainText = typeof children === 'string';
  const speaker = role === 'user' ? t.you : role === 'assistant' ? t.assistant : null;

  const body =
    role === 'assistant' ? (
      <div className={`text-sm leading-relaxed text-foreground ${plainText ? 'whitespace-pre-wrap' : ''} break-words`}>
        {children}
      </div>
    ) : (
      <div
        className={`px-3.5 py-2 text-sm leading-relaxed ${BUBBLE_CORNERS[end ? 'end' : 'start'][position]} ${
          end ? 'bg-primary text-primary-foreground' : 'border border-border bg-muted text-foreground'
        } ${plainText ? 'whitespace-pre-wrap' : ''} break-words`}
      >
        {children}
      </div>
    );

  return (
    <article
      data-role={role}
      data-position={position}
      className={`group flex min-w-0 items-end gap-2 ${end ? 'flex-row-reverse' : ''} ${SPACING[position]} ${className}`.trim()}
    >
      {avatar !== undefined ? (
        <div className={`size-8 shrink-0 overflow-hidden rounded-full ${shows.avatar ? '' : 'invisible'}`} aria-hidden={!shows.avatar}>
          {shows.avatar ? avatar : null}
        </div>
      ) : null}
      <div className={`flex min-w-0 max-w-chat-bubble flex-col ${end ? 'items-end' : 'items-start'}`}>
        {author && shows.author ? (
          <div className="mb-1 px-1 text-xs font-medium text-muted-foreground">{author}</div>
        ) : speaker && !author ? (
          <span className="sr-only">{speaker}: </span>
        ) : null}
        {body}
        {(timeLabel && shows.time) || actions ? (
          <div className={`mt-1 flex min-h-6 items-center gap-2 ${end ? 'flex-row-reverse' : ''} ${role === 'assistant' ? '' : 'px-1'}`}>
            {timeLabel && shows.time ? (
              <time dateTime={timeLabel.iso} className="text-xs tabular-nums text-muted-foreground">
                {timeLabel.label}
              </time>
            ) : null}
            {actions ? (
              <div className="flex items-center gap-0.5 transition-opacity pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100 motion-reduce:transition-none">
                {actions}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </article>
  );
}
