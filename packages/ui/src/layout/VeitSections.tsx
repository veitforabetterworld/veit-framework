import { ArrowLeft, ChevronRight } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VeitButton } from '../controls/VeitButton.js';
import { VeitList, VeitListItem } from '../controls/VeitContent.js';
import { SPACE } from '../core/theme.js';
import { useVeitBack } from '../core/useVeitBack';
import { VeitIcon, type VeitIconType } from '../core/VeitIcon.js';
import { VeitScroll } from '../core/VeitScroll.js';
import { useVeitStage, VeitStage } from '../core/VeitStage.js';
import { VeitText } from '../core/VeitText.js';
import { useVeitTheme } from '../core/VeitUiProvider.js';

export type VeitSection = { id: string; title: string; description?: string; icon?: VeitIconType; destructive?: boolean; content: ReactNode };

/**
 * Viele Einstellungen in Abschnitten, in `VeitPage fill`: links die Übersicht, rechts der gewählte Abschnitt, auf dem
 * Handy nacheinander. `active` gehört in die Adresse, damit sich ein Abschnitt verlinken lässt.
 */
export function VeitSections({ label, sections, active, onChange, intro }: { label: string; sections: readonly VeitSection[]; active: string | null; onChange: (id: string | null) => void; intro?: ReactNode }) {
  const { colors } = useVeitTheme();
  const insets = useSafeAreaInsets();
  const alone = useVeitStage() === 'compact';
  const chosen = sections.find(({ id }) => id === active) ?? (alone ? undefined : sections[0]);
  const gutter = alone ? SPACE[4] : SPACE[6];
  useVeitBack(alone && chosen !== undefined, () => {
    onChange(null);
    return true;
  });
  const pad = { padding: gutter, paddingBottom: gutter + insets.bottom, gap: SPACE[4] };
  return (
    <View style={{ flex: 1, minHeight: 0, flexDirection: 'row' }}>
      {alone && chosen ? null : (
        <VeitScroll role="navigation" aria-label={label} style={alone ? { flex: 1 } : { flexGrow: 0, width: 300, borderRightWidth: 1, borderColor: colors.border }} contentContainerStyle={alone ? pad : { ...pad, padding: SPACE[3] }}>
          {intro}
          <VeitList plain={!alone}>
            {sections.map(({ id, title, description, icon, destructive }) => (
              <VeitListItem key={id} title={title} description={alone ? description : undefined} icon={icon} destructive={destructive} selected={chosen?.id === id} trailing={alone ? <VeitIcon icon={ChevronRight} size={18} color={colors.mutedForeground} /> : null} onPress={() => onChange(id)} />
            ))}
          </VeitList>
        </VeitScroll>
      )}
      {chosen ? (
        <VeitStage style={{ flex: 1, minWidth: 0 }} key={chosen.id}>
          <VeitScroll style={{ flex: 1 }} contentContainerStyle={{ ...pad, width: '100%', maxWidth: 860, alignSelf: 'center' }}>
            {alone ? <VeitButton variant="ghost" icon={ArrowLeft} title={label} onPress={() => onChange(null)} style={{ paddingHorizontal: 0 }} /> : null}
            <View style={{ gap: 2 }}>
              <VeitText variant="heading">{chosen.title}</VeitText>
              {chosen.description ? <VeitText tone="muted">{chosen.description}</VeitText> : null}
            </View>
            {chosen.content}
          </VeitScroll>
        </VeitStage>
      ) : null}
    </View>
  );
}
