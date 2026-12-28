import { SPACE, useVeitTheme, useVeitUiLocale, VeitText } from '@veit/ui';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { veitChatPositionShows, veitChatTimeLabel, type VeitChatPosition, type VeitChatTime } from './chatLogic.js';
import { chatTexts } from './texts.js';

type Props = {
  /** `user`: eigene, rechts. `other`: eine andere Person, links als Blase. `assistant`: Antwort als Text ohne Blase. */
  role: 'user' | 'other' | 'assistant';
  /** Text oder eigener Inhalt. */
  children: ReactNode;
  /** Name über der Nachricht, am Anfang einer Gruppe. */
  author?: string;
  /** Neben der Nachricht am Ende einer Gruppe, z. B. `VeitAvatar` mit 32 px. */
  avatar?: ReactNode;
  time?: VeitChatTime;
  /** Knöpfe unter der Nachricht, z. B. Vorlesen. */
  actions?: ReactNode;
  /** Stelle in einer Gruppe, siehe `veitChatGroupPositions`. */
  position?: VeitChatPosition;
};

export function VeitChatMessage({ role, children, author, avatar, time, actions, position = 'single' }: Props) {
  const locale = useVeitUiLocale();
  const texts = chatTexts(locale);
  const { colors } = useVeitTheme();
  const shows = veitChatPositionShows(position);
  const label = shows.time ? veitChatTimeLabel(time, locale) : null;
  const own = role === 'user';
  // Zur Seite des Absenders hin sind die Ecken innerhalb einer Gruppe weniger rund.
  const top = position === 'middle' || position === 'last' ? 4 : 16;
  const bottom = position === 'last' ? 16 : 4;
  const corners = own ? { borderTopRightRadius: top, borderBottomRightRadius: bottom } : { borderTopLeftRadius: top, borderBottomLeftRadius: bottom };
  const speaker = own ? texts.you : role === 'assistant' ? texts.assistant : author;
  const content = typeof children === 'string' ? <VeitText selectable color={own ? colors.primaryForeground : undefined}>{children}</VeitText> : children;
  return (
    <View role="article" aria-label={speaker} style={{ flexDirection: own ? 'row-reverse' : 'row', alignItems: 'flex-end', gap: SPACE[2], marginTop: shows.author ? SPACE[4] : 2 }}>
      {avatar === undefined ? null : <View style={{ width: 32 }}>{shows.avatar ? avatar : null}</View>}
      <View style={{ flexShrink: 1, minWidth: 0, maxWidth: role === 'assistant' ? 720 : 560, alignItems: own ? 'flex-end' : 'flex-start', ...(own ? { marginLeft: SPACE[6] } : { marginRight: SPACE[6] }) }}>
        {author && shows.author ? (
          <VeitText variant="small" tone="muted" style={{ marginBottom: SPACE[1], paddingHorizontal: SPACE[1], fontWeight: '600' }}>
            {author}
          </VeitText>
        ) : null}
        {role === 'assistant' ? content : <View style={[{ maxWidth: '100%', paddingHorizontal: 14, paddingVertical: SPACE[2], borderRadius: 16, backgroundColor: own ? colors.primary : colors.muted }, corners]}>{content}</View>}
        {label || actions ? (
          <View style={{ flexDirection: own ? 'row-reverse' : 'row', alignItems: 'center', gap: SPACE[2], marginTop: SPACE[1], paddingHorizontal: role === 'assistant' ? 0 : SPACE[1] }}>
            {label ? <VeitText variant="small" tone="muted">{label}</VeitText> : null}
            {actions}
          </View>
        ) : null}
      </View>
    </View>
  );
}
